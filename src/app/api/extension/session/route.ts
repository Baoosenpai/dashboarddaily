import { NextResponse } from 'next/server';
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

export async function GET(request: Request) {
  const origin = allowedOrigin(request);
  if (!origin) return NextResponse.json({ available: false }, { status: 403, headers: headers() });
  const auth = await createDashboardAuth(true);
  if (!auth) return NextResponse.json({ available: false }, { status: 503, headers: headers(origin) });
  const { data: { user } } = await auth.client.auth.getUser();
  const account = user && canUseDashboardAccount(user) ? presentDashboardAccount(user) : null;
  return NextResponse.json({ available: true, account }, { headers: headers(origin) });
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
