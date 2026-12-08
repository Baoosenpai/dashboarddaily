import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createDashboardAuth } from '@/lib/auth/server';
import { EXTENSION_ATTEMPT_COOKIE, getExtensionAuthConfig, isExtensionAttempt } from '@/lib/auth/extension';
import { finishDashboardGoogleLogin } from '@/lib/auth/verified-login';

export async function GET(request: Request) {
  const config = getExtensionAuthConfig();
  const url = new URL(request.url);
  const target = new URL('/auth/extension/done', config?.siteOrigin ?? url.origin);
  const jar = await cookies();
  const attempt = jar.get(EXTENSION_ATTEMPT_COOKIE)?.value;
  if (config) {
    jar.set(EXTENSION_ATTEMPT_COOKIE, '', {
      ...config.cookieOptions, path: '/auth/extension', maxAge: 0,
    });
  }
  const code = url.searchParams.get('code');
  const auth = config && isExtensionAttempt(attempt) && code ? await createDashboardAuth(true) : null;
  const result = auth && code ? await finishDashboardGoogleLogin(auth.client, code) : 'failed';
  if (isExtensionAttempt(attempt)) target.searchParams.set('attempt', attempt);
  target.searchParams.set('result', result);
  const response = NextResponse.redirect(target, 303);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
