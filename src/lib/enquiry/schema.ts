import { z } from 'zod';
import { SLUG_PATTERN } from '@/lib/validation/common';

/**
 * Enquiry validation (D-02). Pure: shared by the API route and the forms, unit tested.
 *
 * Bot traps (a bot that trips one gets a normal-looking success and nothing is sent):
 *  - honeypot: `website` is a visually hidden field people never fill in;
 *  - fill time: `startedAt` is when the form was first shown; a real person needs at least
 *    MIN_FILL_MS to complete it. A missing or absurd value counts as a bot too.
 */

export const LIMITS = {
  name: { min: 2, max: 100 },
  email: 254,
  phone: 40,
  message: 2000,
  /** Largest accepted request body, in bytes. */
  bodyBytes: 16 * 1024,
} as const;

export const MIN_FILL_MS = 3000;
/** A form left open longer than this still counts as human (people get distracted). */
export const MAX_FILL_MS = 24 * 60 * 60 * 1000;

export const ENQUIRY_SOURCES = ['contact', 'visit'] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number];

export const SOURCE_LABEL: Record<EnquirySource, string> = {
  contact: 'Contact page enquiry form',
  visit: 'Book your visit form',
};

/**
 * Normalises a UAE or international phone number, or returns null when it is not one.
 *  - International: "+44 20 7946 0958", "0044 20 7946 0958" → "+442079460958" (8–15 digits, E.164).
 *  - UAE with country code but no +: "971 50 762 9543" → "+971507629543".
 *  - UAE local: mobile "050 762 9543" (05X + 7 digits), landline "02 123 4567" (0X + 7 digits)
 *    → "+971…".
 * Spaces, dashes, dots and brackets are ignored; letters are never accepted.
 */
export function normalisePhone(input: string): string | null {
  const raw = input.trim();
  if (!raw || /[^\d\s+().-]/.test(raw)) return null;
  if (raw.indexOf('+') > 0 || (raw.match(/\+/g) ?? []).length > 1) return null;
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  if (digits.startsWith('00')) {
    const rest = digits.slice(2);
    return /^[1-9]\d{7,14}$/.test(rest) ? `+${rest}` : null;
  }
  if (/^971[1-9]\d{7,8}$/.test(digits)) return `+${digits}`;
  if (/^05\d{8}$/.test(digits)) return `+971${digits.slice(1)}`;
  if (/^0[1-9]\d{7}$/.test(digits)) return `+971${digits.slice(1)}`;
  return null;
}

const blankToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

export const enquirySchema = z
  .object({
    source: z.enum(ENQUIRY_SOURCES),
    name: z
      .string('Please enter your name.')
      .trim()
      .min(LIMITS.name.min, 'Please enter your full name.')
      .max(LIMITS.name.max, `Please keep your name under ${LIMITS.name.max} characters.`),
    email: z
      .string('Please enter your email address.')
      .trim()
      .max(LIMITS.email, 'That email address is too long.')
      .pipe(z.email('Please enter a valid email address.')),
    phone: z
      .string('Please enter your phone number.')
      .trim()
      .max(LIMITS.phone, 'That phone number is too long.')
      .transform((v, ctx) => {
        const phone = normalisePhone(v);
        if (!phone) {
          ctx.addIssue({ code: 'custom', message: 'Please enter a valid phone number, e.g. +971 50 123 4567.' });
          return z.NEVER;
        }
        return phone;
      }),
    course: z.preprocess(blankToUndefined, z.string().trim().max(120).regex(SLUG_PATTERN, 'Please choose a course from the list.').optional()),
    message: z.preprocess(
      blankToUndefined,
      z.string().trim().max(LIMITS.message, `Please keep your message under ${LIMITS.message} characters.`).optional(),
    ),
    preferredDate: z.preprocess(blankToUndefined, z.iso.date('Please choose a valid date.').optional()),
    consent: z.boolean().optional(),
    marketing: z.boolean().optional(),
    // Bot traps (checked before validation by the route; kept here so the shape is documented).
    website: z.string().max(500).optional(),
    startedAt: z.number().optional(),
  })
  // `when`: check consent even if other fields failed, so every error shows at once.
  .refine((v) => !(v.source === 'contact' && v.consent !== true), {
    path: ['consent'],
    message: 'Please agree to be contacted about your enquiry.',
    when: (payload) => typeof payload.value === 'object' && payload.value !== null,
  });

export type EnquiryInput = z.input<typeof enquirySchema>;
export type Enquiry = z.output<typeof enquirySchema>;

/** True when the submission looks automated: honeypot filled, or filled in faster than a person can. */
export function isLikelyBot(body: unknown, now: number = Date.now()): boolean {
  if (!body || typeof body !== 'object') return false;
  const { website, startedAt } = body as { website?: unknown; startedAt?: unknown };
  if (typeof website === 'string' && website.trim() !== '') return true;
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return true;
  const elapsed = now - startedAt;
  return elapsed < MIN_FILL_MS || elapsed > MAX_FILL_MS;
}

/** Subject line: "New enquiry: <course or General> — <name>". */
export function enquirySubject(courseTitle: string | null, name: string): string {
  const clean = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();
  return `New enquiry: ${clean(courseTitle ?? 'General')} — ${clean(name)}`;
}
