import type { NextConfig } from 'next';

const BASE_SECURITY_HEADERS = [
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
  ...(process.env.NODE_ENV === 'production'
    ? [
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=31536000; includeSubDomains',
        },
      ]
    : []),
];

const COMMON_SECURITY_HEADERS = [
  ...BASE_SECURITY_HEADERS,
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/((?!embed(?:/|$)).*)',
        headers: COMMON_SECURITY_HEADERS,
      },
      {
        source: '/api/:path*',
        headers: [
          ...COMMON_SECURITY_HEADERS,
          {
            key: 'Content-Security-Policy',
            value: "default-src 'none'; frame-ancestors 'none'",
          },
        ],
      },
      {
        source: '/embed',
        headers: BASE_SECURITY_HEADERS,
      },
      {
        source: '/embed/:path*',
        headers: BASE_SECURITY_HEADERS,
      },
    ];
  },
};

export default nextConfig;
