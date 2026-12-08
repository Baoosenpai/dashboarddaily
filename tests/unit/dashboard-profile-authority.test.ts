import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { finishDashboardGoogleLogin } from '@/lib/auth/verified-login';

const { writer, table, insert } = vi.hoisted(() => ({
  writer: vi.fn(), table: vi.fn(), insert: vi.fn(),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: writer }));

const google = {
  id: 'verified-id', email: 'pilot@example.invalid', email_confirmed_at: '2026-01-01',
  app_metadata: { provider: 'google' }, user_metadata: { name: ' Display Name ', user_id: 'ignored' },
} as unknown as User;
const getUser = vi.fn();
const signOut = vi.fn();
const exchangeCodeForSession = vi.fn();
const session = { auth: { getUser, signOut, exchangeCodeForSession } } as unknown as SupabaseClient;

describe('profile provisioning after OAuth', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('SUPABASE_SECRET_KEY', crypto.randomUUID());
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-demo');
    vi.stubEnv('DASHBOARD_AUTH_ORIGIN', 'https://dashboard.example');
    vi.stubEnv('DASHBOARD_AUTH_TEST_EMAILS', google.email);
    vi.stubEnv('DASHBOARD_AUTH_MODE', undefined);
    exchangeCodeForSession.mockResolvedValue({ error: null });
    getUser.mockResolvedValue({ data: { user: google }, error: null });
    writer.mockReturnValue({ from: table });
    table.mockReturnValue({ upsert: insert });
    insert.mockResolvedValue({ error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each(['pilot', 'public'])('provisions the verified identity via an isolated writer (%s)', async mode => {
    if (mode === 'public') {
      vi.stubEnv('DASHBOARD_AUTH_MODE', mode);
      vi.stubEnv('DASHBOARD_AUTH_TEST_EMAILS', undefined);
    }
    expect(await finishDashboardGoogleLogin(session, 'code')).toBe('success');
    expect(getUser).toHaveBeenCalledOnce();
    expect(writer).toHaveBeenCalledExactlyOnceWith('https://example.supabase.co', process.env.SUPABASE_SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    expect(table).toHaveBeenCalledExactlyOnceWith('dashboard_user_profiles');
    expect(insert).toHaveBeenCalledExactlyOnceWith(
      { user_id: google.id, display_name: 'Display Name', avatar_url: null },
      { onConflict: 'user_id', ignoreDuplicates: true },
    );
  });

  it.each([
    ['pilot', { ...google, email: 'not-on-list@example.invalid' }],
    ['public', { ...google, email_confirmed_at: undefined }],
    ['public', { ...google, app_metadata: { provider: 'email' }, user_metadata: { provider: 'google' } }],
  ] as const)('denies ineligible identities before any privileged write (%s)', async (mode, user) => {
    vi.stubEnv('DASHBOARD_AUTH_MODE', mode);
    getUser.mockResolvedValue({ data: { user }, error: null });
    expect(await finishDashboardGoogleLogin(session, 'code')).toBe('not-allowed');
    expect(writer).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
  });

  it('does not use unverified identity data on an Auth lookup error', async () => {
    getUser.mockResolvedValue({ data: { user: google }, error: new Error('private details') });
    expect(await finishDashboardGoogleLogin(session, 'code')).toBe('failed');
    expect(writer).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
  });

  it('fails closed without a server credential', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', undefined);
    expect(await finishDashboardGoogleLogin(session, 'code')).toBe('profile-unavailable');
    expect(writer).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
  });

  it('fails closed without exposing a write error', async () => {
    insert.mockResolvedValue({ error: new Error('private details') });
    expect(await finishDashboardGoogleLogin(session, 'code')).toBe('profile-unavailable');
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
  });
});
