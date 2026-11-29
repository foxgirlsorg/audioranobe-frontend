const umamiServer = (process.env.NEXT_PUBLIC_UMAMI_SERVER_URL || 'https://cloud.umami.is').replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  experimental: {
    staleTimes: {
      dynamic: 0,
    },
  },
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async headers() {
    const frameDeny = [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
    ];
    return [
      { source: '/', headers: frameDeny },
      { source: '/:path((?!embed(?:/|$)).*)', headers: frameDeny },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
      { source: '/auth/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
    ];
  },
  async redirects() {
    return [{ source: '/api-docs/:path*', destination: '/dev/:path*', permanent: true }];
  },
  async rewrites() {
    if (!process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID) return [];
    return [
      {
        source: '/stats/script.js',
        destination: `${umamiServer}/script.js`,
      },
    ];
  },
};

export default nextConfig;
