import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Enable static export for Capacitor native app builds
  // Set CAPACITOR_BUILD=true when building for native
  ...(process.env.CAPACITOR_BUILD === 'true' && {
    output: 'export',
    // Disable image optimization for static export
    images: {
      unoptimized: true,
    },
    // Trailing slashes help with static file routing
    trailingSlash: true,
  }),
};

export default nextConfig;
