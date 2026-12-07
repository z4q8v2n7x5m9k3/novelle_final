import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';
import { getPublicEnv } from '@/lib/env';
import { hardenCookieOptions } from './cookies';
import { supabaseFetch } from './timeout';

/**
 * Per-request Supabase client bound to the visitor's auth cookies (Server Components,
 * Server Functions, Route Handlers). RLS applies as the signed-in user.
 */
export async function createSupabaseServerClient() {
  const env = getPublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    global: { fetch: supabaseFetch },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, hardenCookieOptions(options));
          }
        } catch {
          // Called from a Server Component, where cookies are read-only. src/proxy.ts refreshes
          // the session on every /admin and /api/admin request, so this is safe to ignore.
        }
      },
    },
  });
}
