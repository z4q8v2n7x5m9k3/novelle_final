'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { consumeLimits } from '@/lib/auth/rate-limit';
import { LIMITS, clientIp, normaliseEmail, retryMessage } from '@/lib/auth/rate-limit-policy';
import { safeNextPath } from '@/lib/auth/redirect';
import type { FormState } from '@/lib/auth/form-state';
import { LOGIN_GENERIC_ERROR } from '@/lib/auth/messages';

// One message for every credential failure, so the form never reveals whether an email exists,
// is deactivated or has no profile (A-02).
const GENERIC_ERROR = LOGIN_GENERIC_ERROR;

const loginSchema = z.object({
  email: z.email().max(320),
  password: z.string().min(1).max(200),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const rawEmail = String(formData.get('email') ?? '');
  const next = safeNextPath(String(formData.get('next') ?? ''));
  const values = { email: rawEmail };

  const parsed = loginSchema.safeParse({ email: rawEmail.trim(), password: formData.get('password') });
  if (!parsed.success) return { error: GENERIC_ERROR, values };

  const email = normaliseEmail(parsed.data.email);
  const limit = await consumeLimits([
    { rule: LIMITS.loginIp, subject: clientIp(await headers()) },
    { rule: LIMITS.loginEmail, subject: email },
  ]);
  if (!limit.ok) return { error: retryMessage(limit.retryAfterSeconds), values };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error || !data.user) return { error: GENERIC_ERROR, values };

  // Staff only: a valid auth user without a profile row (removed) is signed straight out.
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  if (!profile) {
    await supabase.auth.signOut({ scope: 'local' });
    return { error: GENERIC_ERROR, values };
  }

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
    redirect(`/admin/mfa?next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}
