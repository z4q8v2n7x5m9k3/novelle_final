'use server';

import { redirect } from 'next/navigation';
import { getSession, mfaRequired } from '@/lib/auth/session';
import { newPasswordSchema } from '@/lib/auth/password';
import { passwordUpdateError } from '@/lib/auth/password-errors';
import type { FormState } from '@/lib/auth/form-state';

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect('/admin/login?notice=link-invalid');
  if (mfaRequired(session)) redirect('/admin/mfa?next=%2Fadmin%2Freset-password');

  const parsed = newPasswordSchema.safeParse({ password: formData.get('password'), confirm: formData.get('confirm') });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      fieldErrors[key] = fieldErrors[key] ? `${fieldErrors[key]} ${issue.message}` : issue.message;
    }
    return { fieldErrors };
  }

  const { error } = await session.supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: passwordUpdateError(error) };
  redirect('/admin?notice=password-updated');
}
