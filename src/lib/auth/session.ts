import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { isAuthRetryableFetchError, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { DENIAL_MESSAGES, decideAccess, mfaRequired, type AccessDenial, type AuthSnapshot } from './access';
import { loginUrlFor, safeNextPath } from './redirect';
import { STAFF, isRole, type Role } from './roles';

/**
 * Server-side session helpers (A-04, A-05, A-06, A-07). Identity is always verified with
 * supabase.auth.getUser(), which asks the Auth server, never trusted from the cookie alone.
 * The role comes from public.profiles (same source as RLS).
 */

export type Session = {
  supabase: SupabaseClient<Database>;
  user: User;
  currentLevel: 'aal1' | 'aal2' | null;
  nextLevel: 'aal1' | 'aal2' | null;
};

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
};

/** The auth server or database did not answer: neither signed in nor signed out (DECISIONS #97). */
export class AuthUnavailableError extends Error {}

/** Verified session for this request, or null. Memoised per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (isAuthRetryableFetchError(error)) throw new AuthUnavailableError('auth unavailable');
  if (error || !data.user) return null;
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return {
    supabase,
    user: data.user,
    currentLevel: (aal?.currentLevel as Session['currentLevel']) ?? null,
    nextLevel: (aal?.nextLevel as Session['nextLevel']) ?? null,
  };
});

/** The signed-in user's profile row (RLS lets every user read their own), or null. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const session = await getSession();
  if (!session) return null;
  const { data, error } = await session.supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', session.user.id)
    .maybeSingle();
  if (error) throw new AuthUnavailableError('profile unavailable');
  if (!data || !isRole(data.role)) return null;
  return { ...data, role: data.role };
});

function isBanned(user: User): boolean {
  const until = (user as User & { banned_until?: string | null }).banned_until;
  return Boolean(until && Date.parse(until) > Date.now());
}

async function snapshot(): Promise<{ snap: AuthSnapshot; session: Session | null; profile: Profile | null }> {
  const session = await getSession();
  const profile = session ? await getCurrentProfile() : null;
  return {
    session,
    profile,
    snap: {
      userId: session?.user.id ?? null,
      role: profile?.role ?? null,
      banned: session ? isBanned(session.user) : false,
      currentLevel: session?.currentLevel ?? null,
      nextLevel: session?.nextLevel ?? null,
    },
  };
}

export type Authorized = { ok: true; session: Session; profile: Profile };
export type Denied = { ok: false; status: 401 | 403 | 503; reason: AccessDenial | 'UNAVAILABLE'; response: NextResponse };

/**
 * For Route Handlers and Server Functions. Call it FIRST:
 *   const auth = await requireRole(['admin']);
 *   if (!auth.ok) return auth.response;
 * 401 without a session; 403 for a wrong role or when a verified MFA factor exists but the
 * session is still aal1; 503 when the auth server or database does not answer.
 */
export async function requireRole(roles: readonly Role[] = STAFF): Promise<Authorized | Denied> {
  let state: Awaited<ReturnType<typeof snapshot>>;
  try {
    state = await snapshot();
  } catch (err) {
    if (!(err instanceof AuthUnavailableError)) throw err;
    return {
      ok: false,
      status: 503,
      reason: 'UNAVAILABLE',
      response: NextResponse.json(
        { error: 'The server is taking too long to respond. Your changes are kept, try again.', code: 'UNAVAILABLE' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      ),
    };
  }
  const { snap, session, profile } = state;
  const decision = decideAccess(snap, roles);
  if (decision.ok) return { ok: true, session: session!, profile: profile! };
  return {
    ok: false,
    status: decision.status,
    reason: decision.reason,
    response: NextResponse.json(
      { error: DENIAL_MESSAGES[decision.reason], code: decision.reason },
      { status: decision.status, headers: { 'Cache-Control': 'no-store' } },
    ),
  };
}

/** Path of the current admin request, forwarded by src/proxy.ts. */
async function currentAdminPath(): Promise<string> {
  const h = await headers();
  return safeNextPath(h.get('x-admin-path'));
}

/**
 * For admin pages (Server Components). Redirects instead of returning:
 * no session -> /admin/login?next=<path>; MFA pending -> /admin/mfa?next=<path>;
 * wrong role -> 403 (forbidden()).
 */
export async function requireAdminPage(roles: readonly Role[] = STAFF): Promise<Authorized> {
  const { snap, session, profile } = await snapshot();
  const decision = decideAccess(snap, roles);
  if (decision.ok) return { ok: true, session: session!, profile: profile! };

  const path = await currentAdminPath();
  if (decision.reason === 'NO_SESSION') redirect(loginUrlFor(path));
  if (decision.reason === 'MFA_REQUIRED') redirect(`/admin/mfa?next=${encodeURIComponent(path)}`);
  forbidden();
}

/**
 * For /admin/mfa and /admin/reset-password: a verified session is enough (aal1 allowed),
 * because these pages are how a user completes MFA or sets a password.
 */
export async function requireSignedIn(): Promise<Session> {
  const session = await getSession();
  if (!session || isBanned(session.user)) redirect(loginUrlFor(await currentAdminPath()));
  return session;
}

export { mfaRequired };
