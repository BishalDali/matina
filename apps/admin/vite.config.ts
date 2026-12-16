import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Audit F-10: strict security headers for the admin SPA. At build time this adds a CSP
 * <meta> tag to index.html and emits a `_headers` file (Cloudflare Pages / Netlify format).
 * If the admin is served by nginx or another host, copy the same headers there.
 */
function securityHeaders(apiUrl: string): Plugin {
  let apiOrigin = '';
  try {
    apiOrigin = new URL(apiUrl).origin;
  } catch {
    /* leave empty */
  }
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https: ${apiOrigin}`.trim(),
    "font-src 'self' data:",
    `connect-src 'self' ${apiOrigin}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  // frame-ancestors is ignored in <meta>, so the meta copy omits it.
  const metaCsp = csp.replace("; frame-ancestors 'none'", '');

  return {
    name: 'matina-admin-security-headers',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${metaCsp}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`
      );
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: [
          '/*',
          `  Content-Security-Policy: ${csp}`,
          '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
          '  X-Content-Type-Options: nosniff',
          '  X-Frame-Options: DENY',
          '  Referrer-Policy: strict-origin-when-cross-origin',
          '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
          '  X-Robots-Tag: noindex, nofollow',
          '',
        ].join('\n'),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, 'VITE_');
  const apiUrl = env.VITE_API_URL || process.env.VITE_API_URL || 'http://localhost:4000/api/v1';
  return {
    plugins: [react(), securityHeaders(apiUrl)],
    resolve: {
      alias: {
        '@matina/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
      },
    },
    server: {
      port: 5173,
    },
  };
});
