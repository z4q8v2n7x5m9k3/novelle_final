import type { NextRequest } from 'next/server';
import { redirect } from 'next/navigation';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { safeNextPath } from '@/lib/auth/redirect';

/**
 * Landing point for Supabase email links (A-02, A-03).
 * - Branded templates send `?token_hash=…&type=recovery|invite&next=…` (verifyOtp).
 * - The default template / PKCE flow sends `?code=…` (exchangeCodeForSession).
 * On success the session cookies are set and the user continues to `next` (validated to an
 * /admin path). Any failure lands on the login page with a neutral notice.
 */
const OTP_TYPES: readonly EmailOtpType[] = ['recovery', 'invite', 'email', 'signup', 'magiclink', 'email_change'];

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNextPath(url.searchParams.get('next'), '/admin/reset-password');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  const code = url.searchParams.get('code');

  const supabase = await createSupabaseServerClient();
  let ok = false;
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  // redirect() keeps the session cookies written through cookies() above.
  redirect(ok ? next : '/admin/login?notice=link-invalid');
}
