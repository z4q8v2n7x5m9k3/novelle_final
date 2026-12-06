'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { safeNextPath } from '@/lib/auth/redirect';
import type { FormState } from '@/lib/auth/form-state';

const codeSchema = z.string().regex(/^\d{6}$/);

export async function verifyMfaAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect('/admin/login');
  const next = safeNextPath(String(formData.get('next') ?? ''));

  const code = String(formData.get('code') ?? '').replace(/\s+/g, '');
  if (!codeSchema.safeParse(code).success) return { fieldErrors: { code: 'Enter the 6-digit code from your app.' } };

  const { data: factors } = await session.supabase.auth.mfa.listFactors();
  const factor = factors?.totp?.find((f) => f.status === 'verified');
  if (!factor) redirect(next);

  const { error } = await session.supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { fieldErrors: { code: 'That code did not work. Check the time on your phone and try the newest code.' } };
  redirect(next);
}
