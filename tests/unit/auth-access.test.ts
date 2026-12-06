import { describe, expect, it, vi, beforeEach } from 'vitest';
import { decideAccess, mfaRequired, type AuthSnapshot } from '@/lib/auth/access';
import { ADMIN_ONLY, STAFF } from '@/lib/auth/roles';

const base: AuthSnapshot = { userId: 'u1', role: 'admin', banned: false, currentLevel: 'aal1', nextLevel: 'aal1' };

describe('decideAccess (A-07)', () => {
  it('401 without a session', () => {
    expect(decideAccess({ ...base, userId: null, role: null }, STAFF)).toEqual({ ok: false, status: 401, reason: 'NO_SESSION' });
  });
  it('401 for a deactivated (banned) user', () => {
    expect(decideAccess({ ...base, banned: true }, STAFF)).toMatchObject({ status: 401, reason: 'NO_SESSION' });
  });
  it('403 MFA_REQUIRED when a verified factor exists but the session is aal1', () => {
    expect(decideAccess({ ...base, nextLevel: 'aal2' }, STAFF)).toMatchObject({ status: 403, reason: 'MFA_REQUIRED' });
  });
  it('allows an aal2 session with a factor', () => {
    expect(decideAccess({ ...base, currentLevel: 'aal2', nextLevel: 'aal2' }, STAFF)).toEqual({ ok: true });
  });
  it('403 FORBIDDEN for content_editor on admin-only', () => {
    expect(decideAccess({ ...base, role: 'content_editor' }, ADMIN_ONLY)).toMatchObject({ status: 403, reason: 'FORBIDDEN' });
  });
  it('403 FORBIDDEN when the profile is missing', () => {
    expect(decideAccess({ ...base, role: null }, STAFF)).toMatchObject({ status: 403, reason: 'FORBIDDEN' });
  });
  it('content_editor allowed on staff routes', () => {
    expect(decideAccess({ ...base, role: 'content_editor' }, STAFF)).toEqual({ ok: true });
  });
  it('mfaRequired only when stepping up is possible and not done', () => {
    expect(mfaRequired({ currentLevel: 'aal1', nextLevel: 'aal1' })).toBe(false);
    expect(mfaRequired({ currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(true);
    expect(mfaRequired({ currentLevel: 'aal2', nextLevel: 'aal2' })).toBe(false);
  });
});

// requireRole wiring: fake the cookie-bound Supabase client.
const fake = {
  user: null as null | { id: string; banned_until?: string },
  aal: { currentLevel: 'aal1', nextLevel: 'aal1' },
  role: 'admin' as string | null,
};
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: fake.user }, error: fake.user ? null : { message: 'no session' } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: fake.aal }) },
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: fake.role && fake.user ? { id: fake.user.id, email: 'x@example.com', full_name: 'X', role: fake.role } : null,
          }),
        }),
      }),
    }),
  }),
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

describe('requireRole (A-07)', () => {
  beforeEach(() => {
    fake.user = { id: 'u1' };
    fake.aal = { currentLevel: 'aal1', nextLevel: 'aal1' };
    fake.role = 'admin';
  });

  it('returns a 401 JSON response without a session', async () => {
    fake.user = null;
    const { requireRole } = await import('@/lib/auth/session');
    const res = await requireRole(STAFF);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.response.status).toBe(401);
    expect(await res.response.json()).toMatchObject({ code: 'NO_SESSION' });
  });

  it('returns 403 for an editor on an admin-only route', async () => {
    fake.role = 'content_editor';
    const { requireRole } = await import('@/lib/auth/session');
    const res = await requireRole(ADMIN_ONLY);
    expect(res.ok ? 200 : res.status).toBe(403);
  });

  it('returns 403 MFA_REQUIRED for an aal1 session with a factor', async () => {
    fake.aal = { currentLevel: 'aal1', nextLevel: 'aal2' };
    const { requireRole } = await import('@/lib/auth/session');
    const res = await requireRole(STAFF);
    expect(res.ok ? null : res.reason).toBe('MFA_REQUIRED');
  });

  it('returns 401 for a banned user', async () => {
    fake.user = { id: 'u1', banned_until: new Date(Date.now() + 3600_000).toISOString() };
    const { requireRole } = await import('@/lib/auth/session');
    const res = await requireRole(STAFF);
    expect(res.ok ? 200 : res.status).toBe(401);
  });

  it('authorises an admin and returns the profile', async () => {
    const { requireRole } = await import('@/lib/auth/session');
    const res = await requireRole(ADMIN_ONLY);
    expect(res.ok && res.profile.role).toBe('admin');
  });
});
