import type { Role } from './roles';

/**
 * Pure authorisation decision shared by requireRole() (API routes and Server Functions) and
 * requireAdminPage() (pages). Kept free of Next/Supabase imports so it can be unit tested.
 */
export type AuthSnapshot = {
  userId: string | null;
  /** From public.profiles.role. null when the user has no profile (removed). */
  role: Role | null;
  /** True when the auth user is banned (deactivated by an admin). */
  banned: boolean;
  /** Assurance level of the current session. */
  currentLevel: 'aal1' | 'aal2' | null;
  /** 'aal2' when the user has a verified MFA factor, so the session must be stepped up. */
  nextLevel: 'aal1' | 'aal2' | null;
};

export type AccessDenial = 'NO_SESSION' | 'MFA_REQUIRED' | 'FORBIDDEN';

export type AccessDecision = { ok: true } | { ok: false; status: 401 | 403; reason: AccessDenial };

export function mfaRequired(s: Pick<AuthSnapshot, 'currentLevel' | 'nextLevel'>): boolean {
  return s.nextLevel === 'aal2' && s.currentLevel !== 'aal2';
}

export function decideAccess(s: AuthSnapshot, roles: readonly Role[]): AccessDecision {
  if (!s.userId || s.banned) return { ok: false, status: 401, reason: 'NO_SESSION' };
  if (mfaRequired(s)) return { ok: false, status: 403, reason: 'MFA_REQUIRED' };
  if (!s.role || !roles.includes(s.role)) return { ok: false, status: 403, reason: 'FORBIDDEN' };
  return { ok: true };
}

export const DENIAL_MESSAGES: Record<AccessDenial, string> = {
  NO_SESSION: 'Sign in required.',
  MFA_REQUIRED: 'Two-step verification required.',
  FORBIDDEN: 'You do not have permission to do this.',
};
