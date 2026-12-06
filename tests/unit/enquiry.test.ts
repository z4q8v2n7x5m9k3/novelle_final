import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIMITS, MIN_FILL_MS, enquirySchema, enquirySubject, isLikelyBot, normalisePhone } from '@/lib/enquiry/schema';
import { buildEnquiryEmail, escapeHtml } from '@/lib/enquiry/email';
import { INTERIM_FROM, emailConfig, sendEnquiryEmail } from '@/lib/enquiry/send';

const valid = { source: 'contact', name: 'Layla Haddad', email: 'layla@example.com', phone: '050 123 4567', consent: true, message: 'Hello' } as const;

describe('normalisePhone (D-02)', () => {
  it.each([
    ['+971 50 762 9543', '+971507629543'],
    ['00971 50 762 9543', '+971507629543'],
    ['971 50 762 9543', '+971507629543'],
    ['050-762-9543', '+971507629543'],
    ['02 123 4567', '+97121234567'],
    ['+44 20 7946 0958', '+442079460958'],
    ['(+1) 415 555 0100'.replace('(+1)', '+1'), '+14155550100'],
  ])('%s → %s', (input, out) => expect(normalisePhone(input)).toBe(out));
  it.each(['', '12345', 'call me', '+971 50 abc', '++971501234567', '050 123', '0501234567890123'])('rejects %j', (input) => expect(normalisePhone(input)).toBeNull());
});

describe('enquirySchema', () => {
  it('accepts a valid contact enquiry and normalises the phone', () => {
    const r = enquirySchema.parse(valid);
    expect(r.phone).toBe('+971501234567');
    expect(r.course).toBeUndefined();
  });
  it('contact form requires consent; visit form does not', () => {
    expect(enquirySchema.safeParse({ ...valid, consent: false }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, source: 'visit', consent: undefined }).success).toBe(true);
  });
  it('length limits', () => {
    expect(enquirySchema.safeParse({ ...valid, name: 'A' }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, name: 'A'.repeat(LIMITS.name.max + 1) }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, message: 'x'.repeat(LIMITS.message + 1) }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, email: `${'a'.repeat(250)}@x.co` }).success).toBe(false);
  });
  it('course must look like a slug (titles and markup rejected); blank means general', () => {
    expect(enquirySchema.parse({ ...valid, course: 'dermaplaning' }).course).toBe('dermaplaning');
    expect(enquirySchema.parse({ ...valid, course: '' }).course).toBeUndefined();
    expect(enquirySchema.safeParse({ ...valid, course: 'Dermaplaning Course' }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, course: '<script>' }).success).toBe(false);
  });
  it('preferred date must be an ISO date', () => {
    expect(enquirySchema.safeParse({ ...valid, source: 'visit', preferredDate: '2026-12-31' }).success).toBe(true);
    expect(enquirySchema.safeParse({ ...valid, source: 'visit', preferredDate: '31/12/2026' }).success).toBe(false);
  });
  it('unknown source rejected', () => {
    expect(enquirySchema.safeParse({ ...valid, source: 'other' }).success).toBe(false);
  });
});

describe('bot traps', () => {
  const now = 1_800_000_000_000;
  it('honeypot filled → bot', () => expect(isLikelyBot({ website: 'http://spam', startedAt: now - 60_000 }, now)).toBe(true));
  it('filled faster than a person can → bot', () => expect(isLikelyBot({ website: '', startedAt: now - (MIN_FILL_MS - 1) }, now)).toBe(true));
  it('missing or absurd start time → bot', () => {
    expect(isLikelyBot({}, now)).toBe(true);
    expect(isLikelyBot({ startedAt: 'x' }, now)).toBe(true);
    expect(isLikelyBot({ startedAt: now + 10_000 }, now)).toBe(true);
    expect(isLikelyBot({ startedAt: now - 2 * 24 * 3600_000 }, now)).toBe(true);
  });
  it('a normal person passes', () => expect(isLikelyBot({ website: '', startedAt: now - 20_000 }, now)).toBe(false));
});

