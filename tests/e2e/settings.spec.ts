/**
 * P5 site settings and SEO settings end to end: the API's role rules and status codes, and admin
 * edits (phone, hours, local-business flag, a page SEO title) showing on the public site, in its
 * metadata and in its JSON-LD. Every changed setting is restored afterwards, even on failure.
 */
import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { readState } from './support/e2e-users';
import { runId, staffContext } from './support/blog';
import { expectNoCspViolations } from './support/csp';

test.describe.configure({ mode: 'serial' });

type Entry = { key: string; value: unknown; updatedAt: string };
const RESTORE_KEYS = { settings: ['contact.phone', 'contact.hours', 'contact.map_embed_url', 'business.info'], seo: ['seo.page.about'] } as const;

let admin: BrowserContext;
let editor: BrowserContext;
const original: Record<string, Entry> = {};

async function load(api: APIRequestContext, route: 'settings' | 'seo'): Promise<Record<string, Entry>> {
  const res = await api.get(`/api/admin/${route}`);
  expect(res.status(), `GET ${route}`).toBe(200);
  return (await res.json()).items;
}

/** Puts the original values back with the current updated_at stamps. */
async function restore(api: APIRequestContext) {
  for (const route of ['settings', 'seo'] as const) {
    const keys = RESTORE_KEYS[route].filter((k) => original[k]);
    if (!keys.length) continue;
    const now = await load(api, route);
    const items = keys.map((k) => ({ key: k, value: original[k].value, expectedUpdatedAt: now[k].updatedAt }));
    const res = await api.patch(`/api/admin/${route}`, { data: { items } });
    expect(res.status(), `restore ${route}`).toBe(200);
  }
}

test.beforeAll(async ({ browser, baseURL }) => {
  const state = readState();
  test.skip(!state, 'needs the e2e users');
  admin = await staffContext(browser, state!.admin, baseURL);
  editor = await staffContext(browser, state!.editor, baseURL);
  Object.assign(original, await load(admin.request, 'settings'), await load(admin.request, 'seo'));
});

test.afterAll(async () => {
  if (admin) await restore(admin.request);
  await admin?.close();
  await editor?.close();
  expectNoCspViolations();
});

test.describe('settings API', () => {
  test('401 signed out; editor 403 on settings and allowed on SEO', async ({ playwright, baseURL }) => {
    const anon = await playwright.request.newContext({ baseURL });
    expect((await anon.get('/api/admin/settings')).status()).toBe(401);
    expect((await anon.get('/api/admin/seo')).status()).toBe(401);
    expect((await anon.patch('/api/admin/seo', { data: { items: [] } })).status()).toBe(401);
    await anon.dispose();

    const ed = editor.request;
    expect((await ed.get('/api/admin/settings')).status()).toBe(403);
    const phone = original['contact.phone'];
    expect((await ed.patch('/api/admin/settings', { data: { items: [{ key: phone.key, value: '+971 50 000 0000', expectedUpdatedAt: phone.updatedAt }] } })).status()).toBe(403);
    // A site key smuggled through the SEO route is refused too.
    expect((await ed.patch('/api/admin/seo', { data: { items: [{ key: phone.key, value: '+971 50 000 0000', expectedUpdatedAt: phone.updatedAt }] } })).status()).toBe(403);
    const seo = await ed.get('/api/admin/seo');
    expect(seo.status()).toBe(200);
    expect(Object.keys((await seo.json()).items).every((k: string) => k.startsWith('seo.'))).toBe(true);
  });

  test('400 with field errors; 409 on a stale edit', async () => {
    const api = admin.request;
    const bad = await api.patch('/api/admin/settings', { data: { items: [{ key: 'contact.email', value: 'not-an-email', expectedUpdatedAt: original['contact.phone'].updatedAt }] } });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).fieldErrors).toHaveProperty(['contact.email']);
    const badMap = await api.patch('/api/admin/settings', { data: { items: [{ key: 'contact.map_embed_url', value: 'https://evil.example/maps/embed?pb=1', expectedUpdatedAt: original['contact.map_embed_url'].updatedAt }] } });
    expect(badMap.status()).toBe(400);
    expect((await badMap.json()).fieldErrors).toHaveProperty(['contact.map_embed_url']);
    expect((await api.patch('/api/admin/settings', { data: { nope: true } })).status()).toBe(400);

    // Editor saves page SEO (allowed), then a save based on the old stamp is stale.
    const about = original['seo.page.about'];
    const first = await editor.request.patch('/api/admin/seo', { data: { items: [{ key: about.key, value: about.value, expectedUpdatedAt: about.updatedAt }] } });
    expect(first.status()).toBe(200);
    const stale = await api.patch('/api/admin/seo', { data: { items: [{ key: about.key, value: about.value, expectedUpdatedAt: about.updatedAt }] } });
    expect(stale.status()).toBe(409);
    expect((await stale.json()).code).toBe('STALE');
  });
});

