/**
 * Refreshes the P5 screenshots in docs/screenshots for docs/ADMIN_GUIDE.md. Opt-in:
 *   CAPTURE_ADMIN_SCREENSHOTS=1 npx playwright test tests/e2e/settings-screenshots.spec.ts --project=seo-settings --no-deps
 * Read-only: opens the settings pages as a throwaway admin and fills nothing in. Shows a contact
 * form error on the preview server (no email is sent: the form is submitted empty).
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { missingServiceRole, readState } from './support/e2e-users';
import { signIn } from './support/blog';

const missing = missingServiceRole();
const dir = path.resolve(__dirname, '..', '..', 'docs', 'screenshots');

test.skip(process.env.CAPTURE_ADMIN_SCREENSHOTS !== '1', 'set CAPTURE_ADMIN_SCREENSHOTS=1 to refresh docs/screenshots');

test('site settings, SEO settings and contact form errors', async ({ page, browser }) => {
  test.skip(Boolean(missing), missing ?? '');
  test.setTimeout(120_000);
  fs.mkdirSync(dir, { recursive: true });
  await signIn(page, readState()!.admin);

  await page.goto('/admin/settings');
  await expect(page.getByTestId('hours-editor')).toBeVisible();
  await page.screenshot({ path: path.join(dir, 'admin-site-settings.png'), fullPage: true });

  await page.goto('/admin/seo');
  await expect(page.getByTestId('seo-page-home')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(dir, 'admin-seo-settings.png'), fullPage: true });

  const ctx = await browser.newContext({ baseURL: process.env.PREVIEW_BASE_URL, viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => sessionStorage.setItem('novelle-loader-seen', 'true'));
  const pub = await ctx.newPage();
  await pub.goto('/contact');
  await expect(pub.locator('body.loaded')).toBeAttached({ timeout: 15_000 });
  const form = pub.locator('#enquiry-form');
  await form.getByRole('button', { name: 'Chat on WhatsApp' }).click();
  await expect(form.getByTestId('field-error-name')).toBeVisible();
  await form.scrollIntoViewIfNeeded();
  await pub.waitForTimeout(800);
  await form.screenshot({ path: path.join(dir, 'contact-form-errors.png') });
  await ctx.close();
});