describe('email content', () => {
  it('escapes HTML in every value', () => {
    expect(escapeHtml(`<b onclick="x">'&'</b>`)).toBe('&lt;b onclick=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/b&gt;');
    const e = enquirySchema.parse({ ...valid, name: '<img src=x onerror=alert(1)>', message: '<script>alert(1)</script>' });
    const mail = buildEnquiryEmail(e, null, new Date('2026-12-06T10:00:00Z'));
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).not.toContain('<img src=x');
    expect(mail.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(mail.text).toContain('Message: <script>alert(1)</script>'); // plain text is not HTML
    expect(mail.text).toContain('Phone: +971501234567');
  });
  it('subject: "New enquiry: <course or General> — <name>", no header injection', () => {
    expect(enquirySubject('Dermaplaning', 'Layla')).toBe('New enquiry: Dermaplaning — Layla');
    expect(enquirySubject(null, 'Layla')).toBe('New enquiry: General — Layla');
    expect(enquirySubject(null, 'A\r\nBcc: x@y.z')).not.toMatch(/[\r\n]/);
  });
  it('lists the course title, form and marketing choice; UAE time', () => {
    const e = enquirySchema.parse({ ...valid, course: 'dermaplaning', marketing: true });
    const mail = buildEnquiryEmail(e, 'Dermaplaning', new Date('2026-12-06T10:00:00Z'));
    expect(mail.subject).toBe('New enquiry: Dermaplaning — Layla Haddad');
    expect(mail.text).toContain('Course: Dermaplaning');
    expect(mail.text).toContain('Form: Contact page enquiry form');
    expect(mail.text).toContain('Marketing updates: Yes, opted in');
    expect(mail.text).toMatch(/Received: 6 Dec 2026, 14:00 \(UAE time\)/);
  });
});

describe('Resend sending', () => {
  const mail = { subject: 's', html: '<p>h</p>', text: 't' };
  afterEach(() => vi.unstubAllGlobals());

  it('emailConfig needs the key and the inbox; interim sender by default; API override ignored in production', () => {
    expect(emailConfig({})).toBeNull();
    expect(emailConfig({ RESEND_API_KEY: 'k' })).toBeNull();
    expect(emailConfig({ RESEND_API_KEY: 'k', ENQUIRY_TO_EMAIL: 'to@x.ae' })).toEqual({ apiKey: 'k', to: 'to@x.ae', from: INTERIM_FROM, apiBase: 'https://api.resend.com' });
    expect(emailConfig({ RESEND_API_KEY: 'k', ENQUIRY_TO_EMAIL: 't', RESEND_API_URL: 'http://127.0.0.1:1/' })?.apiBase).toBe('http://127.0.0.1:1');
    expect(emailConfig({ RESEND_API_KEY: 'k', ENQUIRY_TO_EMAIL: 't', RESEND_API_URL: 'http://evil', VERCEL_ENV: 'production' })?.apiBase).toBe('https://api.resend.com');
  });
  it('not configured → not_configured, no request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await sendEnquiryEmail(mail, 'r@x.com', null)).toEqual({ ok: false, reason: 'not_configured' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('sends with reply-to, from, to, html and text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'em_1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await sendEnquiryEmail(mail, 'r@x.com', { apiKey: 'k', to: 'to@x.ae', from: 'F <f@x.ae>', apiBase: 'https://api.resend.com' });
    expect(r).toEqual({ ok: true, id: 'em_1' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer k');
    expect(JSON.parse(init.body)).toEqual({ from: 'F <f@x.ae>', to: ['to@x.ae'], reply_to: 'r@x.com', subject: 's', html: '<p>h</p>', text: 't' });
  });
  it('a Resend error or network failure → failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 422 })));
    const cfg = { apiKey: 'k', to: 't', from: 'f', apiBase: 'https://api.resend.com' };
    expect(await sendEnquiryEmail(mail, 'r@x.com', cfg)).toEqual({ ok: false, reason: 'failed' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')));
    expect(await sendEnquiryEmail(mail, 'r@x.com', cfg)).toEqual({ ok: false, reason: 'failed' });
  });
});
