import { NextResponse } from 'next/server';
import { finishDashboardGoogleLogin } from '@/lib/auth/verified-login';
import { createDashboardAuth } from '@/lib/auth/server';

export async function GET(request: Request) {
  const auth = await createDashboardAuth(true);
  const url = new URL(request.url);
  const target = new URL('/', auth?.config.siteOrigin ?? url.origin);
  const code = url.searchParams.get('code');
  if (auth && code) {
    const result = await finishDashboardGoogleLogin(auth.client, code);
    if (result === 'success') return redirectNoStore(target);
    target.searchParams.set('auth', result);
    return redirectNoStore(target);
  }

  target.searchParams.set('auth', auth ? 'failed' : 'unavailable');
  return redirectNoStore(target);
}

function redirectNoStore(target: URL) {
  const response = NextResponse.redirect(target, 303);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
