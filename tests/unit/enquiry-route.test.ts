import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { LIMITS } from '@/lib/enquiry/schema';

const valid = { source: 'contact', name: 'Layla Haddad', email: 'layla@example.com', phone: '050 123 4567', consent: true, message: 'Hello' } as const;

// ---- Route handler, with the database, rate limiter and Resend mocked -----------------------------
const mocks = vi.hoisted(() => ({
  consumeLimits: vi.fn(),
  getCourseOptions: vi.fn(),
  sendEnquiryEmail: vi.fn(),
}));
vi.mock('@/lib/auth/rate-limit', () => ({ consumeLimits: mocks.consumeLimits }));
vi.mock('@/lib/data/public', () => ({ getCourseOptions: mocks.getCourseOptions }));
vi.mock('@/lib/enquiry/send', async (orig) => ({ ...(await orig<typeof import('@/lib/enquiry/send')>()), sendEnquiryEmail: mocks.sendEnquiryEmail }));

describe('POST /api/inquiries', () => {
  let POST: (req: NextRequest) => Promise<Response>;
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.consumeLimits.mockResolvedValue({ ok: true });
    mocks.getCourseOptions.mockResolvedValue([{ slug: 'dermaplaning', title: 'Dermaplaning' }]);
    mocks.sendEnquiryEmail.mockResolvedValue({ ok: true, id: 'x' });
    ({ POST } = await import('@/app/api/inquiries/route'));
  });
  const req = (body: unknown, headers: Record<string, string> = {}) =>
    new NextRequest('http://localhost/api/inquiries', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const human = (extra: Record<string, unknown> = {}) => ({ ...valid, website: '', startedAt: Date.now() - 30_000, ...extra });

  it('200 only after the email is sent; course title goes in the email', async () => {
    const res = await POST(req(human({ course: 'dermaplaning' })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const [email, replyTo] = mocks.sendEnquiryEmail.mock.calls[0];
    expect(email.subject).toBe('New enquiry: Dermaplaning — Layla Haddad');
    expect(replyTo).toBe('layla@example.com');
  });
  it('honeypot: fake success, nothing sent, not rate-counted', async () => {
    const res = await POST(req(human({ website: 'spam.example' })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mocks.sendEnquiryEmail).not.toHaveBeenCalled();
    expect(mocks.consumeLimits).not.toHaveBeenCalled();
  });
  it('time trap: too fast → fake success, nothing sent', async () => {
    const res = await POST(req(human({ startedAt: Date.now() - 500 })));
    expect(res.status).toBe(200);
    expect(mocks.sendEnquiryEmail).not.toHaveBeenCalled();
  });
  it('400 with field errors on invalid input', async () => {
    const res = await POST(req(human({ email: 'nope', consent: false })));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(Object.keys(body.fieldErrors)).toEqual(expect.arrayContaining(['email']));
    expect(mocks.sendEnquiryEmail).not.toHaveBeenCalled();
  });
  it('400 on the course field for an unknown or unpublished course', async () => {
    const res = await POST(req(human({ course: 'draft-course' })));
    expect(res.status).toBe(400);
    expect((await res.json()).fieldErrors).toEqual({ course: 'Please choose a course from the list.' });
  });
  it('429 with Retry-After when rate-limited (IP and email rules checked)', async () => {
    mocks.consumeLimits.mockResolvedValue({ ok: false, retryAfterSeconds: 420 });
    const res = await POST(req(human()));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('420');
    const rules = mocks.consumeLimits.mock.calls[0][0].map((c: { rule: { name: string } }) => c.rule.name);
    expect(rules).toEqual(['enquiry:ip', 'enquiry:email']);
    expect(mocks.sendEnquiryEmail).not.toHaveBeenCalled();
  });
  it('502 when the send fails; 503 when email is not configured (never success)', async () => {
    mocks.sendEnquiryEmail.mockResolvedValue({ ok: false, reason: 'failed' });
    let res = await POST(req(human()));
    expect(res.status).toBe(502);
    expect((await res.json()).code).toBe('SEND_FAILED');
    mocks.sendEnquiryEmail.mockResolvedValue({ ok: false, reason: 'not_configured' });
    res = await POST(req(human()));
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('EMAIL_NOT_CONFIGURED');
  });
  it('415 / 413 / 400 for non-JSON, oversized and malformed bodies', async () => {
    expect((await POST(req('x', { 'content-type': 'text/plain' }))).status).toBe(415);
    expect((await POST(req(human({ message: 'x'.repeat(LIMITS.bodyBytes) })))).status).toBe(413);
    expect((await POST(req('{bad'))).status).toBe(400);
  });
  it('503 when the rate limiter is unavailable', async () => {
    mocks.consumeLimits.mockRejectedValue(new Error('db down'));
    expect((await POST(req(human()))).status).toBe(503);
  });
});
