/**
 * Lighthouse mobile audit (D-03) of the home page, the course listing, one course and one article
 * on a running production build:
 *
 *   node scripts/lighthouse.mjs http://localhost:3200 <course-slug> <post-slug> [out-subdir] [runs]
 *
 * Each page is audited `runs` times (default 3) in a fresh Chrome; the run with the median
 * Performance score is kept. Writes its HTML + JSON reports to docs/lighthouse/[out-subdir]/ and a
 * summary.json with the median scores, the per-run Performance scores and the median run's LCP,
 * CLS and TBT. Uses Playwright's Chromium (CHROME_PATH) so no system Chrome is needed.
 */
import fs from 'node:fs';
import path from 'node:path';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import { chromium } from '@playwright/test';

const [base, course, post, sub = '', runsArg = '3'] = process.argv.slice(2);
if (!base || !course || !post) {
  console.error('usage: node scripts/lighthouse.mjs <base-url> <course-slug> <post-slug> [out-subdir] [runs]');
  process.exit(1);
}
const runs = Math.max(1, Number(runsArg) || 3);
const pages = { home: '/', courses: '/courses', course: `/courses/${course}`, article: `/blog/${post}` };
const outDir = path.resolve('docs/lighthouse', sub);
fs.mkdirSync(outDir, { recursive: true });

const score = (c) => Math.round((c?.score ?? 0) * 100);

async function audit(url) {
  // A fresh browser per run, so no cache or service state carries over between runs.
  const chrome = await chromeLauncher.launch({
    chromePath: process.env.CHROME_PATH || chromium.executablePath(),
    chromeFlags: ['--headless=new', '--no-sandbox'],
  });
  try {
    return await lighthouse(url, { port: chrome.port, output: ['html', 'json'], logLevel: 'error', formFactor: 'mobile' });
  } finally {
    await chrome.kill();
  }
}

const summary = {};
for (const [name, p] of Object.entries(pages)) {
  const results = [];
  for (let i = 0; i < runs; i++) results.push(await audit(`${base}${p}`));
  const sorted = [...results].sort((a, b) => score(a.lhr.categories.performance) - score(b.lhr.categories.performance));
  const median = sorted[Math.floor(sorted.length / 2)];
  const [html, json] = median.report;
  fs.writeFileSync(path.join(outDir, `${name}.html`), html);
  fs.writeFileSync(path.join(outDir, `${name}.json`), json);
  const { categories: c, audits: a } = median.lhr;
  summary[name] = {
    path: p,
    performance: score(c.performance),
    performanceRuns: results.map((r) => score(r.lhr.categories.performance)),
    accessibility: score(c.accessibility),
    bestPractices: score(c['best-practices']),
    seo: score(c.seo),
    lcpMs: Math.round(a['largest-contentful-paint'].numericValue),
    cls: Number(a['cumulative-layout-shift'].numericValue.toFixed(3)),
    tbtMs: Math.round(a['total-blocking-time'].numericValue),
    fcpMs: Math.round(a['first-contentful-paint'].numericValue),
    failing: Object.values(a)
      .filter((x) => x.score !== null && x.score < 1 && ['seo', 'accessibility', 'best-practices'].some((cat) => c[cat].auditRefs.some((r) => r.id === x.id && r.weight > 0)))
      .map((x) => `${x.id}: ${x.title}`),
  };
  console.error(`${name}: perf ${summary[name].performanceRuns.join('/')} → ${summary[name].performance}, LCP ${summary[name].lcpMs} ms, CLS ${summary[name].cls}, TBT ${summary[name].tbtMs} ms`);
}
fs.writeFileSync(path.join(outDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
