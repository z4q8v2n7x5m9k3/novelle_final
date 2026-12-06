import 'server-only';
import type { User } from '@supabase/supabase-js';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getPublicEnv } from '@/lib/env';
import { isRole, type Role } from '@/lib/auth/roles';

/**
 * Staff account management (A-01, A-07). Uses the service-role client, so EVERY caller must have
 * passed requireRole(['admin']) first. The database keeps its own last-admin guard
 * (protect_last_admin trigger); the checks here add "active admin" awareness and clear errors.
 */

export type StaffStatus = 'active' | 'invited' | 'deactivated';

export type StaffMember = {
  id: string;
  email: string;
  fullName: string | null;
  role: Role;
  mfaEnabled: boolean;
  lastSignInAt: string | null;
  status: StaffStatus;
};

export class UserAdminError extends Error {
  constructor(
    public code: 'LAST_ADMIN' | 'SELF' | 'EXISTS' | 'NOT_FOUND' | 'NOT_CONFIGURED' | 'FAILED',
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const BAN_FOREVER = '876000h'; // 100 years

function admin() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new UserAdminError(
      'NOT_CONFIGURED',
      'User management needs the Supabase service-role key on the server (FINAL_RUNBOOK §3).',
      503,
    );
  }
  return createSupabaseAdminClient();
}

function isBanned(user: User): boolean {
  const until = (user as User & { banned_until?: string | null }).banned_until;
  return Boolean(until && Date.parse(until) > Date.now());
}

function statusOf(user: User): StaffStatus {
  if (isBanned(user)) return 'deactivated';
  if (!user.last_sign_in_at && user.invited_at) return 'invited';
  return 'active';
}

async function allAuthUsers(): Promise<User[]> {
  const db = admin();
  const users: User[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new UserAdminError('FAILED', 'Could not load users.', 502);
    users.push(...data.users);
    if (data.users.length < 200) break;
  }
  return users;
}

export async function listStaff(): Promise<StaffMember[]> {
  const db = admin();
  const [users, profiles] = await Promise.all([
    allAuthUsers(),
    db.from('profiles').select('id, email, full_name, role'),
  ]);
  if (profiles.error) throw new UserAdminError('FAILED', 'Could not load profiles.', 502);
  const byId = new Map(users.map((u) => [u.id, u]));
  const staffIds = (profiles.data ?? []).filter((p) => isRole(p.role) && byId.has(p.id)).map((p) => p.id);
  // listUsers() on the hosted API does not include factors, so ask per user (a handful of staff).
  const mfaById = new Map(await Promise.all(staffIds.map(async (id) => [id, await hasVerifiedTotp(id)] as const)));

  return (profiles.data ?? [])
    .filter((p) => isRole(p.role) && byId.has(p.id))
    .map((p) => {
      const u = byId.get(p.id)!;
      return {
        id: p.id,
        email: u.email ?? p.email,
        fullName: p.full_name,
        role: p.role as Role,
        mfaEnabled: mfaById.get(p.id) ?? false,
        lastSignInAt: u.last_sign_in_at ?? null,
        status: statusOf(u),
      };
    })
    .sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === 'admin' ? -1 : 1));
}

async function hasVerifiedTotp(userId: string): Promise<boolean> {
  const { data, error } = await admin().auth.admin.mfa.listFactors({ userId });
  if (error) throw new UserAdminError('FAILED', 'Could not load two-step verification status.', 502);
  return data.factors.some((f) => f.factor_type === 'totp' && f.status === 'verified');
}

async function getStaff(id: string): Promise<StaffMember> {
  const member = (await listStaff()).find((m) => m.id === id);
  if (!member) throw new UserAdminError('NOT_FOUND', 'That user no longer exists.', 404);
  return member;
}

/** Admins other than `excludeId` who can still sign in. */
async function otherActiveAdmins(excludeId: string): Promise<number> {
  return (await listStaff()).filter((m) => m.role === 'admin' && m.id !== excludeId && m.status !== 'deactivated').length;
}

