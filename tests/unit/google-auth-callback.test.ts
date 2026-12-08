import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/auth/callback/route';

const { createAuth, exchange, ensure } = vi.hoisted(() => ({
  createAuth: vi.fn(),
  exchange: vi.fn(),
  ensure: vi.fn(),
}));
vi.mock('@/lib/auth/server', () => ({ createDashboardAuth: createAuth }));
vi.mock('@/lib/auth/profile-writer', () => ({ provisionDashboardProfile: ensure }));

describe('Google auth callback', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    ensure.mockResolvedValue('success');
    createAuth.mockResolvedValue({
      client: { auth: { exchangeCodeForSession: exchange } },
      config: { siteOrigin: 'https://dashboard.example' },
    });
  });

  it('exchanges the code and returns to the configured dashboard without caching', async () => {
    exchange.mockResolvedValue({ error: null });
    const res = await GET(new Request('https://dashboard.example/auth/callback?code=sample'));
    expect(exchange).toHaveBeenCalledExactlyOnceWith('sample');
    expect(res.headers.get('location')).toBe('https://dashboard.example/');
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('returns to guest mode when the sign-in is cancelled', async () => {
    const res = await GET(new Request('https://dashboard.example/auth/callback?error=access_denied'));
    expect(exchange).not.toHaveBeenCalled();
    expect(res.headers.get('location')).toBe('https://dashboard.example/?auth=failed');
  });

  it('keeps OAuth errors private', async () => {
    exchange.mockResolvedValue({ error: new Error('private detail') });
    const res = await GET(new Request('https://dashboard.example/auth/callback?code=sample'));
    expect(res.headers.get('location')).toBe('https://dashboard.example/?auth=failed');
  });
});
