import { NextResponse } from 'next/server';
import { isAuthSessionMissingError, type AuthError } from '@supabase/supabase-js';
import { getExtensionAuthConfig } from '@/lib/auth/extension';
import { canUseDashboardAccount, presentDashboardAccount } from '@/lib/auth/profile';
import { createDashboardAuth } from '@/lib/auth/server';

function allowedOrigin(request: Request) {
  const config = getExtensionAuthConfig();
  const origin = request.headers.get('origin');
  return config && origin && config.origins.includes(origin) ? origin : null;
}

function headers(origin?: string) {
  return {
    'Cache-Control': 'private, no-store',
    Vary: 'Origin',
    ...(origin ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'X-Dashboard-Intent',
    } : {}),
  };
}

export function OPTIONS(request: Request) {
  const origin = allowedOrigin(request);
  return new NextResponse(null, { status: origin ? 204 : 403, headers: headers(origin ?? undefined) });
}

const endedSessionCodes = new Set<NonNullable<AuthError['code']>>([
  'session_not_found', 'session_expired', 'refresh_token_not_found', 'refresh_token_already_used',
  'user_not_found', 'bad_jwt',
]);

function isEndedSession(error: AuthError) {
  return isAuthSessionMissingError(error) || (error.code !== undefined && endedSessionCodes.has(error.code));
}

export async function GET(request: Request) {
  const origin = allowedOrigin(request);
  if (!origin) return NextResponse.json({ available: false }, { status: 403, headers: headers() });
  const sessionUnavailable = () => NextResponse.json({ available: false }, { status: 503, headers: headers(origin) });
  try {
    const auth = await createDashboardAuth(true);
    if (!auth) return sessionUnavailable();

    const { data: { user }, error } = await auth.client.auth.getUser();
    if (error && !isEndedSession(error)) return sessionUnavailable();
    const account = !error && user && canUseDashboardAccount(user) ? presentDashboardAccount(user) : null;
    return NextResponse.json({ available: true, account }, { headers: headers(origin) });
  } catch {
    // SDK/network failures must not look like a verified guest session.
    return sessionUnavailable();
  }
}

export async function POST(request: Request) {
  const origin = allowedOrigin(request);
  const intent = request.headers.get('x-dashboard-intent');
  if (origin && intent === 'session') return GET(request);
  if (!origin || intent !== 'sign-out') {
    return NextResponse.json({ ok: false }, { status: 403, headers: headers() });
  }
  const auth = await createDashboardAuth(true);
  if (!auth) return NextResponse.json({ ok: false }, { status: 503, headers: headers(origin) });
  const { error } = await auth.client.auth.signOut({ scope: 'local' });
  return NextResponse.json({ ok: !error }, { status: error ? 503 : 200, headers: headers(origin) });
}
