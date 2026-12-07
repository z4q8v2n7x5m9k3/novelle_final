/**
 * Security headers (P6, A-11; DECISIONS #98). Applied by src/proxy.ts at request time, so one build
 * behaves correctly in production, preview and locally.
 *
 * - Public pages are prerendered, so their inline bootstrap scripts cannot carry a per-request nonce
 *   (that would make every page dynamic). Their policy is a strict host allowlist.
 * - Admin pages are always rendered per request, so scripts need the request's nonce.
 *   `strict-dynamic` lets trusted code (Next, the self-hosted TinyMCE) load its own chunks.
 * - Inline styles are allowed on both: the design and TinyMCE rely on style attributes.
 */

/** The only sites that may appear in a frame: article videos and the contact page map. */
export const FRAME_HOSTS = ['https://www.youtube-nocookie.com', 'https://player.vimeo.com', 'https://www.google.com'];

type Env = Record<string, string | undefined>;

function supabaseOrigin(url: string | undefined): string | null {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy({ nonce, supabaseUrl, dev = false }: { nonce?: string; supabaseUrl?: string; dev?: boolean }): string {
  const storage = supabaseOrigin(supabaseUrl);
  const script = nonce ? ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"] : ["'self'", "'unsafe-inline'"];
  if (dev) script.push("'unsafe-eval'"); // React's development error overlay
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': script,
    'script-src-attr': ["'none'"],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...(storage ? [storage] : [])],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...(storage ? [storage] : []), ...(dev ? ['ws:'] : [])],
    'frame-src': ["'self'", ...FRAME_HOSTS],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/** Everything except the CSP. HSTS only on the production deployment. */
export function securityHeaders(env: Env = process.env): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'X-Frame-Options': 'DENY',
    ...(env.VERCEL_ENV === 'production' ? { 'Strict-Transport-Security': 'max-age=63072000' } : {}),
  };
}
