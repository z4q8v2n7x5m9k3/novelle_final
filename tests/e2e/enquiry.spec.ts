/**
 * Enquiry forms against the preview-mode test server. Since DECISIONS #118 a completed form opens
 * WhatsApp with the details ready to send and emails nothing: the forms are checked for inline
 * errors, the WhatsApp link they build, and that no email leaves. The enquiry API itself is still
 * covered below (rate limit, validation, honeypot) through the local mock of Resend.
 */
import { expect, request, test, type Browser, type Page } from '@playwright/test';
import { randomIp, runId } from './support/blog';
import { realPublishedCourse } from './support/courses';

test.describe.configure({ mode: 'serial' });

const PREVIEW = process.env.PREVIEW_BASE_URL!;
const MOCK = process.env.MOCK_RESEND_URL!;
const run = runId();
type Mail = { subject: string; text: string; html: string; to: string[]; reply_to: string; from: string };

async function mails(q: string): Promise<Mail[]> {
  const api = await request.newContext();
  const res = await api.get(`${MOCK}/__emails?q=${encodeURIComponent(q)}`);
  const items = (await res.json()).items as Mail[];
  await api.dispose();
  return items;
}

/** A fresh visitor on the preview server. `window.open` is recorded instead of leaving the site. */
async function visitor(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: PREVIEW, extraHTTPHeaders: { 'x-forwarded-for': randomIp() }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => {
    const opened: string[] = [];
    (window as unknown as { __opened: string[] }).__opened = opened;
    window.open = ((url?: string | URL) => {
      opened.push(String(url));
      return {} as Window;
    }) as typeof window.open;
  });
  return ctx.newPage();
}

/** The WhatsApp links the page opened, with the message text decoded. */
async function openedWhatsapp(page: Page): Promise<{ url: string; text: string }[]> {
  const urls = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
  return urls.map((url) => ({ url, text: new URL(url).searchParams.get('text') ?? '' }));
}

/** The fill-time trap needs a few seconds between showing the form and sending it. */
const humanPause = (page: Page) => page.waitForTimeout(3_200);

async function fillContact(page: Page, name: string, email: string) {
  const form = page.locator('#enquiry-form');
  await form.locator('[name="name"]').fill(name);
  await form.locator('[name="email"]').fill(email);
  await form.locator('[name="phone"]').fill('050 123 4567');
  await form.locator('[name="message"]').fill('Please send me the next intake dates. <b>not html</b>');
  await form.locator('[name="consent"]').check();
}

test('contact form: course pre-selected, opens WhatsApp once (double-click) with the details, emails nothing', async ({ browser }) => {
  const course = await realPublishedCourse();
  const page = await visitor(browser);
  await page.goto(`/contact?course=${course.slug}#enquiry-form`);
  const form = page.locator('#enquiry-form');
  await expect(form.locator('select[name="course"]')).toHaveValue(course.slug);
  const name = `E2E Enquiry ${run}`;
  await fillContact(page, name, `e2e-${run}@example.com`);
  await humanPause(page);
  await form.getByRole('button', { name: 'Chat on WhatsApp' }).dblclick();

  const success = page.getByTestId('enquiry-success').first();
  await expect(success).toBeVisible();
  await expect(success).toHaveAttribute('role', 'status');
  await expect(success.getByRole('heading', { name: 'Continue on WhatsApp' })).toBeFocused();

  const opened = await openedWhatsapp(page);
  expect(opened).toHaveLength(1);
  expect(opened[0].url).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
  expect(opened[0].text).toContain(`Name: ${name}`);
  expect(opened[0].text).toContain('Phone: 050 123 4567');
  expect(opened[0].text).toContain(`Email: e2e-${run}@example.com`);
  expect(opened[0].text).toContain(`Course: ${course.title}`);
  expect(opened[0].text).toContain('Message: Please send me the next intake dates.');
  await expect(success.getByRole('link', { name: 'Open WhatsApp' })).toHaveAttribute('href', opened[0].url);

  await page.waitForTimeout(1_000);
  expect(await mails(name)).toHaveLength(0);
  await page.context().close();
});