const LAST_ADMIN_MESSAGE = 'This is the last active admin. Make another user an admin first.';

function mapDbError(message: string): never {
  if (message.includes('LAST_ADMIN')) throw new UserAdminError('LAST_ADMIN', LAST_ADMIN_MESSAGE, 409);
  throw new UserAdminError('FAILED', 'The change could not be saved.', 502);
}

export async function inviteStaff(input: { email: string; fullName: string; role: Role }): Promise<StaffMember> {
  const db = admin();
  const email = input.email.trim().toLowerCase();
  const existing = (await allAuthUsers()).find((u) => u.email?.toLowerCase() === email);
  if (existing) throw new UserAdminError('EXISTS', 'A user with this email already exists.', 409);

  const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
    data: { full_name: input.fullName },
    redirectTo: `${getPublicEnv().NEXT_PUBLIC_SITE_URL}/admin/auth/confirm?next=/admin/reset-password`,
  });
  if (error || !data.user) throw new UserAdminError('FAILED', 'The invitation could not be sent.', 502);

  await applyRole(data.user.id, input.role, input.fullName);
  return getStaff(data.user.id);
}

/** Role lives in profiles (what RLS reads) and is mirrored to app_metadata (service-role only). */
async function applyRole(id: string, role: Role, fullName?: string) {
  const db = admin();
  const update: { role: Role; full_name?: string } = { role };
  if (fullName !== undefined) update.full_name = fullName;
  const { error } = await db.from('profiles').update(update).eq('id', id);
  if (error) mapDbError(error.message);
  const { error: metaError } = await db.auth.admin.updateUserById(id, { app_metadata: { role } });
  if (metaError) throw new UserAdminError('FAILED', 'The role could not be saved.', 502);
}

export async function changeRole(targetId: string, role: Role): Promise<StaffMember> {
  const target = await getStaff(targetId);
  if (target.role === role) return target;
  if (target.role === 'admin' && (await otherActiveAdmins(targetId)) === 0) {
    throw new UserAdminError('LAST_ADMIN', LAST_ADMIN_MESSAGE, 409);
  }
  await applyRole(targetId, role);
  return getStaff(targetId);
}

export async function setActive(targetId: string, active: boolean, actorId: string): Promise<StaffMember> {
  if (targetId === actorId) throw new UserAdminError('SELF', 'You cannot deactivate your own account.', 409);
  const target = await getStaff(targetId);
  if (!active && target.role === 'admin' && (await otherActiveAdmins(targetId)) === 0) {
    throw new UserAdminError('LAST_ADMIN', LAST_ADMIN_MESSAGE, 409);
  }
  const { error } = await admin().auth.admin.updateUserById(targetId, { ban_duration: active ? 'none' : BAN_FOREVER });
  if (error) throw new UserAdminError('FAILED', 'The change could not be saved.', 502);
  return getStaff(targetId);
}

export async function removeStaff(targetId: string, actorId: string): Promise<void> {
  if (targetId === actorId) throw new UserAdminError('SELF', 'You cannot remove your own account.', 409);
  const target = await getStaff(targetId);
  if (target.role === 'admin' && (await otherActiveAdmins(targetId)) === 0) {
    throw new UserAdminError('LAST_ADMIN', LAST_ADMIN_MESSAGE, 409);
  }
  const { error } = await admin().auth.admin.deleteUser(targetId);
  if (error) mapDbError(error.message);
}

/** Removes every MFA factor (lost phone). The user can enrol again from Account. */
export async function resetMfa(targetId: string): Promise<StaffMember> {
  const db = admin();
  await getStaff(targetId);
  const { data, error } = await db.auth.admin.mfa.listFactors({ userId: targetId });
  if (error) throw new UserAdminError('FAILED', 'Could not load two-step verification factors.', 502);
  for (const factor of data.factors) {
    const { error: delError } = await db.auth.admin.mfa.deleteFactor({ userId: targetId, id: factor.id });
    if (delError) throw new UserAdminError('FAILED', 'Could not reset two-step verification.', 502);
  }
  return getStaff(targetId);
}
