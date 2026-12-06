import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_SETTINGS } from '@/lib/settings/defaults';
import type { Role } from '@/lib/auth/roles';

/**
 * /api/admin/settings (admin only) and /api/admin/seo (staff) with requireRole and the Supabase
 * client faked: 401 without a session, 403 for an editor on site settings or a site key on the
 * SEO route, 400 with field errors, 409 on a stale edit, revalidation after a save.
 */
const state = vi.hoisted(() => ({
  role: null as Role | null,
  rpc: vi.fn(),
  revalidate: vi.fn(),
}));

vi.mock('@/lib/auth/session', () => ({
  requireRole: async (roles: readonly Role[]) => {
    if (!state.role) return { ok: false, status: 401, response: NextResponse.json({ error: 'Sign in' }, { status: 401 }) };
    if (!roles.includes(state.role)) return { ok: false, status: 403, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
    const supabase = {
      rpc: state.rpc,
      from: () => ({
        select: () => ({
          in: async (_col: string, keys: string[]) => ({
            data: keys.map((key) => ({ key, value: DEFAULT_SETTINGS[key as keyof typeof DEFAULT_SETTINGS], updated_at: '2026-12-01T00:00:00Z' })),
            error: null,
          }),
        }),
      }),
    };
    return { ok: true, session: { supabase }, profile: { role: state.role } };
  },
}));
vi.mock('@/lib/admin/revalidate', () => ({ revalidateSettings: state.revalidate }));

const settingsRoute = await import('@/app/api/admin/settings/route');
const seoRoute = await import('@/app/api/admin/seo/route');

const patch = (url: string, items: unknown[]) =>
  new NextRequest(`http://localhost${url}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items }) });
const item = (key: string, value: unknown) => ({ key, value, expectedUpdatedAt: '2026-12-01T00:00:00Z' });

beforeEach(() => {
  state.role = null;
  state.rpc.mockReset();
  state.revalidate.mockReset();
  state.rpc.mockImplementation(async (_fn: string, { items }: { items: { key: string; value: unknown }[] }) => ({
    data: items.map((i) => ({ key: i.key, value: i.value, updated_at: '2026-12-06T00:00:00Z' })),
    error: null,
  }));
});

describe('GET', () => {
  it('401 without a session on both routes', async () => {
    expect((await settingsRoute.GET()).status).toBe(401);
    expect((await seoRoute.GET()).status).toBe(401);
  });
  it('editor: 403 on settings, 200 on SEO (seo.* keys only)', async () => {
    state.role = 'content_editor';
    expect((await settingsRoute.GET()).status).toBe(403);
    const res = await seoRoute.GET();
    expect(res.status).toBe(200);
    const keys = Object.keys((await res.json()).items);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((k) => k.startsWith('seo.'))).toBe(true);
  });
  it('admin gets site keys with updatedAt', async () => {
    state.role = 'admin';
    const body = await (await settingsRoute.GET()).json();
    expect(body.items['contact.phone']).toEqual({ key: 'contact.phone', value: DEFAULT_SETTINGS['contact.phone'], updatedAt: '2026-12-01T00:00:00Z' });
  });
});

describe('PATCH', () => {
  it('401 / 403 by role', async () => {
    expect((await settingsRoute.PATCH(patch('/api/admin/settings', [item('contact.phone', '+971 50 000 0000')]))).status).toBe(401);
    state.role = 'content_editor';
    expect((await settingsRoute.PATCH(patch('/api/admin/settings', [item('contact.phone', '+971 50 000 0000')]))).status).toBe(403);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it('editor saving a site key through the SEO route → 403', async () => {
    state.role = 'content_editor';
    const res = await seoRoute.PATCH(patch('/api/admin/seo', [item('contact.phone', '+971 50 000 0000')]));
    expect(res.status).toBe(403);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it('editor saves page SEO → 200 and revalidates', async () => {
    state.role = 'content_editor';
    const value = { title: 'Our courses', description: '', ogImage: null, index: true };
    const res = await seoRoute.PATCH(patch('/api/admin/seo', [item('seo.page.courses', value)]));
    expect(res.status).toBe(200);
    expect((await res.json()).items['seo.page.courses']).toMatchObject({ value, updatedAt: '2026-12-06T00:00:00Z' });
    expect(state.rpc).toHaveBeenCalledWith('save_settings', { items: [{ key: 'seo.page.courses', value, expected_updated_at: '2026-12-01T00:00:00Z' }] });
    expect(state.revalidate).toHaveBeenCalledOnce();
  });
  it('400 with field errors keyed by setting path', async () => {
    state.role = 'admin';
    const res = await settingsRoute.PATCH(patch('/api/admin/settings', [item('contact.email', 'not-an-email')]));
    expect(res.status).toBe(400);
    expect((await res.json()).fieldErrors).toHaveProperty('contact.email');
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it('400 for a malformed body; 415 for non-JSON', async () => {
    state.role = 'admin';
    const bad = new NextRequest('http://localhost/api/admin/settings', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: [] }) });
    expect((await settingsRoute.PATCH(bad)).status).toBe(400);
    const text = new NextRequest('http://localhost/api/admin/settings', { method: 'PATCH', headers: { 'content-type': 'text/plain' }, body: 'x' });
    expect((await settingsRoute.PATCH(text)).status).toBe(415);
  });
  it('409 STALE when the row changed since it was loaded; nothing revalidated', async () => {
    state.role = 'admin';
    state.rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'STALE:contact.phone' } });
    const res = await settingsRoute.PATCH(patch('/api/admin/settings', [item('contact.phone', '+971 50 000 0000')]));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'STALE', key: 'contact.phone' });
    expect(state.revalidate).not.toHaveBeenCalled();
  });
  it('403 when the database refuses (RLS / function role check)', async () => {
    state.role = 'admin';
    state.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'FORBIDDEN:contact.phone' } });
    expect((await settingsRoute.PATCH(patch('/api/admin/settings', [item('contact.phone', '+971 50 000 0000')]))).status).toBe(403);
  });
});
