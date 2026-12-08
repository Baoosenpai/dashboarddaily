import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createDashboardAuth } from '@/lib/auth/server';
import { EXTENSION_ATTEMPT_COOKIE, getExtensionAuthConfig, isExtensionAttempt } from '@/lib/auth/extension';

export async function GET(request: Request) {
  const config = getExtensionAuthConfig();
  const url = new URL(request.url);
  const attempt = url.searchParams.get('attempt');
  if (!config || !isExtensionAttempt(attempt)) {
    return NextResponse.redirect(new URL('/?auth=unavailable', config?.siteOrigin ?? url.origin), 303);
  }

  const auth = await createDashboardAuth(true);
  if (!auth) return NextResponse.redirect(new URL('/?auth=unavailable', config.siteOrigin), 303);

  const jar = await cookies();
  jar.set(EXTENSION_ATTEMPT_COOKIE, attempt, {
    ...config.cookieOptions, path: '/auth/extension', maxAge: 600,
  });
  const { data, error } = await auth.client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL('/auth/extension/callback', config.siteOrigin).href },
  });
  const failure = new URL('/auth/extension/done', config.siteOrigin);
  failure.searchParams.set('attempt', attempt);
  failure.searchParams.set('result', 'failed');
  const response = NextResponse.redirect(error || !data.url ? failure : data.url, 303);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
