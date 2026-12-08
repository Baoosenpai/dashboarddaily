import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthConfig, hasSessionCookie } from './lib/auth/config';

export async function proxy(request: NextRequest) {
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = Buffer.from(nonceBytes).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';

  const pathname = request.nextUrl.pathname;
  const allowExtensionEmbed =
    pathname === '/embed' || pathname.startsWith('/embed/');
  const frameAncestorsDirective = allowExtensionEmbed
    ? "frame-ancestors 'self' chrome-extension://*"
    : "frame-ancestors 'none'";

  const cspDirectives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://www.youtube.com https://s.ytimg.com${isDev ? " 'unsafe-eval'" : ''}`,
    // React applies dynamic CSS custom properties (--glass-alpha, --accent, progress width) via style attributes.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https://i.ytimg.com",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    frameAncestorsDirective,
  ];

  const cspHeaderValue = cspDirectives.join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', cspHeaderValue);

  const makeResponse = () => NextResponse.next({ request: { headers: requestHeaders } });
  let response = makeResponse();
  const auth = pathname === '/' ? getAuthConfig() : null;
  if (auth && hasSessionCookie(request.cookies.getAll())) {
    const client = createServerClient(auth.url, auth.key, {
      cookieOptions: auth.cookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (updates, authHeaders) => {
          for (const { name, value } of updates) request.cookies.set(name, value);
          requestHeaders.set('cookie', request.cookies.toString());
          const nextResponse = makeResponse();
          for (const cookie of response.cookies.getAll()) nextResponse.cookies.set(cookie);
          for (const { name, value, options } of updates) nextResponse.cookies.set(name, value, options);
          for (const [name, value] of Object.entries(authHeaders ?? {})) nextResponse.headers.set(name, value);
          response = nextResponse;
        },
      },
    });
    await client.auth.getClaims();
  }
  if (auth) response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Content-Security-Policy', cspHeaderValue);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
