import type { NextConfig } from "next";

/**
 * M-05: next/image may load only from this project's Supabase Storage public bucket.
 * Next loads .env* before evaluating this file, so the host comes from NEXT_PUBLIC_SUPABASE_URL.
 */
function supabaseStorageHost(): string | null {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : null;
  } catch {
    return null;
  }
}

const storageHost = supabaseStorageHost();

/**
 * D-03: long-lived caching for files in public/ (Next already serves /_next/static as immutable).
 * Fonts are versioned by filename, so they are immutable. Images keep their names when replaced
 * in a deploy, so they get a week plus a month of stale-while-revalidate instead.
 */
const STATIC_CACHE_HEADERS = [
  { source: '/fonts/:path*', value: 'public, max-age=31536000, immutable' },
  ...['academy-images', 'about', 'founders', 'logos', 'og', 'uploads'].map((dir) => ({
    source: `/${dir}/:path*`,
    value: 'public, max-age=604800, stale-while-revalidate=2592000',
  })),
].map(({ source, value }) => ({ source, headers: [{ key: 'Cache-Control', value }] }));

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return STATIC_CACHE_HEADERS;
  },
  allowedDevOrigins: ['127.0.0.1'],
  experimental: {
    // Enables forbidden() for admin pages a signed-in user's role cannot open (A-07, DECISIONS #31).
    authInterrupts: true,
  },
  images: {
    // Optimised variants of public/ images and Storage uploads (DECISIONS #96): a week, not 4 hours.
    minimumCacheTTL: 604800,
    remotePatterns: storageHost
      ? [{ protocol: 'https', hostname: storageHost, pathname: '/storage/v1/object/public/media/**' }]
      : [],
  },
};

export default nextConfig;
