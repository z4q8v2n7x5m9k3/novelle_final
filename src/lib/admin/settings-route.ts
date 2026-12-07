import 'server-only';
import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import type { Role } from '@/lib/auth/roles';
import { jsonError, jsonOk, readJson, serverError } from '@/lib/api/json';
import { parseSettingsSave, settingsSaveSchema, type SettingsKey } from '@/lib/validation/settings';
import { SettingsError, loadSettings, saveSettings } from './settings';
import { revalidateSettings } from './revalidate';

/**
 * Shared GET/PATCH for /api/admin/settings (admin only, site keys) and /api/admin/seo (staff,
 * seo.* keys). requireRole first; zod per key (400 with field errors); a key outside the route's
 * set is 403; a stale edit is 409; every save revalidates the layout, sitemap and robots.
 */
export function settingsRoute(roles: readonly Role[], keys: readonly SettingsKey[]) {
  function fail(err: unknown) {
    if (err instanceof SettingsError) return jsonError(err.status, err.message, err.code, err.key ? { key: err.key } : undefined);
    return serverError(err);
  }

  async function GET() {
    const auth = await requireRole(roles);
    if (!auth.ok) return auth.response;
    try {
      return jsonOk({ items: await loadSettings(auth.session.supabase, keys) });
    } catch (err) {
      return fail(err);
    }
  }

  async function PATCH(req: NextRequest) {
    const auth = await requireRole(roles);
    if (!auth.ok) return auth.response;
    const body = await readJson(req, settingsSaveSchema);
    if (!body.ok) return body.response;
    const parsed = parseSettingsSave(body.data.items, keys);
    if (!parsed.ok) {
      if (parsed.forbidden) return jsonError(403, 'You do not have permission to change that setting.', 'FORBIDDEN', { key: parsed.forbidden });
      const first = Object.values(parsed.fieldErrors)[0] ?? 'Invalid settings.';
      return jsonError(400, first, 'VALIDATION', { fieldErrors: parsed.fieldErrors });
    }
    try {
      const saved = await saveSettings(auth.session.supabase, parsed.items);
      revalidateSettings();
      return jsonOk({ items: Object.fromEntries(saved.map((s) => [s.key, s])) });
    } catch (err) {
      return fail(err);
    }
  }

  return { GET, PATCH };
}
