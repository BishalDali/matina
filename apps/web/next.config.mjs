const isProd = process.env.NODE_ENV === 'production';

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

const apiOrigin = originOf(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1');

// Audit F-10. Next.js hydration uses inline scripts, so 'unsafe-inline' stays for scripts
// until nonces are introduced; sources are still limited to this site.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  // Banner/Instagram images are admin-entered URLs, so any https image host is allowed.
  "img-src 'self' data: blob: https:" + (isProd ? '' : ' http://localhost:*'),
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin} https://*.fonepay.com wss://*.fonepay.com${isProd ? '' : ' ws://localhost:*'}`,
  "frame-src 'self' https://*.pathao.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isProd ? ['upgrade-insecure-requests'] : []),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(isProd
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
    : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'http', hostname: 'localhost' },
    ],
  },
  transpilePackages: ['@matina/shared'],
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
