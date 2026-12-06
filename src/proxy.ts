import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { Database } from '@/types/database';
import { isSupabaseConfigured } from '@/lib/env';
import { hardenCookieOptions } from '@/lib/supabase/cookies';
import { ADMIN_HOME, isPublicAdminPath, loginUrlFor, safeNextPath } from '@/lib/auth/redirect';
import { NOINDEX_HEADER, isIndexableDeployment } from '@/lib/seo/indexing';

/**
 * Next 16 Proxy (formerly Middleware).
 *
 * 0. Every route outside the admin area: on any deployment other than Vercel production (preview,
 *    local), add `X-Robots-Tag: noindex, nofollow` so preview URLs are never indexed (S-05, P5).
 *    Production public responses pass straight through.
 *
 * 1. Refreshes the Supabase session and writes rotated cookies (httpOnly, see cookies.ts).
 * 2. Optimistic redirects: signed-out visitors to /admin/* go to /admin/login?next=<path>;
 *    signed-in visitors on /admin/login go to `next` (validated) or /admin.
 * 3. Forwards the current path as `x-admin-path` for requireAdminPage(), and marks every
 *    admin response noindex/no-store.
 *
 * This is NOT the authorisation layer: every page calls requireAdminPage() and every API
 * route / Server Function calls requireRole() itself (CLAUDE.md SECURITY).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAdminPage = pathname === ADMIN_HOME || pathname.startsWith(`${ADMIN_HOME}/`);
  const isAdminApi = pathname.startsWith('/api/admin/');

  if (!isAdminPage && !isAdminApi) {
    const passthrough = NextResponse.next();
    if (!isIndexableDeployment()) passthrough.headers.set('X-Robots-Tag', NOINDEX_HEADER);
    return passthrough;
  }

  const forwardHeaders = () => {
    const h = new Headers(request.headers);
    h.set('x-admin-path', `${pathname}${search}`);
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
    const { data } = await supabase.auth.getUser();
    signedIn = Boolean(data.user);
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
  return response;
}

export const config = {
  // Everything except build assets and image optimisation (they carry no indexable content).
  matcher: ['/((?!_next/static|_next/image).*)'],
};
