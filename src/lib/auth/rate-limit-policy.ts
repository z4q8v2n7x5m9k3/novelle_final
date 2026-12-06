/**
 * Rate-limit policy (A-08). Pure: no I/O, unit tested. The counter itself is the
 * public.hit_rate_limit() function (migration 0500), called from rate-limit.ts.
 */
export type LimitRule = { name: string; windowSeconds: number; maxHits: number };

export const LIMITS = {
  loginIp: { name: 'login:ip', windowSeconds: 15 * 60, maxHits: 5 },
  loginEmail: { name: 'login:email', windowSeconds: 15 * 60, maxHits: 5 },
  forgotIp: { name: 'forgot:ip', windowSeconds: 60 * 60, maxHits: 3 },
  forgotEmail: { name: 'forgot:email', windowSeconds: 60 * 60, maxHits: 3 },
  /** M-01: 60 uploads per 10 minutes per signed-in user. */
  mediaUpload: { name: 'media:user', windowSeconds: 10 * 60, maxHits: 60 },
  /** D-02: 5 enquiries per 10 minutes per IP, 3 per hour per email address. */
  enquiryIp: { name: 'enquiry:ip', windowSeconds: 10 * 60, maxHits: 5 },
  enquiryEmail: { name: 'enquiry:email', windowSeconds: 60 * 60, maxHits: 3 },
} as const satisfies Record<string, LimitRule>;

/** Lower-cased, trimmed email so `A@x.com ` and `a@x.com` share a bucket. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Client IP from proxy headers. On Vercel `x-forwarded-for` is set by the platform (the
 * client value is replaced), so its first entry is the real client. Elsewhere it falls back
 * to `x-real-ip`, then a shared "unknown" bucket.
 */
export function clientIp(headers: Pick<Headers, 'get'>): string {
  const forwarded = headers.get('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  if (first) return first.slice(0, 64);
  const real = headers.get('x-real-ip')?.trim();
  return real ? real.slice(0, 64) : 'unknown';
}

/** "Try again in 12 minutes" style copy. Always at least one minute. */
export function retryMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}
