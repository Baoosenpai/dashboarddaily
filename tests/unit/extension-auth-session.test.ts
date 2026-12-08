import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/extension/session/route';
import { canUseDashboardAccount, presentDashboardAccount } from '@/lib/auth/profile';
import type { User } from '@supabase/supabase-js';

const { createClient, getUser, signOut } = vi.hoisted(() => ({
  createClient: vi.fn(), getUser: vi.fn(), signOut: vi.fn(),
}));
vi.mock('@/lib/auth/server', () => ({ createDashboardAuth: createClient }));

const id = 'a'.repeat(32);
const origin = `chrome-extension://${id}`;
const user = {
  id: 'synthetic-user', email: 'tester@example.invalid', aud: 'authenticated',
  app_metadata: { provider: 'google' }, created_at: '2026-01-01T00:00:00Z',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  user_metadata: { full_name: 'Test User', picture: 'https://lh3.googleusercontent.com/test-photo' },
} as User;

function request(caller = origin, intent?: string) {
  return new Request('https://dashboarddaily.vercel.app/api/extension/session', {
    method: intent ? 'POST' : 'GET',
    headers: { Origin: caller, ...(intent ? { 'X-Dashboard-Intent': intent } : {}) },
  });
}

describe('Side Panel shared auth session', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_example');
    vi.stubEnv('DASHBOARD_AUTH_ORIGIN', 'https://dashboarddaily.vercel.app');
    vi.stubEnv('DASHBOARD_EXTENSION_IDS', id + ',' + 'b'.repeat(32));
    vi.stubEnv('DASHBOARD_AUTH_MODE', undefined);
    vi.stubEnv('DASHBOARD_AUTH_TEST_EMAILS', user.email);
    vi.clearAllMocks();
    createClient.mockResolvedValue({ client: { auth: { getUser, signOut } } });
    getUser.mockResolvedValue({ data: { user } });
    signOut.mockResolvedValue({ error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('returns only name and photo to an allowed extension, without tokens', async () => {
    const response = await POST(request(origin, 'session'));
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(response.headers.get('cache-control')).toContain('no-store');
    await expect(response.json()).resolves.toEqual({ available: true, account: {
      name: 'Test User', avatarUrl: 'https://lh3.googleusercontent.com/test-photo',
    } });
  });

  it('does not start an auth lookup for an unlisted origin', async () => {
    const response = await GET(request('https://unrelated.example'));
    expect(response.status).toBe(403);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('uses server logout for the shared session and checks explicit intent', async () => {
    expect((await POST(request(origin, 'sign-out'))).status).toBe(200);
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
    expect((await POST(request(origin, 'unknown'))).status).toBe(403);
  });

  it('keeps unlisted or unconfirmed accounts as guests', async () => {
    vi.stubEnv('DASHBOARD_AUTH_TEST_EMAILS', 'someone-else@example.invalid');
    expect(canUseDashboardAccount(user)).toBe(false);
    expect(canUseDashboardAccount({ ...user, email_confirmed_at: undefined }, user.email)).toBe(false);
    await expect((await GET(request())).json()).resolves.toMatchObject({ account: null });
  });

  it('accepts confirmed Google accounts in public mode without an email list', async () => {
    vi.stubEnv('DASHBOARD_AUTH_MODE', 'public');
    vi.stubEnv('DASHBOARD_AUTH_TEST_EMAILS', undefined);
    expect(canUseDashboardAccount(user)).toBe(true);
    expect(canUseDashboardAccount({ ...user, email_confirmed_at: undefined })).toBe(false);
    expect(canUseDashboardAccount({ ...user, app_metadata: { provider: 'email' }, user_metadata: { provider: 'google' } })).toBe(false);
    await expect((await POST(request(origin, 'session'))).json()).resolves.toMatchObject({ available: true, account: { name: 'Test User' } });
  });

  it('still denies a browser extension with an unknown ID in public mode', async () => {
    vi.stubEnv('DASHBOARD_AUTH_MODE', 'public');
    expect((await POST(request('chrome-extension://' + 'c'.repeat(32), 'session'))).status).toBe(403);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('does not render a photo from a service other than Google', () => {
    expect(presentDashboardAccount({ ...user, user_metadata: { picture: 'https://unrelated.example/photo' } }))
      .toEqual({ name: '', avatarUrl: null });
  });
});
