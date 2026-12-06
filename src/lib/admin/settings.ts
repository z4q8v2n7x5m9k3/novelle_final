import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { DEFAULT_SETTINGS } from '@/lib/settings/defaults';
import { settingsSchemas, type SettingsKey, type SettingsValues } from '@/lib/validation/settings';

/**
 * Site settings and SEO settings for the admin (P5; S-01..S-03, D-03). Reads and writes go
 * through the signed-in user's client, so RLS applies on top of requireRole: content editors can
 * change `seo.*` keys only. Saves call save_settings (migration 1000), which updates every item
 * in one transaction and refuses the whole save when any row changed since the editor loaded it
 * (stale edit → 409).
 */

type Db = SupabaseClient<Database>;

export type SettingEntry<K extends SettingsKey = SettingsKey> = { key: K; value: SettingsValues[K]; updatedAt: string };
export type SettingsSnapshot = { [K in SettingsKey]?: SettingEntry<K> };

export class SettingsError extends Error {
  constructor(
    public code: 'FORBIDDEN' | 'STALE' | 'NOT_FOUND' | 'FAILED',
    message: string,
    public status: number,
    public key?: string,
  ) {
    super(message);
  }
}

/** Loads the given keys with their updated_at. A stored value that no longer validates is replaced by the default. */
export async function loadSettings(supabase: Db, keys: readonly SettingsKey[]): Promise<SettingsSnapshot> {
  const { data, error } = await supabase.from('site_settings').select('key, value, updated_at').in('key', [...keys]);
  if (error) throw new SettingsError('FAILED', 'Could not load settings. Please try again.', 500);
  const out: Record<string, SettingEntry> = {};
  for (const row of data ?? []) {
    const key = row.key as SettingsKey;
    if (!keys.includes(key)) continue;
    const parsed = settingsSchemas[key].safeParse(row.value);
    out[key] = { key, value: (parsed.success ? parsed.data : DEFAULT_SETTINGS[key]) as SettingsValues[SettingsKey], updatedAt: row.updated_at };
  }
  const missing = keys.filter((k) => !out[k]);
  if (missing.length) throw new SettingsError('NOT_FOUND', `Missing settings rows (${missing.join(', ')}). Run the seed (npm run db:seed).`, 500);
  return out as SettingsSnapshot;
}

const ERROR_KEY = /^(FORBIDDEN|STALE|MISSING):(.+)$/;

/** Saves validated items in one transaction; maps the function's errors to HTTP statuses. */
export async function saveSettings(
  supabase: Db,
  items: { key: SettingsKey; value: unknown; expectedUpdatedAt: string }[],
): Promise<SettingEntry[]> {
  const payload = items.map((i) => ({ key: i.key, value: i.value, expected_updated_at: i.expectedUpdatedAt }));
  const { data, error } = await supabase.rpc('save_settings', { items: payload as unknown as Database['public']['Functions']['save_settings']['Args']['items'] });
  if (error) {
    const match = ERROR_KEY.exec(error.message ?? '');
    if (match?.[1] === 'STALE' || error.code === 'P0001') {
      throw new SettingsError('STALE', 'These settings were changed by someone else since you opened this page.', 409, match?.[2]);
    }
    if (match?.[1] === 'FORBIDDEN' || error.code === '42501') {
      throw new SettingsError('FORBIDDEN', 'You do not have permission to change these settings.', 403, match?.[2]);
    }
    if (match?.[1] === 'MISSING' || error.code === 'P0002') {
      throw new SettingsError('NOT_FOUND', 'A setting is missing from the database. Run the seed (npm run db:seed).', 409, match?.[2]);
    }
    throw new SettingsError('FAILED', 'Could not save settings. Please try again.', 500);
  }
  return ((data ?? []) as { key: SettingsKey; value: unknown; updated_at: string }[]).map((r) => ({
    key: r.key,
    value: r.value as SettingsValues[SettingsKey],
    updatedAt: r.updated_at,
  }));
}
