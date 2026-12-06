import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ['127.0.0.1'],
  experimental: {
    // Enables forbidden() for admin pages a signed-in user's role cannot open (A-07, DECISIONS #31).
    authInterrupts: true,
  },
};

export default nextConfig;
