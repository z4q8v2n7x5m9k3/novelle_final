'use server';

import { headers } from 'next/headers';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { consumeLimits } from '@/lib/auth/rate-limit';
import { LIMITS, clientIp, normaliseEmail, retryMessage } from '@/lib/auth/rate-limit-policy';
import type { FormState } from '@/lib/auth/form-state';
import { RESET_SENT_MESSAGE } from '@/lib/auth/messages';


export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const rawEmail = String(formData.get('email') ?? '').trim();
  const parsed = z.email().max(320).safeParse(rawEmail);
  if (!parsed.success) {
    return { fieldErrors: { email: 'Enter a valid email address.' }, values: { email: rawEmail } };
  }
  const email = normaliseEmail(parsed.data);

  const limit = await consumeLimits([
    { rule: LIMITS.forgotIp, subject: clientIp(await headers()) },
    { rule: LIMITS.forgotEmail, subject: email },
  ]);
  if (!limit.ok) return { error: retryMessage(limit.retryAfterSeconds), values: { email: rawEmail } };

  const supabase = await createSupabaseServerClient();
  const siteUrl = getPublicEnv().NEXT_PUBLIC_SITE_URL;
  // Errors (unknown user, SMTP hiccup) are deliberately not surfaced: same answer either way.
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/admin/auth/confirm?next=/admin/reset-password`,
  });
  return { message: RESET_SENT_MESSAGE };
}
