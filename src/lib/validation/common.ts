import { z } from 'zod';

/** Same rule as the `public.slug` domain in supabase/migrations (B-12). */
import { SLUG_PATTERN } from './patterns';

export { SLUG_PATTERN };
export const SLUG_MAX = 120;

/** Recommended SEO lengths shown by the editor counters (S-01). Saving outside them is allowed. */
export const SEO_LIMITS = {
  title: { min: 50, max: 60, hardMax: 200 },
  description: { min: 120, max: 160, hardMax: 400 },
} as const;

/** Lowercase a–z, 0–9 and single hyphens; diacritics are folded first. */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
}

export const slugSchema = z
  .string()
  .trim()
  .min(1, 'Slug is required')
  .max(SLUG_MAX, `Slug must be at most ${SLUG_MAX} characters`)
  .regex(SLUG_PATTERN, 'Use lowercase letters, numbers and single hyphens only');

export const uuidSchema = z.uuid();

/** Empty strings from forms become null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const requiredText = (label: string, max: number) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`);

/** Site-relative path (existing /public assets) or an absolute https URL (Supabase Storage). */
export const imageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => v.startsWith('/') || /^https:\/\/[^\s]+$/.test(v), 'Must be a /path or an https:// URL');

/** Blank form fields ("" or spaces) mean "not set". */
const blankToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

export const optionalImageUrl = z.preprocess(blankToNull, imageUrlSchema.nullish()).transform((v) => v || null);

export const httpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => /^https?:\/\/[^\s]+$/.test(v), 'Must be an http(s):// URL');

export const publishStatusSchema = z.enum(['draft', 'published']);

/** ISO 8601 timestamp with offset (what <input type="datetime-local"> + TZ handling produces). */
export const timestampSchema = z.iso.datetime({ offset: true });

export const seoFieldsSchema = z.object({
  seo_title: optionalText(SEO_LIMITS.title.hardMax),
  seo_description: optionalText(SEO_LIMITS.description.hardMax),
  canonical_url: z.preprocess(blankToNull, httpUrlSchema.nullish()).transform((v) => v || null),
  og_image_url: optionalImageUrl,
  og_image_alt: optionalText(300),
  robots_index: z.boolean().default(true),
  robots_follow: z.boolean().default(true),
});

/** Image URL and alt travel together: alt is required whenever an image is set (B-10, S-02). */
export function requireAltWhenImage<T extends Record<string, unknown>>(
  urlKey: keyof T & string,
  altKey: keyof T & string,
) {
  return (value: T, ctx: z.RefinementCtx) => {
    const url = value[urlKey];
    const alt = value[altKey];
    if (url && !(typeof alt === 'string' && alt.trim().length > 0)) {
      ctx.addIssue({ code: 'custom', path: [altKey], message: 'Alt text is required when an image is set' });
    }
  };
}
