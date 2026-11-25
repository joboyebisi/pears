import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@pears/shared'],
  serverExternalPackages: ['unpdf'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
