import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { isSupabaseConfigured } from '@/lib/env';
import { hardenCookieOptions } from '@/lib/supabase/cookies';
import { supabaseFetch } from '@/lib/supabase/timeout';
import { ADMIN_HOME, isPublicAdminPath, loginUrlFor, safeNextPath } from '@/lib/auth/redirect';
import { NOINDEX_HEADER, isIndexableDeployment } from '@/lib/seo/indexing';
import { contentSecurityPolicy, securityHeaders } from '@/lib/security/headers';

/**
 * Next 16 Proxy (formerly Middleware).
 *
 * 0. Every route outside the admin area: on any deployment other than Vercel production (preview,
 *    local), add `X-Robots-Tag: noindex, nofollow` so preview URLs are never indexed (S-05, P5).
 *    Production public responses pass straight through.
 *
 *    Every response, admin or public, also gets the security headers and a Content-Security-Policy
 *    (P6): a host allowlist on public pages, a per-request nonce on admin pages.
 *
 * 1. Refreshes the Supabase session and writes rotated cookies (httpOnly, see cookies.ts).
 * 2. Optimistic redirects: signed-out visitors to /admin/* go to /admin/login?next=<path>;
 *    signed-in visitors on /admin/login go to `next` (validated) or /admin.
 * 3. Forwards the current path as `x-admin-path` for requireAdminPage(), and marks every
 *    admin response noindex/no-store.
 *
 * This is NOT the authorisation layer: every page calls requireAdminPage() and every API
 * route / Server Function calls requireRole() itself (docs/PROJECT_RULES.md, SECURITY).
 */
const DEV = process.env.NODE_ENV === 'development';

function secure(response: NextResponse, csp: string): NextResponse {
  for (const [name, value] of Object.entries(securityHeaders())) response.headers.set(name, value);
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAdminPage = pathname === ADMIN_HOME || pathname.startsWith(`${ADMIN_HOME}/`);
  const isAdminApi = pathname.startsWith('/api/admin/');

  if (!isAdminPage && !isAdminApi) {
    const passthrough = NextResponse.next();
    if (!isIndexableDeployment()) passthrough.headers.set('X-Robots-Tag', NOINDEX_HEADER);
    return secure(passthrough, contentSecurityPolicy({ supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, dev: DEV }));
  }

  // Next reads the nonce from the request's CSP header and puts it on the scripts it renders.
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy({ nonce, supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, dev: DEV });

  const forwardHeaders = () => {
    const h = new Headers(request.headers);
    h.set('x-admin-path', `${pathname}${search}`);
    h.set('Content-Security-Policy', csp);
    return h;
  };

  let response = NextResponse.next({ request: { headers: forwardHeaders() } });

  const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('-auth-token'));
  let signedIn = false;

  if (hasAuthCookie && isSupabaseConfigured()) {
    const supabase = createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: { fetch: supabaseFetch },
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
            response = NextResponse.next({ request: { headers: forwardHeaders() } });
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, hardenCookieOptions(options));
            }
          },
        },
      },
    );
    const { data, error } = await supabase.auth.getUser();
    // Auth server unreachable: do not bounce a signed-in editor to the login page; the page or API
    // does its own check and reports the outage.
    signedIn = Boolean(data.user) || isAuthRetryableFetchError(error);
  }

  if (isAdminPage) {
    let redirectTo: string | null = null;
    if (isPublicAdminPath(pathname)) {
      if (signedIn && pathname === '/admin/login') {
        redirectTo = safeNextPath(request.nextUrl.searchParams.get('next'));
      }
    } else if (!signedIn) {
      redirectTo = loginUrlFor(`${pathname}${search}`);
    }

    if (redirectTo) {
      const redirect = NextResponse.redirect(new URL(redirectTo, request.url));
      for (const c of response.cookies.getAll()) redirect.cookies.set(c);
      response = redirect;
    }
  }

  response.headers.set('X-Robots-Tag', NOINDEX_HEADER);
  response.headers.set('Cache-Control', 'private, no-store');
  return secure(response, csp);
}

export const config = {
  // Everything except build assets and image optimisation (they carry no indexable content).
  matcher: ['/((?!_next/static|_next/image).*)'],
};
