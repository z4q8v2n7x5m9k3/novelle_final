'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getPublicEnv } from '@/lib/env';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { newPasswordSchema } from '@/lib/auth/password';
import { passwordUpdateError } from '@/lib/auth/password-errors';
import { consumeLimits } from '@/lib/auth/rate-limit';
import { LIMITS, retryMessage } from '@/lib/auth/rate-limit-policy';
import type { FormState } from '@/lib/auth/form-state';

/**
 * Account self-service (A-03, A-05). Every action calls requireRole() first; Server Functions
 * are reachable by direct POST, so the page-level guard is not enough.
 */

const NOT_ALLOWED: FormState = { error: 'Your session has expired. Sign in again.' };

const nameSchema = z.string().trim().min(1, 'Enter your name.').max(120, 'Keep your name under 120 characters.');

export async function updateNameAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return NOT_ALLOWED;
  const parsed = nameSchema.safeParse(formData.get('fullName'));
  if (!parsed.success) return { fieldErrors: { fullName: parsed.error.issues[0]?.message } };

  // RLS (profiles_update) + guard trigger: a user may change only their own full_name.
  const { error } = await auth.session.supabase
    .from('profiles')
    .update({ full_name: parsed.data })
    .eq('id', auth.session.user.id);
  if (error) return { error: 'Your name could not be saved. Please try again.' };
  revalidatePath('/admin', 'layout');
  return { message: 'Name saved.' };
}

/** Stateless client used only to check the current password; nothing is stored in cookies. */
function verifierClient() {
  const env = getPublicEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return NOT_ALLOWED;
  const email = auth.session.user.email;
  if (!email) return { error: 'Your password could not be changed. Please try again.' };

  const current = String(formData.get('currentPassword') ?? '');
  if (!current) return { fieldErrors: { currentPassword: 'Enter your current password.' } };
  const parsed = newPasswordSchema.safeParse({ password: formData.get('password'), confirm: formData.get('confirm') });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      fieldErrors[key] = fieldErrors[key] ? `${fieldErrors[key]} ${issue.message}` : issue.message;
    }
    return { fieldErrors };
  }

  // Same per-email budget as sign-in, so a stolen session cannot brute-force the password here.
  const limit = await consumeLimits([{ rule: LIMITS.loginEmail, subject: email.toLowerCase() }]);
  if (!limit.ok) return { error: retryMessage(limit.retryAfterSeconds) };

  // Re-authenticate: prove the current password on a throwaway session.
  const verifier = verifierClient();
  const { data: check, error: checkError } = await verifier.auth.signInWithPassword({ email, password: current });
  if (checkError || check.user?.id !== auth.session.user.id) {
    return { fieldErrors: { currentPassword: 'Your current password is incorrect.' } };
  }

  try {
    let { error } = await auth.session.supabase.auth.updateUser({ password: parsed.data.password });
    // With "secure password change" on, an old session needs a recent sign-in: the verifier
    // session is seconds old, so it may make the change instead.
    if (error && (error.code === 'reauthentication_needed' || error.code === 'reauth_nonce_missing')) {
      ({ error } = await verifier.auth.updateUser({ password: parsed.data.password }));
    }
    if (error) return { error: passwordUpdateError(error) };
  } finally {
    await verifier.auth.signOut({ scope: 'local' });
  }
  return { message: 'Password changed.' };
}

const codeSchema = z.string().regex(/^\d{6}$/);

export type EnrolState = FormState & { factorId?: string; qrCode?: string; secret?: string; done?: boolean };

/** Starts TOTP enrolment: clears abandoned (unverified) factors, then returns the QR + secret. */
export async function startEnrolAction(): Promise<EnrolState> {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return NOT_ALLOWED;
  const mfa = auth.session.supabase.auth.mfa;

  const { data: factors } = await mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.status === 'unverified') await mfa.unenroll({ factorId: f.id });
  }
  if ((factors?.totp ?? []).some((f) => f.status === 'verified')) {
    return { error: 'Two-step verification is already on for your account.' };
  }

  const { data, error } = await mfa.enroll({
    factorType: 'totp',
    issuer: 'Al Novelle',
    friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data) return { error: 'Two-step verification could not be started. Please try again.' };
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyEnrolAction(_prev: EnrolState, formData: FormData): Promise<EnrolState> {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return NOT_ALLOWED;
  const factorId = String(formData.get('factorId') ?? '');
  const code = String(formData.get('code') ?? '').replace(/\s+/g, '');
  const keep = { factorId, qrCode: String(formData.get('qrCode') ?? ''), secret: String(formData.get('secret') ?? '') };
  if (!codeSchema.safeParse(code).success) return { ...keep, fieldErrors: { code: 'Enter the 6-digit code from your app.' } };

  const { error } = await auth.session.supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    return { ...keep, fieldErrors: { code: 'That code did not work. Check the time on your phone and try the newest code.' } };
  }
  revalidatePath('/admin', 'layout');
  return { done: true, message: 'Two-step verification is on.' };
}

/** Removing a factor needs a fully verified (aal2) session, so a stolen password alone cannot. */
export async function removeFactorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return NOT_ALLOWED;
  if (auth.session.currentLevel !== 'aal2') {
    return { error: 'Verify with your authenticator code first, then remove it.' };
  }
  const factorId = String(formData.get('factorId') ?? '');
  const { error } = await auth.session.supabase.auth.mfa.unenroll({ factorId });
  if (error) return { error: 'The authenticator could not be removed. Please try again.' };
  revalidatePath('/admin', 'layout');
  return { message: 'Authenticator removed.' };
}
