import { z } from 'zod';
import { SEO_LIMITS, httpUrlSchema } from './common';

const nonEmpty = (max: number) => z.string().trim().min(1).max(max);

/**
 * Known site_settings keys and the shape of each value. Editors may change seo.* only
 * (enforced by RLS); admins may change everything.
 */
export const settingsSchemas = {
  'brand.name': nonEmpty(80),
  'contact.phone': nonEmpty(40),
  'contact.whatsapp': z.string().trim().regex(/^\d{8,15}$/, 'Digits only, with country code (e.g. 971507629543)'),
  'contact.email': z.email(),
  'contact.address': nonEmpty(300),
  'social.links': z.object({
    instagram: httpUrlSchema.nullish(),
    facebook: httpUrlSchema.nullish(),
    linkedin: httpUrlSchema.nullish(),
    youtube: httpUrlSchema.nullish(),
    tiktok: httpUrlSchema.nullish(),
  }),
  'business.info': z.object({
    legalName: nonEmpty(200),
    tradeLicence: z.string().trim().max(60).nullish(),
    streetAddress: z.string().trim().max(200).nullish(),
    addressLocality: z.string().trim().max(100).nullish(),
    addressRegion: z.string().trim().max(100).nullish(),
    addressCountry: z.string().trim().length(2).default('AE'),
    openingHours: z.array(z.string().trim().max(60)).max(14).default([]),
    /** S-09: LocalBusiness markup is emitted only after the client confirms the address. */
    addressConfirmed: z.boolean().default(false),
  }),
  'seo.default_title': nonEmpty(SEO_LIMITS.title.hardMax),
  'seo.default_description': nonEmpty(SEO_LIMITS.description.hardMax),
} as const;

export type SettingsKey = keyof typeof settingsSchemas;
export type SettingsValues = { [K in SettingsKey]: z.infer<(typeof settingsSchemas)[K]> };

export const SETTINGS_KEYS = Object.keys(settingsSchemas) as SettingsKey[];

export function isSettingsKey(key: string): key is SettingsKey {
  return Object.prototype.hasOwnProperty.call(settingsSchemas, key);
}

/** Validate one setting update; unknown keys are rejected. */
export function parseSetting<K extends SettingsKey>(key: K, value: unknown): SettingsValues[K] {
  return settingsSchemas[key].parse(value) as SettingsValues[K];
}
