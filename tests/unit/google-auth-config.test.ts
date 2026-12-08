import { describe, expect, it } from 'vitest';
import { getAuthConfig, hasSessionCookie } from '@/lib/auth/config';

const env = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
  DASHBOARD_AUTH_ORIGIN: 'https://dashboard.example/',
};

describe('optional web Google auth', () => {
  it('keeps guest mode when the setup is missing', () => {
    expect(getAuthConfig({})).toBeNull();
  });

  it('uses secure server-side cookies for HTTPS and tolerates local development', () => {
    expect(getAuthConfig(env)).toMatchObject({
      siteOrigin: 'https://dashboard.example',
      cookieOptions: { secure: true, httpOnly: true, sameSite: 'lax' },
    });
    expect(getAuthConfig({ ...env, DASHBOARD_AUTH_ORIGIN: 'http://localhost:3000' }))
      .toMatchObject({ cookieOptions: { secure: false } });
  });

  it('requires a configured HTTPS origin outside loopback', () => {
    expect(getAuthConfig({ ...env, DASHBOARD_AUTH_ORIGIN: 'http://dashboard.example' })).toBeNull();
    expect(getAuthConfig({ ...env, DASHBOARD_AUTH_ORIGIN: 'https://dashboard.example/other' })).toBeNull();
  });

  it('distinguishes session cookies from the OAuth verifier', () => {
    expect(hasSessionCookie([{ name: 'sb-example-auth-token.0' }])).toBe(true);
    expect(hasSessionCookie([{ name: 'sb-example-auth-token-code-verifier' }])).toBe(false);
  });
});
