import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { prepareForScreenshot, settle } from '../support/stabilize';

/**
 * Visual baseline (D-01). Every existing public route, full page, at 375 / 768 / 1440 (projects).
 * Snapshots are committed; update them only for intentional changes and log why in docs/DECISIONS.md.
 */
type Blog = { slug: string; published: boolean };
const blogSlugs = (JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'blogs.json'), 'utf-8'),
) as Blog[])
  .filter((b) => b.published)
  .map((b) => b.slug);

const routes: { name: string; path: string }[] = [
  { name: 'home', path: '/' },
  { name: 'about', path: '/about' },
  { name: 'courses', path: '/courses' },
  { name: 'course-massage-therapy-fundamentals', path: '/courses/massage-therapy-fundamentals' },
  { name: 'gallery', path: '/gallery' },
  { name: 'contact', path: '/contact' },
  { name: 'blog', path: '/blog' },
  { name: 'sitemap-page', path: '/sitemap' },
  ...blogSlugs.map((slug) => ({ name: `blog-${slug}`, path: `/blog/${slug}` })),
];

// Elements that change over time even with animations frozen (auto-rotating content).
const DYNAMIC_SELECTORS: string[] = [];

for (const route of routes) {
  test(`baseline: ${route.name}`, async ({ page }) => {
    await prepareForScreenshot(page);
    const response = await page.goto(route.path, { waitUntil: 'load' });
    expect(response?.status(), `${route.path} status`).toBe(200);
    await settle(page);

    await expect(page).toHaveScreenshot(`${route.name}.png`, {
      fullPage: true,
      mask: DYNAMIC_SELECTORS.map((s) => page.locator(s)),
      timeout: 30_000,
    });
  });
}
