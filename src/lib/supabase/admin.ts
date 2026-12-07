import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getPublicEnv } from '@/lib/env';
import { getServiceRoleKey } from '@/lib/env.server';
import { supabaseFetch } from './timeout';

/**
 * Service-role client: BYPASSES RLS. Server-only. Use only after requireRole() (P2) or in
 * trusted server jobs (seed, media upload). Never pass its results to the client unfiltered.
 */
export function createSupabaseAdminClient() {
  const env = getPublicEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, getServiceRoleKey(), {
    global: { fetch: supabaseFetch },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