test('a save that stalls says so, keeps the edit and offers a retry (nothing reaches the server)', async () => {
  test.setTimeout(90_000);
  const page = await admin.newPage();
  let calls = 0;
  await page.route('**/api/admin/settings', async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue();
    calls += 1;
    if (calls === 1) return; // never answered
    await route.fulfill({ status: 503, json: { error: 'The server is taking too long to respond. Your changes are kept, try again.', code: 'UNAVAILABLE' } });
  });
  await page.goto('/admin/settings');
  await page.getByTestId('settings-phone').fill('+971 50 111 2222');
  await page.getByTestId('settings-save').click();
  await expect(page.getByText('Save is taking too long — your changes are kept, try again.')).toBeVisible({ timeout: 25_000 });
  await expect(page.getByTestId('settings-phone')).toHaveValue('+971 50 111 2222');
  await page.getByTestId('save-retry').click();
  await expect(page.getByTestId('settings-save-bar').getByText('The server is taking too long to respond.')).toBeVisible();
  await expect(page.getByTestId('settings-phone')).toHaveValue('+971 50 111 2222');
  expect(calls).toBe(2);
  page.on('dialog', (d) => void d.accept());
  await page.close();
});

test.describe('admin edits show on the site', () => {
  test('content editor is blocked from /admin/settings and can open /admin/seo', async () => {
    const page = await editor.newPage();
    const res = await page.goto('/admin/settings');
    expect(res?.status()).toBe(403);
    await expect(page.getByRole('heading', { name: /don.t have access/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Site Settings' })).toHaveCount(0);
    expect((await page.goto('/admin/seo'))?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'SEO Settings', level: 1 })).toBeVisible();
    await page.close();
  });

  test('phone, hours and local-business flag → footer, contact page and JSON-LD; page SEO title → <title>', async () => {
    test.setTimeout(180_000);
    const run = runId();
    const phone = `+971 50 ${run.slice(0, 3).replace(/\D/g, '1').padEnd(3, '1')} ${run.slice(3).replace(/\D/g, '2').padEnd(4, '2')}`;
    const aboutTitle = `E2E About ${run}`;
    const aboutDescription = `E2E description ${run} of the About page, edited in SEO settings and expected in the page head, in full, exactly as typed here.`;
    const mapUrl = `https://www.google.com/maps/embed?pb=e2e-${run}`;
    try {
      const page = await admin.newPage();

      await page.goto('/admin/settings');
      await page.getByTestId('settings-phone').fill(phone);
      await page.getByLabel('Saturday opens').fill('10:00');
      await page.getByLabel('Contact page map').fill(mapUrl);
      await page.getByRole('switch', { name: /Address, opening hours and map position are confirmed/ }).click();
      await page.getByTestId('settings-save').click();
      await expect(page.getByText('All changes saved')).toBeVisible({ timeout: 25_000 }); // the save's own deadline is 20 s

      await page.goto('/admin/seo');
      await page.getByTestId('seo-page-about').getByLabel('SEO title').fill(aboutTitle);
      await page.getByTestId('seo-page-about').getByLabel('Meta description').fill(aboutDescription);
      await expect(page.getByTestId('seo-page-about').getByTestId('seo-snippet')).toContainText(`${aboutTitle} | Al Novelle`);
      await page.getByTestId('settings-save').click();
      await expect(page.getByText('All changes saved')).toBeVisible({ timeout: 25_000 }); // the save's own deadline is 20 s

      // Public site: footer and contact page.
      const site = await admin.newPage();
      await expect(async () => {
        await site.goto('/');
        await expect(site.locator('footer')).toContainText(phone, { timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
      await expect(site.locator('footer')).toContainText('Saturday');
      await expect(site.locator('footer')).toContainText('10:00 AM – 6:00 PM');

      // JSON-LD: telephone, LocalBusiness, address and the new Saturday hours.
      const graph = JSON.parse((await site.getByTestId('site-jsonld').textContent()) || '{}');
      const org = graph['@graph'].find((n: { '@id': string }) => n['@id'].endsWith('/#organization'));
      expect(org.telephone).toBe(phone);
      expect(org['@type']).toEqual(['EducationalOrganization', 'LocalBusiness']);
      expect(org.address.streetAddress).toBeTruthy();
      expect(org.openingHoursSpecification).toEqual(
        expect.arrayContaining([expect.objectContaining({ dayOfWeek: ['Saturday'], opens: '10:00', closes: '18:00' })]),
      );

      await site.goto('/contact');
      await expect(site.locator('iframe[title="Al Novelle Academy Location"]')).toHaveAttribute('src', mapUrl);
      await expect(site.getByText(phone).first()).toBeVisible();
      await expect(site.locator(`a[href="tel:${phone.replace(/\s/g, '')}"]`).first()).toBeAttached();

      // Metadata: the About page title.
      await expect(async () => {
        await site.goto('/about');
        expect(await site.title()).toBe(`${aboutTitle} | Al Novelle`);
      }).toPass({ timeout: 30_000 });
      await expect(site.locator('meta[name="description"]')).toHaveAttribute('content', aboutDescription);
      await expect(site.locator('meta[property="og:title"]')).toHaveAttribute('content', `${aboutTitle} | Al Novelle`);
      await site.close();
      await page.close();
    } finally {
      await restore(admin.request); // again in afterAll, then exactly (stamps included) in global teardown
    }
    const check = await admin.newPage();
    await expect(async () => {
      await check.goto('/');
      await expect(check.locator('footer')).toContainText(String(original['contact.phone'].value), { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await check.close();
  });
});
