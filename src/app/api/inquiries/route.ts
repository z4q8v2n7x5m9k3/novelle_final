import type { NextRequest } from 'next/server';
import { jsonError, jsonOk, validationError } from '@/lib/api/json';
import { LIMITS as RATE, clientIp, normaliseEmail } from '@/lib/auth/rate-limit-policy';
import { consumeLimits } from '@/lib/auth/rate-limit';
import { getCourseOptions } from '@/lib/data/public';
import { LIMITS, enquirySchema, isLikelyBot } from '@/lib/enquiry/schema';
import { buildEnquiryEmail } from '@/lib/enquiry/email';
import { sendEnquiryEmail } from '@/lib/enquiry/send';

/**
 * POST /api/inquiries (D-02). Order of checks:
 *  1. JSON only, body at most 16 KB (415 / 413 / 400).
 *  2. Bot traps (honeypot, fill time): a normal-looking 200 { ok: true }, nothing sent, not counted.
 *  3. Validation: 400 with field errors.
 *  4. Rate limits: 5 per 10 min per IP, 3 per hour per email (429 with Retry-After).
 *  5. Course, when given, must be a published course slug (400 on the course field).
 *  6. Send through Resend: 200 only when Resend accepted the email. Missing configuration → 503,
 *     send failure → 502. The form never shows success unless an email was actually sent.
 * Nothing about the enquirer is logged.
 */
export const dynamic = 'force-dynamic';

const GENERIC = 'Sorry, we could not send your enquiry right now.';

export async function POST(req: NextRequest) {
  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) {
    return jsonError(415, 'Send JSON (Content-Type: application/json).', 'UNSUPPORTED_MEDIA_TYPE');
  }
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > LIMITS.bodyBytes) return jsonError(413, 'Your enquiry is too long.', 'PAYLOAD_TOO_LARGE');
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > LIMITS.bodyBytes) return jsonError(413, 'Your enquiry is too long.', 'PAYLOAD_TOO_LARGE');

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return jsonError(400, 'The request body is not valid JSON.', 'BAD_JSON');
  }

  if (isLikelyBot(body)) return jsonOk({ ok: true });

  const parsed = enquirySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const enquiry = parsed.data;

  let limit;
  try {
    limit = await consumeLimits([
      { rule: RATE.enquiryIp, subject: clientIp(req.headers) },
      { rule: RATE.enquiryEmail, subject: normaliseEmail(enquiry.email) },
    ]);
  } catch {
    return jsonError(503, GENERIC, 'UNAVAILABLE');
  }
  if (!limit.ok) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    const res = jsonError(
      429,
      `You have sent several enquiries in a short time. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}, or contact us on WhatsApp or by phone.`,
      'RATE_LIMITED',
      { retryAfterSeconds: limit.retryAfterSeconds },
    );
    res.headers.set('Retry-After', String(limit.retryAfterSeconds));
    return res;
  }

  let courseTitle: string | null = null;
  if (enquiry.course) {
    let options: { slug: string; title: string }[];
    try {
      options = await getCourseOptions();
    } catch {
      return jsonError(503, GENERIC, 'UNAVAILABLE');
    }
    const match = options.find((o) => o.slug === enquiry.course);
    if (!match) {
      return jsonError(400, 'Please choose a course from the list.', 'VALIDATION', { fieldErrors: { course: 'Please choose a course from the list.' } });
    }
    courseTitle = match.title;
  }

  const sent = await sendEnquiryEmail(buildEnquiryEmail(enquiry, courseTitle), enquiry.email);
  if (!sent.ok) {
    return sent.reason === 'not_configured'
      ? jsonError(503, GENERIC, 'EMAIL_NOT_CONFIGURED')
      : jsonError(502, GENERIC, 'SEND_FAILED');
  }
  return jsonOk({ ok: true });
}
