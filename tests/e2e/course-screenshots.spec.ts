/**
 * Refreshes the course screenshots in docs/screenshots for docs/ADMIN_GUIDE.md. Opt-in:
 *   CAPTURE_ADMIN_SCREENSHOTS=1 npx playwright test tests/e2e/course-screenshots.spec.ts --project=course-ui --no-deps
 * Read-only: it opens a real published course in the editor but never saves it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { missingServiceRole, readState } from './support/e2e-users';
import { signIn } from './support/blog';
import { realPublishedCourse } from './support/courses';

const missing = missingServiceRole();
const dir = path.resolve(__dirname, '..', '..', 'docs', 'screenshots');

test.describe.configure({ mode: 'serial' });
test.skip(process.env.CAPTURE_ADMIN_SCREENSHOTS !== '1', 'set CAPTURE_ADMIN_SCREENSHOTS=1 to refresh docs/screenshots');

async function settle(page: import('@playwright/test').Page) {
  await expect
    .poll(() => page.locator('img').evaluateAll((imgs) => imgs.filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => (i as HTMLImageElement).complete)))
    .toBe(true);
  await page.waitForTimeout(600);
}

test('course list, editor and public course page', async ({ page, browser, baseURL }) => {
  test.skip(Boolean(missing), missing ?? '');
  test.setTimeout(180_000);
  fs.mkdirSync(dir, { recursive: true });
  const real = await realPublishedCourse();
  await signIn(page, readState()!.courseEditor);

  await page.goto('/admin/courses');
  await expect(page.getByTestId('course-table')).toBeVisible();
  await page.screenshot({ path: path.join(dir, 'admin-course-list.png'), fullPage: true });

  await page.goto(`/admin/courses/${real.id}`);
  await expect(page.getByLabel('Slug', { exact: true })).toHaveValue(real.slug);
  await expect(page.locator('section[data-section="overview"] .tox-edit-area iframe')).toBeVisible();
  await settle(page);
  await page.screenshot({ path: path.join(dir, 'admin-course-editor.png') });

  const desktop = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  await desktop.addInitScript(() => sessionStorage.setItem('novelle-loader-seen', 'true')); // returning visitor: no loading screen
  const pub = await desktop.newPage();
  await pub.goto(`/courses/${real.slug}`);
  await expect(pub.locator('body.loaded')).toBeAttached({ timeout: 15_000 });
  await settle(pub);
  await pub.screenshot({ path: path.join(dir, 'course-page-desktop.png') });
  await desktop.close();

  const phone = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await phone.addInitScript(() => sessionStorage.setItem('novelle-loader-seen', 'true'));
  const mob = await phone.newPage();
  await mob.goto(`/courses/${real.slug}`);
  await expect(mob.locator('body.loaded')).toBeAttached({ timeout: 15_000 });
  await mob.evaluate(() => document.querySelector('[aria-labelledby="cp-overview"]')?.scrollIntoView());
  await settle(mob);
  await mob.screenshot({ path: path.join(dir, 'course-page-mobile.png') });
  await phone.close();
});
