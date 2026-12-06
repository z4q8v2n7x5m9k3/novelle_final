/**
 * P5 enquiry forms (D-02) against the preview-mode test server, which sends through a local mock
 * of Resend (tests/support/mock-resend.mjs): success with the course pre-selected, inline errors,
 * double-submit prevention, honeypot (fake success, nothing sent), rate limit on the 6th submit,
 * and a forced send failure that shows an error with WhatsApp and phone instead of success.
 * Every enquiry is addressed to delivered@resend.dev and named with this run's id.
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

/** A fresh visitor (own IP, so per-IP limits never leak between tests) on the preview server. */
async function visitor(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: PREVIEW, extraHTTPHeaders: { 'x-forwarded-for': randomIp() }, reducedMotion: 'reduce' });
  return ctx.newPage();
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

test('contact form: course pre-selected, sent once (double-click), accessible success', async ({ browser }) => {
  const course = await realPublishedCourse();
  const page = await visitor(browser);
  await page.goto(`/contact?course=${course.slug}#enquiry-form`);
  const form = page.locator('#enquiry-form');
  await expect(form.locator('select[name="course"]')).toHaveValue(course.slug);
  const name = `E2E Enquiry ${run}`;
  await fillContact(page, name, `e2e-${run}@example.com`);
  await humanPause(page);
  await form.getByRole('button', { name: 'Send Enquiry' }).dblclick();

  const success = page.getByTestId('enquiry-success').first();
  await expect(success).toBeVisible();
  await expect(success).toHaveAttribute('role', 'status');
  await expect(success.getByRole('heading', { name: 'Enquiry Received' })).toBeFocused();

  await expect.poll(async () => (await mails(name)).length, { timeout: 10_000 }).toBe(1);
  const [mail] = await mails(name);
  expect(mail.subject).toBe(`New enquiry: ${course.title} — ${name}`);
  expect(mail.to).toEqual(['delivered@resend.dev']);
  expect(mail.reply_to).toBe(`e2e-${run}@example.com`);
  expect(mail.from).toBe('Al Novelle Website <onboarding@resend.dev>');
  expect(mail.html).toContain('&lt;b&gt;not html&lt;/b&gt;');
  expect(mail.html).not.toContain('<b>not html</b>');
  expect(mail.text).toContain('Phone: +971501234567');
  await page.context().close();
});

test('contact form: inline errors, focus on the first invalid field, nothing sent', async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto('/contact');
  const form = page.locator('#enquiry-form');
  await form.locator('[name="email"]').fill('not-an-email');
  await form.getByRole('button', { name: 'Send Enquiry' }).click();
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
  await page.context().close();
});

test('honeypot: looks successful, sends nothing', async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto('/contact');
  const name = `E2E Honeypot ${run}`;
  await fillContact(page, name, `e2e-hp-${run}@example.com`);
  await page.locator('#enquiry-form input[name="website"]').evaluate((el: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(el, 'https://spam.example');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await humanPause(page);
  await page.locator('#enquiry-form').getByRole('button', { name: 'Send Enquiry' }).click();
  await expect(page.getByTestId('enquiry-success').first()).toBeVisible();
  await page.waitForTimeout(1_000);
  expect(await mails(name)).toHaveLength(0);
  await page.context().close();
});

test('send failure: error with WhatsApp and phone, never success', async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto('/contact');
  const name = `E2E force-fail ${run}`;
  await fillContact(page, name, `e2e-ff-${run}@example.com`);
  await humanPause(page);
  await page.locator('#enquiry-form').getByRole('button', { name: 'Send Enquiry' }).click();
  const error = page.locator('#enquiry-form').getByTestId('enquiry-error');
  await expect(error).toBeVisible();
  await expect(error).toHaveAttribute('role', 'alert');
  await expect(error).toHaveAttribute('data-code', 'SEND_FAILED');
  await expect(error).toBeFocused();
  await expect(error.getByRole('link', { name: 'WhatsApp us' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=/);
  await expect(error.getByRole('link', { name: /^Call / })).toHaveAttribute('href', /^tel:\+\d+$/);
  await expect(page.getByTestId('enquiry-success')).toHaveCount(0);
  // The form keeps the visitor's input for a retry.
  await expect(page.locator('#enquiry-form [name="name"]')).toHaveValue(name);
  await page.context().close();
});

test('homepage "Book a Visit" form sends with the same protections', async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto('/');
  const form = page.getByTestId('visit-form');
  await form.scrollIntoViewIfNeeded();
  await form.getByRole('button', { name: 'Book a Visit' }).click();
  await expect(form.getByTestId('field-error-name')).toBeVisible();
  const name = `E2E Visit ${run}`;
  await form.locator('[name="name"]').fill(name);
  await form.locator('[name="phone"]').fill('+44 20 7946 0958');
  await form.locator('[name="email"]').fill(`e2e-visit-${run}@example.com`);
  await humanPause(page);
  await form.getByRole('button', { name: 'Book a Visit' }).click();
  await expect(page.getByTestId('enquiry-success')).toBeVisible();
  await expect.poll(async () => (await mails(name)).length, { timeout: 10_000 }).toBe(1);
  const [mail] = await mails(name);
  expect(mail.subject).toBe(`New enquiry: General — ${name}`);
  expect(mail.text).toContain('Form: Book your visit form');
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
