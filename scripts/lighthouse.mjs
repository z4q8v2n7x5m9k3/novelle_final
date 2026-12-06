/**
 * Lighthouse mobile audit (P5) of the home page, one course and one article on a running
 * production build: `node scripts/lighthouse.mjs http://localhost:3200 <course-slug> <post-slug>`.
 * Writes HTML + JSON reports to docs/lighthouse/ and prints the four category scores.
 * Uses Playwright's Chromium (CHROME_PATH) so no system Chrome is needed.
 */
import fs from 'node:fs';
import path from 'node:path';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import { chromium } from '@playwright/test';

const [base, course, post] = process.argv.slice(2);
const pages = { home: '/', course: `/courses/${course}`, article: `/blog/${post}` };
const outDir = path.resolve('docs/lighthouse');
fs.mkdirSync(outDir, { recursive: true });

const chrome = await chromeLauncher.launch({ chromePath: process.env.CHROME_PATH || chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox'] });
const summary = {};
try {
  for (const [name, p] of Object.entries(pages)) {
    const result = await lighthouse(`${base}${p}`, { port: chrome.port, output: ['html', 'json'], logLevel: 'error', formFactor: 'mobile' });
    const [html, json] = result.report;
    fs.writeFileSync(path.join(outDir, `${name}.html`), html);
    fs.writeFileSync(path.join(outDir, `${name}.json`), json);
    const c = result.lhr.categories;
    summary[name] = {
      path: p,
      performance: Math.round(c.performance.score * 100),
      accessibility: Math.round(c.accessibility.score * 100),
      bestPractices: Math.round(c['best-practices'].score * 100),
      seo: Math.round(c.seo.score * 100),
    };
    const failing = Object.values(result.lhr.audits).filter(
      (a) => a.score !== null && a.score < 1 && ['seo', 'accessibility', 'best-practices'].some((cat) => c[cat].auditRefs.some((r) => r.id === a.id && r.weight > 0)),
    );
    summary[name].failing = failing.map((a) => `${a.id}: ${a.title}`);
  }
} finally {
  await chrome.kill();
}
fs.writeFileSync(path.join(outDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
