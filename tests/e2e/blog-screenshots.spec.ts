/**
 * Refreshes the blog CMS screenshots in docs/screenshots for docs/ADMIN_GUIDE.md. Opt-in:
 *   CAPTURE_ADMIN_SCREENSHOTS=1 npx playwright test tests/e2e/blog-screenshots.spec.ts --project=blog-cms --no-deps
 * Read-only on real content: it opens a seeded article in the editor but never saves it. The one
 * image it uploads (so the library is not empty) is an e2e fixture and is removed afterwards.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { missingServiceRole, readState } from './support/e2e-users';
import { E2E_FILE_PREFIX, cleanupBlogFixtures, runId, samplePng, signIn } from './support/blog';

const missing = missingServiceRole();
const dir = path.resolve(__dirname, '..', '..', 'docs', 'screenshots');
const run = runId();
const SEEDED_SLUG = 'understanding-laser-hair-removal-safety-skin-types';

test.describe.configure({ mode: 'serial' });
test.skip(process.env.CAPTURE_ADMIN_SCREENSHOTS !== '1', 'set CAPTURE_ADMIN_SCREENSHOTS=1 to refresh docs/screenshots');
test.afterAll(async () => {
  if (!missing && process.env.CAPTURE_ADMIN_SCREENSHOTS === '1') await cleanupBlogFixtures(run);
});

test('blog list, editor, SEO panel and media library', async ({ page }) => {
  test.skip(Boolean(missing), missing ?? '');
  test.setTimeout(180_000);
  fs.mkdirSync(dir, { recursive: true });
  await signIn(page, readState()!.editor);

  await page.goto('/admin/blog');
  await expect(page.getByRole('heading', { name: 'Blog', level: 1 })).toBeVisible();
  await page.screenshot({ path: path.join(dir, 'admin-blog-list.png'), fullPage: true });

  await page.getByRole('link', { name: /Understanding Laser Hair Removal/ }).first().click();
  await expect(page.getByLabel('Slug', { exact: true })).toHaveValue(SEEDED_SLUG);
  await expect(page.frameLocator('.tox-edit-area iframe').locator('body h2').first()).toBeVisible();
  await page.screenshot({ path: path.join(dir, 'admin-post-editor.png'), fullPage: true });
  const seo = page.locator('.adm-card', { has: page.getByRole('heading', { name: 'SEO', exact: true }) });
  await seo.scrollIntoViewIfNeeded();
  await seo.screenshot({ path: path.join(dir, 'admin-seo-panel.png') });

  const up = await page.request.post('/api/admin/media', {
    multipart: { file: { name: `${E2E_FILE_PREFIX}-${run}-sample.png`, mimeType: 'image/png', buffer: await samplePng() }, alt: 'Sample image' },
  });
  expect(up.status()).toBe(201);
  await page.goto('/admin/media');
  await page.getByTestId('media-tile').first().click();
  await expect(page.getByTestId('media-url')).toBeVisible();
  await expect
    .poll(() => page.locator('main img').evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0)))
    .toBe(true);
  await page.screenshot({ path: path.join(dir, 'admin-media-library.png'), fullPage: true });
});
