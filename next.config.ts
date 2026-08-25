import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  devIndicators: false,
  output: 'standalone',
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  allowedDevOrigins: ['elsewhere-gab-laborer.ngrok-free.dev'],
};
export default nextConfig;
