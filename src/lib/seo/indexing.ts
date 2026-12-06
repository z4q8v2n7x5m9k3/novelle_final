/**
 * Production vs preview indexing (S-05, P5). Only the Vercel production deployment may be
 * indexed. Preview deployments, local `next start` and `next dev` disallow every crawler in
 * robots.txt and send `X-Robots-Tag: noindex, nofollow` on every response (src/proxy.ts), so a
 * preview URL can never end up in search results. Read at request time (not inlined at build),
 * so one build can be checked in both modes by setting VERCEL_ENV when starting it.
 */
export function isIndexableDeployment(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === 'production';
}

export const NOINDEX_HEADER = 'noindex, nofollow';

/** Paths crawlers are told to skip in production. */
export const DISALLOWED_PATHS = ['/admin', '/api/'];
