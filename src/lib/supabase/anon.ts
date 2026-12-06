import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getPublicEnv } from '@/lib/env';

/**
 * Cookie-less anon client for cached public reads. RLS restricts it to live content,
 * and it is safe inside unstable_cache because it never touches request cookies.
 */
export function createSupabaseAnonClient() {
  const env = getPublicEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
