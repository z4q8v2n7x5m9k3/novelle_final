import type { SettingsValues } from '@/lib/validation/settings';

const key = (name: string) => name.toLowerCase().replace(/\b(the|academy)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * True when an author name is the academy itself ("Novelle Academy", "Al Novelle", the brand or
 * legal name), so Article JSON-LD names the Organization and keeps Person for real people (S-06).
 */
export function isAcademyName(name: string, settings: Pick<SettingsValues, 'brand.name' | 'business.info'>): boolean {
  return ['Novelle', 'Al Novelle', settings['brand.name'], settings['business.info'].legalName].map(key).includes(key(name));
}
