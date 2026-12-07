import { z } from 'zod';
import { SEO_LIMITS, httpUrlSchema, imageUrlSchema } from './common';

/**
 * site_settings keys and the shape of each value (P5; DECISIONS #82). RLS: content editors may
 * update seo.* only; admins everything. Every key below exists in the database (seeded), so a
 * save is always an UPDATE with a stale-edit check (save_settings, migration 1000).
 */

const nonEmpty = (max: number) => z.string().trim().min(1, 'Required').max(max, `At most ${max} characters`);
const blankOk = (max: number) => z.string().trim().max(max, `At most ${max} characters`).default('');
const nullableUrl = z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), httpUrlSchema.nullable()).default(null);

/** Google Maps → Share → Embed a map. The only map address the CSP and the contact page accept. */
const mapEmbedUrl = z
  .preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z
      .string()
      .trim()
      .max(2000)
      .regex(/^https:\/\/www\.google\.com\/maps\/embed\?[^\s"'<>]+$/, 'Paste the address from Google Maps → Share → Embed a map (https://www.google.com/maps/embed?…)')
      .nullable(),
  )
  .default(null);

export const WEEK_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM');

export const dayHoursSchema = z
  .object({
    day: z.enum(WEEK_DAYS),
    closed: z.boolean(),
    opens: timeSchema.nullable().default(null),
    closes: timeSchema.nullable().default(null),
  })
  .superRefine((d, ctx) => {
    if (d.closed) return;
    if (!d.opens) ctx.addIssue({ code: 'custom', path: ['opens'], message: 'Opening time is required' });
    if (!d.closes) ctx.addIssue({ code: 'custom', path: ['closes'], message: 'Closing time is required' });
    if (d.opens && d.closes && d.opens >= d.closes) ctx.addIssue({ code: 'custom', path: ['closes'], message: 'Must be after the opening time' });
  })
  .transform((d) => (d.closed ? { ...d, opens: null, closes: null } : d));

export const hoursSchema = z
  .array(dayHoursSchema)
  .length(7, 'All seven days are required')
  .refine((days) => days.every((d, i) => d.day === WEEK_DAYS[i]), 'Days must be Monday to Sunday in order');

export type DayHours = z.infer<typeof dayHoursSchema>;

export const ogImageSchema = z.object({
  url: imageUrlSchema,
  alt: nonEmpty(200),
});
export type OgImage = z.infer<typeof ogImageSchema>;

/** One static page's SEO (S-01, S-02, S-03). Blank fields fall back to the code defaults. */
export const pageSeoSchema = z.object({
  title: blankOk(SEO_LIMITS.title.hardMax),
  description: blankOk(SEO_LIMITS.description.hardMax),
  ogImage: ogImageSchema.nullable().default(null),
  index: z.boolean().default(true),
});
export type PageSeo = z.infer<typeof pageSeoSchema>;

/** The static public pages editable on /admin/seo, keyed by their settings suffix. */
export const SEO_PAGES = {
  home: { path: '/', label: 'Home' },
  about: { path: '/about', label: 'About' },
  courses: { path: '/courses', label: 'Courses' },
  blog: { path: '/blog', label: 'Blog' },
  gallery: { path: '/gallery', label: 'Gallery' },
  contact: { path: '/contact', label: 'Contact' },
} as const;
export type SeoPageKey = keyof typeof SEO_PAGES;
export const SEO_PAGE_KEYS = Object.keys(SEO_PAGES) as SeoPageKey[];

export const socialLinksSchema = z.object({
  instagram: nullableUrl,
  facebook: nullableUrl,
  linkedin: nullableUrl,
  youtube: nullableUrl,
  tiktok: nullableUrl,
});

const coordinate = (min: number, max: number) =>
  z.preprocess((v) => (v === '' || v === undefined ? null : typeof v === 'string' ? Number(v) : v), z.number().min(min).max(max).nullable()).default(null);

export const businessInfoSchema = z.object({
  legalName: nonEmpty(200),
  tradeLicence: z.string().trim().max(60).nullish().transform((v) => v || null),
  streetAddress: z.string().trim().max(200).nullish().transform((v) => v || null),
  addressLocality: z.string().trim().max(100).nullish().transform((v) => v || null),
  addressRegion: z.string().trim().max(100).nullish().transform((v) => v || null),
  postalCode: z.string().trim().max(20).nullish().transform((v) => v || null),
  addressCountry: z.string().trim().length(2).default('AE'),
  /** Logo for Organization JSON-LD; a /path or https URL. */
  logoUrl: imageUrlSchema.default('/icon.png'),
  latitude: coordinate(-90, 90),
  longitude: coordinate(-180, 180),
  /** S-09: address, hours and LocalBusiness markup are emitted only once the client confirms them. */
  addressConfirmed: z.boolean().default(false),
});

export const homepageContentSchema = z.object({
  hero: z.object({
    tagline: nonEmpty(80),
    titleLine1: nonEmpty(80),
    titleLine2: blankOk(80),
    description: nonEmpty(400),
    backgroundImage: imageUrlSchema,
  }),
  bigStatement: z.object({
    image: imageUrlSchema,
  }),
});
export type HomepageContent = z.infer<typeof homepageContentSchema>;

/** Whole phone display text: digits, spaces, +, -, (), dots. */
const phoneDisplay = nonEmpty(40).regex(/^[+\d][\d\s().-]{6,}$/, 'Use digits, spaces and an optional leading +');

export const settingsSchemas = {
  'brand.name': nonEmpty(80),
  'contact.phone': phoneDisplay,
  'contact.whatsapp': z.string().trim().regex(/^\d{8,15}$/, 'Digits only, with country code (e.g. 971507629543)'),
  'contact.email': z.email('Enter a valid email address'),
  'contact.address': nonEmpty(300),
  'contact.map_url': nullableUrl,
  'contact.map_embed_url': mapEmbedUrl,
  'contact.hours': hoursSchema,
  'social.links': socialLinksSchema,
  'business.info': businessInfoSchema,
  'homepage.content': homepageContentSchema,
  'seo.default_title': nonEmpty(SEO_LIMITS.title.hardMax),
  'seo.default_description': nonEmpty(SEO_LIMITS.description.hardMax),
  'seo.title_template': nonEmpty(120).refine((v) => (v.match(/%s/g) ?? []).length === 1, 'Must contain %s exactly once'),
  'seo.default_og_image': ogImageSchema,
  'seo.page.home': pageSeoSchema,
  'seo.page.about': pageSeoSchema,
  'seo.page.courses': pageSeoSchema,
  'seo.page.blog': pageSeoSchema,
  'seo.page.gallery': pageSeoSchema,
  'seo.page.contact': pageSeoSchema,
} as const;

export type SettingsKey = keyof typeof settingsSchemas;
export type SettingsValues = { [K in SettingsKey]: z.output<(typeof settingsSchemas)[K]> };

export const SETTINGS_KEYS = Object.keys(settingsSchemas) as SettingsKey[];

/** Keys a content editor may change (matches the `seo.%` RLS rule). */
export const SEO_KEYS = SETTINGS_KEYS.filter((k) => k.startsWith('seo.'));
/** Keys on /admin/settings (admin only). */
export const SITE_KEYS = SETTINGS_KEYS.filter((k) => !k.startsWith('seo.'));

export function isSettingsKey(key: string): key is SettingsKey {
  return Object.prototype.hasOwnProperty.call(settingsSchemas, key);
}

export function seoPageSettingsKey(page: SeoPageKey): SettingsKey {
  return `seo.page.${page}` as SettingsKey;
}

/** Validate one setting update; unknown keys are rejected. */
export function parseSetting<K extends SettingsKey>(key: K, value: unknown): SettingsValues[K] {
  return settingsSchemas[key].parse(value) as SettingsValues[K];
}

/** One save: the value plus the updated_at the editor loaded (stale-edit check). */
export const settingsSaveSchema = z.object({
  items: z
    .array(z.object({ key: z.string(), value: z.unknown(), expectedUpdatedAt: z.string().min(1) }))
    .min(1)
    .max(SETTINGS_KEYS.length),
});

export type SettingsFieldErrors = Record<string, string>;

/**
 * Validates every item; returns parsed values or field errors keyed `<settingsKey>.<path>`
 * (e.g. `contact.hours.2.closes`) so the form can show each error on its field.
 */
export function parseSettingsSave(
  items: { key: string; value: unknown; expectedUpdatedAt: string }[],
  allowed: readonly SettingsKey[],
): { ok: true; items: { key: SettingsKey; value: unknown; expectedUpdatedAt: string }[] } | { ok: false; fieldErrors: SettingsFieldErrors; forbidden?: string } {
  const fieldErrors: SettingsFieldErrors = {};
  const out: { key: SettingsKey; value: unknown; expectedUpdatedAt: string }[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!isSettingsKey(item.key)) return { ok: false, fieldErrors: { [item.key]: 'Unknown setting' } };
    if (!allowed.includes(item.key)) return { ok: false, fieldErrors: {}, forbidden: item.key };
    if (seen.has(item.key)) return { ok: false, fieldErrors: { [item.key]: 'Sent twice' } };
    seen.add(item.key);
    const parsed = settingsSchemas[item.key].safeParse(item.value);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const path = [item.key, ...issue.path.map(String)].join('.');
        if (!fieldErrors[path]) fieldErrors[path] = issue.message;
      }
      continue;
    }
    out.push({ key: item.key, value: parsed.data, expectedUpdatedAt: item.expectedUpdatedAt });
  }
  return Object.keys(fieldErrors).length ? { ok: false, fieldErrors } : { ok: true, items: out };
}
