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

const nextConfig: NextConfig = {
  allowedDevOrigins: ['127.0.0.1'],
  experimental: {
    // Enables forbidden() for admin pages a signed-in user's role cannot open (A-07, DECISIONS #31).
    authInterrupts: true,
  },
  images: {
    remotePatterns: storageHost
      ? [{ protocol: 'https', hostname: storageHost, pathname: '/storage/v1/object/public/media/**' }]
      : [],
  },
};

export default nextConfig;