test('contact form: inline errors, focus on the first invalid field, WhatsApp not opened', async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto('/contact');
  const form = page.locator('#enquiry-form');
  await form.locator('[name="email"]').fill('not-an-email');
  await form.getByRole('button', { name: 'Chat on WhatsApp' }).click();
  await expect(form.getByTestId('field-error-name')).toBeVisible();
  await expect(form.getByTestId('field-error-email')).toBeVisible();
  await expect(form.getByTestId('field-error-phone')).toBeVisible();
  await expect(form.getByTestId('field-error-consent')).toBeVisible();
  await expect(form.locator('[name="name"]')).toBeFocused();
  await expect(form.locator('[name="name"]')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.locator('[name="name"]')).toHaveAttribute('aria-describedby', 'enquiry-form-name-error');
  // Editing a field clears its error.
  await form.locator('[name="name"]').fill('Layla');
  await expect(form.getByTestId('field-error-name')).toHaveCount(0);
  await expect(page.getByTestId('enquiry-success')).toHaveCount(0);
  expect(await openedWhatsapp(page)).toHaveLength(0);
  await page.context().close();
});

test('homepage visit form: errors first, then WhatsApp with the visit details', async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto('/');
  const form = page.getByTestId('visit-form');
  await form.scrollIntoViewIfNeeded();
  await form.getByRole('button', { name: 'Chat on WhatsApp' }).click();
  await expect(form.getByTestId('field-error-name')).toBeVisible();
  const name = `E2E Visit ${run}`;
  await form.locator('[name="name"]').fill(name);
  await form.locator('[name="phone"]').fill('+44 20 7946 0958');
  await form.locator('[name="email"]').fill(`e2e-visit-${run}@example.com`);
  await humanPause(page);
  await form.getByRole('button', { name: 'Chat on WhatsApp' }).click();
  await expect(page.getByTestId('enquiry-success')).toBeVisible();
  const opened = await openedWhatsapp(page);
  expect(opened).toHaveLength(1);
  expect(opened[0].text).toContain('I would like to book a visit');
  expect(opened[0].text).toContain(`Name: ${name}`);
  await page.waitForTimeout(1_000);
  expect(await mails(name)).toHaveLength(0);
  await page.context().close();
});

test('rate limit: the 6th enquiry from one IP within 10 minutes is refused (429)', async () => {
  const ip = randomIp();
  const api = await request.newContext({ baseURL: PREVIEW, extraHTTPHeaders: { 'x-forwarded-for': ip } });
  const statuses: number[] = [];
  for (let i = 1; i <= 6; i++) {
    const res = await api.post('/api/inquiries', {
      data: {
        source: 'visit',
        name: `E2E Rate ${run} ${i}`,
        email: `e2e-rate-${run}-${i}@example.com`,
        phone: '050 123 4567',
        website: '',
        startedAt: Date.now() - 30_000,
      },
    });
    statuses.push(res.status());
    if (i === 6) {
      expect(res.headers()['retry-after']).toMatch(/^\d+$/);
      expect((await res.json()).code).toBe('RATE_LIMITED');
    }
  }
  expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  expect(await mails(`E2E Rate ${run} 6`)).toHaveLength(0);
  await api.dispose();
});

test('API: validation 400, honeypot fake success, unknown course rejected', async () => {
  const api = await request.newContext({ baseURL: PREVIEW, extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });
  const base = { source: 'contact', name: `E2E Api ${run}`, email: `e2e-api-${run}@example.com`, phone: '050 123 4567', consent: true, website: '', startedAt: Date.now() - 30_000 };
  const bad = await api.post('/api/inquiries', { data: { ...base, email: 'x', consent: false } });
  expect(bad.status()).toBe(400);
  expect(Object.keys((await bad.json()).fieldErrors)).toEqual(expect.arrayContaining(['email']));
  const course = await api.post('/api/inquiries', { data: { ...base, course: 'e2e-no-such-course' } });
  expect(course.status()).toBe(400);
  const bot = await api.post('/api/inquiries', { data: { ...base, website: 'http://spam' } });
  expect(bot.status()).toBe(200);
  expect(await bot.json()).toEqual({ ok: true });
  const fast = await api.post('/api/inquiries', { data: { ...base, startedAt: Date.now() } });
  expect(fast.status()).toBe(200);
  expect(await mails(`E2E Api ${run}`)).toHaveLength(0);
  await api.dispose();
});
