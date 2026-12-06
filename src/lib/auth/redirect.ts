/**
 * `next` parameter validation for post-login redirects (A-06).
 * Only same-origin, relative admin paths are accepted. Anything else (absolute URLs,
 * protocol-relative `//host`, backslash tricks, encoded schemes, other site areas, the auth
 * pages themselves) falls back to the dashboard, so the login form can never be used as an
 * open redirect.
 */
export const ADMIN_HOME = '/admin';

/** Pages reachable without a session. */
export const PUBLIC_ADMIN_PATHS = ['/admin/login', '/admin/forgot-password', '/admin/auth/confirm'] as const;

/** Pages that must never be a post-login destination (they would loop or make no sense). */
const NON_DESTINATIONS = [...PUBLIC_ADMIN_PATHS, '/admin/logout'];

const SAFE_PATH = /^\/admin(?:\/[A-Za-z0-9\-._~!$&'()*+,;=:@%]*)*\/?(?:\?[^#\s\\]*)?$/;

export function safeNextPath(next: string | null | undefined, fallback: string = ADMIN_HOME): string {
  if (typeof next !== 'string' || next.length === 0 || next.length > 512) return fallback;

  let decoded = next;
  try {
    // Decode twice to catch double-encoded `//` or `\` (e.g. %252F%252F).
    decoded = decodeURIComponent(decodeURIComponent(next));
  } catch {
    return fallback;
  }

  for (const candidate of [next, decoded]) {
    if (!candidate.startsWith('/') || candidate.startsWith('//')) return fallback;
    if (candidate.includes('\\') || /[\u0000-\u001f\u007f]/.test(candidate)) return fallback;
    if (/^\/+[a-z][a-z0-9+.-]*:/i.test(candidate)) return fallback;
  }

  if (!SAFE_PATH.test(next)) return fallback;

  // Resolve dot segments the way a browser would and require the result to stay in /admin.
  let url: URL;
  try {
    url = new URL(next, 'http://admin.invalid');
  } catch {
    return fallback;
  }
  if (url.origin !== 'http://admin.invalid') return fallback;
  if (url.pathname !== ADMIN_HOME && !url.pathname.startsWith(`${ADMIN_HOME}/`)) return fallback;
  if (NON_DESTINATIONS.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) return fallback;

  return `${url.pathname}${url.search}`;
}

export function isPublicAdminPath(pathname: string): boolean {
  return PUBLIC_ADMIN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** `/admin/login?next=...` for a protected path the visitor tried to open. */
export function loginUrlFor(pathWithSearch: string): string {
  const next = safeNextPath(pathWithSearch, '');
  return next && next !== ADMIN_HOME ? `/admin/login?next=${encodeURIComponent(next)}` : '/admin/login';
}
