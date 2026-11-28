import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockLookup } = vi.hoisted(() => ({
  mockLookup: vi.fn(),
}));

vi.mock('node:dns/promises', () => ({
  lookup: mockLookup,
  default: { lookup: mockLookup },
}));

import {
  SafeFetchError,
  assertSafeExternalUrl,
  safeFetchText,
} from '@/lib/http/safe-fetch';

describe('SSRF guard & safeFetchText', () => {
  beforeEach(() => {
    mockLookup.mockReset();
    mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
  });

  it('rejects non-HTTPS protocols, credentials, and non-443 ports', async () => {
    const blockedUrls = [
      'http://example.com/data',
      'ftp://example.com/file',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'https://user:pass@example.com/secret',
      'https://user@example.com/secret',
      'https://example.com:8443/api',
      'https://example.com:80/api',
    ];

    for (const url of blockedUrls) {
      await expect(assertSafeExternalUrl(url)).rejects.toMatchObject({
        code: 'SSRF_BLOCKED',
      });
    }
  });

  it('rejects localhost, private, loopback, link-local, metadata, CGNAT, and IPv6 local literals', async () => {
    const blockedLiterals = [
      'https://localhost/admin',
      'https://api.localhost/v1',
      'https://nas.local/info',
      'https://127.0.0.1/',
      'https://127.0.1.1/',
      'https://10.0.0.1/',
      'https://172.16.0.1/',
      'https://172.31.255.255/',
      'https://192.168.1.1/',
      'https://169.254.169.254/latest/meta-data/',
      'https://100.64.0.1/',
      'https://0.0.0.0/',
      'https://[::1]/',
      'https://[fc00::1]/',
      'https://[fd12:3456::1]/',
      'https://[fe80::1]/',
      'https://[::ffff:127.0.0.1]/',
      'https://[::ffff:169.254.169.254]/',
    ];

    for (const url of blockedLiterals) {
      await expect(assertSafeExternalUrl(url)).rejects.toMatchObject({
        code: 'SSRF_BLOCKED',
      });
    }
  });

  it('blocks domains whose DNS resolves to any private or loopback IP', async () => {
    mockLookup.mockResolvedValueOnce([
      { address: '93.184.216.34', family: 4 },
      { address: '10.0.0.5', family: 4 },
    ]);

    await expect(
      assertSafeExternalUrl('https://rebind.example.com/item'),
    ).rejects.toMatchObject({
      code: 'SSRF_BLOCKED',
    });
  });

  it('allows valid HTTPS URLs on port 443 resolving to public IPs', async () => {
    const url = await assertSafeExternalUrl('https://gearvn.com:443/products/vga');
    expect(url.hostname).toBe('gearvn.com');
    expect(url.protocol).toBe('https:');
  });

  it('re-validates redirects and blocks unsafe redirect targets or excessive hops', async () => {
    const unsafeRedirectFetch = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: 'https://169.254.169.254/latest/meta-data' },
      }),
    );

    await expect(
      safeFetchText('https://example.com/start', {
        fetchFn: unsafeRedirectFetch as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });

    const loopFetch = vi.fn().mockImplementation(async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'https://example.com/next' },
      }),
    );

    await expect(
      safeFetchText('https://example.com/loop', {
        fetchFn: loopFetch as typeof fetch,
        maxRedirects: 3,
      }),
    ).rejects.toBeInstanceOf(SafeFetchError);
  });

  it('follows safe redirects up to maxRedirects and returns finalUrl', async () => {
    const redirectThenOk = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: { location: 'https://shop.example.com/product' },
        }),
      )
      .mockResolvedValueOnce(new Response('<html>ok</html>', { status: 200 }));

    const result = await safeFetchText('https://example.com/old', {
      fetchFn: redirectThenOk as typeof fetch,
    });

    expect(result.ok).toBe(true);
    expect(result.finalUrl).toBe('https://shop.example.com/product');
    expect(result.text).toBe('<html>ok</html>');
  });

  it('rejects responses larger than maxBytes during streaming', async () => {
    const bigStream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(600));
        controller.enqueue(new Uint8Array(600));
        controller.close();
      },
    });

    const largeFetch = vi
      .fn()
      .mockResolvedValue(new Response(bigStream, { status: 200 }));

    await expect(
      safeFetchText('https://example.com/huge', {
        fetchFn: largeFetch as typeof fetch,
        maxBytes: 1000,
      }),
    ).rejects.toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });

  it('maps TimeoutError / AbortError to UPSTREAM_TIMEOUT', async () => {
    const timeoutFetch = vi
      .fn()
      .mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    await expect(
      safeFetchText('https://example.com/slow', {
        fetchFn: timeoutFetch as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: 'UPSTREAM_TIMEOUT' });
  });
});
