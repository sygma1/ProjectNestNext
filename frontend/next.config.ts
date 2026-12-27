import type { NextConfig } from 'next';

const backendUrl = process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000';

const nextConfig: NextConfig = {
  output: 'standalone',
  turbopack: { root: process.cwd() },
  async rewrites() {
    return [{ source: '/api/backend/:path*', destination: `${backendUrl}/:path*` }];
  },
};

export default nextConfig;
