import { EventEmitter } from 'node:events';
import type * as https from 'node:https';
import { PassThrough } from 'node:stream';
import * as zlib from 'node:zlib';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../../next.config';
import { GET as getGold } from '@/app/api/gold/route';
import { POST as postPcPrice } from '@/app/api/pc-price/route';
import { GET as getPetrolimex } from '@/app/api/petrolimex/route';
import { GET as getStocks } from '@/app/api/stocks/route';
import { GET as getWeather } from '@/app/api/weather/route';
import {
  goldCache,
  petrolimexCache,
  stockCache,
} from '@/lib/cache/ttl-cache';
import { parseDashboardImport, serializeDashboardExport } from '@/lib/domain/export-import';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { buildPinnedDnsLookup, safeFetchText } from '@/lib/http/safe-fetch';
import { validateWidgetConfig } from '@/lib/registry/widget-registry';
import { PcPriceRequestSchema } from '@/lib/schemas/api';
import { DashboardAppearanceSchema } from '@/lib/schemas/dashboard';
import { PcPartItemSchema } from '@/lib/schemas/widgets';
import {
  BoundedMemoryRateLimiter,
  resetApiRateLimiters,
} from '@/lib/security/api-guards';
import { hasForbiddenObjectKeys } from '@/lib/security/validators';
import {
  SEED_GOLD_SNAPSHOT,
} from '@/lib/scrapers/gold';
import { SEED_PETROLIMEX_SNAPSHOT } from '@/lib/scrapers/petrolimex';
import {
  DASHBOARD_CORRUPTED_BACKUP_KEY,
  DASHBOARD_STORAGE_KEY,
  localDashboardRepository,
} from '@/lib/storage/local-storage-adapter';
import { proxy } from '@/proxy';

describe('Security hardening verification', () => {
  beforeEach(() => {
    resetApiRateLimiters();
    goldCache.clear();
    petrolimexCache.clear();
    stockCache.clear();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects non-HTTPS schemes (javascript:, data:, http:, file:) in URL schemas', () => {
    const unsafeUrls = [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://gearvn.com/products/gpu',
      'file:///etc/passwd',
      ' https://gearvn.com/products/gpu',
    ];

    for (const url of unsafeUrls) {
      expect(
        PcPartItemSchema.safeParse({ id: 'p1', name: 'GPU', url }).success,
      ).toBe(false);
      expect(PcPriceRequestSchema.safeParse({ url }).success).toBe(false);
    }

    expect(
      PcPartItemSchema.safeParse({
        id: 'p1',
        name: 'GPU',
        url: 'https://gearvn.com/products/gpu',
      }).success,
    ).toBe(true);
  });

  it('rejects unsafe customWallpaperDataUrl values in schema and JSON import', () => {
    const unsafeWallpapers = [
      'https://attacker.example/pixel.png',
      'http://192.168.1.1/trigger',
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'data:text/html;base64,PGgxPmg8L2gxPg==',
      'javascript:alert(1)',
    ];

    for (const candidate of unsafeWallpapers) {
      expect(
        DashboardAppearanceSchema.safeParse({
          customWallpaperDataUrl: candidate,
        }).success,
      ).toBe(false);
    }

    expect(
      DashboardAppearanceSchema.safeParse({
        customWallpaperDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      }).success,
    ).toBe(true);

    const doc = createDashboardFromTemplate('it-life');
    const tamperedJson = JSON.stringify({
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      app: 'vn-life-dashboard',
      document: {
        ...doc,
        appearance: {
          ...doc.appearance,
          customWallpaperDataUrl: 'https://attacker.example/beacon.png',
        },
      },
    });

    const importRes = parseDashboardImport(tamperedJson, validateWidgetConfig);
    expect(importRes.ok).toBe(false);
  });

  it('blocks prototype pollution keys (__proto__, constructor, prototype) and non-own layout ids', () => {
    const doc = createDashboardFromTemplate('student-study');

    const withProtoRaw = `{"schemaVersion":1,"id":"x","name":"x","updatedAt":"2026-11-29T00:00:00Z","layouts":{"lg":[],"md":[],"sm":[],"xs":[],"xxs":[]},"widgets":{"__proto__":{"instanceId":"__proto__","type":"gold-price","config":{}}}}`;
    expect(hasForbiddenObjectKeys(JSON.parse(withProtoRaw))).toBe(true);
    expect(parseDashboardImport(withProtoRaw, validateWidgetConfig).ok).toBe(false);

    const withNestedConstructor = JSON.stringify({
      ...doc,
      widgets: {
        ...doc.widgets,
        'w-1': {
          instanceId: 'w-1',
          type: 'gold-price',
          config: { selectedBrand: 'all', constructor: { polluted: true } },
        },
      },
    });
    expect(parseDashboardImport(withNestedConstructor, validateWidgetConfig).ok).toBe(
      false,
    );

    // Non-own prototype key in layouts.lg (e.g. "toString") must be dropped with warning
    const tamperedLayoutDoc = createDashboardFromTemplate('student-study');
    tamperedLayoutDoc.layouts.lg.push({ i: 'toString', x: 0, y: 0, w: 3, h: 3 });
    const imported = parseDashboardImport(
      serializeDashboardExport(tamperedLayoutDoc),
      validateWidgetConfig,
    );
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(
        imported.document.layouts.lg.some((entry) => entry.i === 'toString'),
      ).toBe(false);
      expect(imported.warnings.length).toBeGreaterThan(0);
    }
  });

  it('recovers cleanly when localStorage contains prototype-polluting keys', async () => {
    const rawWithProto = `{"schemaVersion":1,"id":"evil","name":"evil","updatedAt":"2026-11-29T00:00:00Z","layouts":{"lg":[],"md":[],"sm":[],"xs":[],"xxs":[]},"widgets":{},"__proto__":{"admin":true}}`;
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, rawWithProto);

    const loaded = await localDashboardRepository.loadDocument();
    expect(loaded.recoveredFromCorruption).toBe(true);
    expect(
      window.localStorage.getItem(DASHBOARD_CORRUPTED_BACKUP_KEY),
    ).toBe(rawWithProto);
  });

  it('enforces bounded rate limiting and returns 429 + Retry-After on abuse', async () => {
    const limiter = new BoundedMemoryRateLimiter({
      maxEntries: 2,
      limit: 2,
      windowMs: 60_000,
    });
    expect(limiter.check('ip-a', 1000).allowed).toBe(true);
    expect(limiter.check('ip-a', 1001).allowed).toBe(true);
    expect(limiter.check('ip-a', 1002).allowed).toBe(false);
    // Max entries eviction keeps cache bounded
    expect(limiter.check('ip-b', 1003).allowed).toBe(true);
    expect(limiter.check('ip-c', 1004).allowed).toBe(true);

    // Abuse POST /api/pc-price from one IP beyond 15/min limit
    for (let i = 0; i < 15; i += 1) {
      const res = await postPcPrice(
        new NextRequest('http://localhost/api/pc-price', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': '203.0.113.50',
          },
          body: JSON.stringify({ url: 'invalid' }),
        }),
      );
      expect(res.status).toBe(400);
    }

    const blockedRes = await postPcPrice(
      new NextRequest('http://localhost/api/pc-price', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '203.0.113.50',
        },
        body: JSON.stringify({ url: 'https://gearvn.com/products/gpu' }),
      }),
    );
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get('retry-after')).toBeTruthy();
    expect(await blockedRes.json()).toMatchObject({
      error: { code: 'RATE_LIMITED' },
    });
  });

  it('throttles ?refresh=1 force-refresh bypasses globally across IPs within cooldown', async () => {
    const now = Date.now();
    goldCache.set('gold:latest', SEED_GOLD_SNAPSHOT, { now });
    petrolimexCache.set('petrolimex:latest', SEED_PETROLIMEX_SNAPSHOT, { now });
    stockCache.set(
      'FPT.VN',
      {
        symbol: 'FPT',
        yahooSymbol: 'FPT.VN',
        shortName: 'FPT Corp',
        currency: 'VND',
        price: 135000,
        previousClose: 133000,
        change: 2000,
        changePercent: 1.5,
      },
      { now },
    );

    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const goldRes = await getGold(
      new NextRequest('http://localhost/api/gold?refresh=1', {
        headers: { 'x-forwarded-for': '198.51.100.77' },
      }),
    );
    expect(goldRes.status).toBe(200);
    expect((await goldRes.json()).source).toBe('cache');

    const petrolRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex?refresh=1', {
        headers: { 'x-forwarded-for': '198.51.100.78' },
      }),
    );
    expect(petrolRes.status).toBe(200);
    expect((await petrolRes.json()).source).toBe('cache');

    const stockRes = await getStocks(
      new NextRequest('http://localhost/api/stocks?symbols=FPT&refresh=1', {
        headers: { 'x-forwarded-for': '198.51.100.79' },
      }),
    );
    expect(stockRes.status).toBe(200);
    expect((await stockRes.json()).source).toBe('cache');

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects oversized POST /api/pc-price payloads (413) and redacts Zod details across API errors', async () => {
    const hugeBody = JSON.stringify({
      url: 'https://gearvn.com/item',
      padding: 'a'.repeat(17 * 1024),
    });

    const tooLargeReq = new NextRequest('http://localhost/api/pc-price', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: hugeBody,
    });
    const tooLargeRes = await postPcPrice(tooLargeReq);
    expect(tooLargeRes.status).toBe(413);
    expect((await tooLargeRes.json()).error.code).toBe('PAYLOAD_TOO_LARGE');

    const pcBadRes = await postPcPrice(
      new NextRequest('http://localhost/api/pc-price', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: 'javascript:alert(1)' }),
      }),
    );
    const pcBadJson = await pcBadRes.json();
    expect(pcBadRes.status).toBe(400);
    expect(pcBadJson.error.details).toBeUndefined();

    const weatherBadRes = await getWeather(
      new NextRequest('http://localhost/api/weather?lat=999&lon=105'),
    );
    const weatherBadJson = await weatherBadRes.json();
    expect(weatherBadRes.status).toBe(400);
    expect(weatherBadJson.error.details).toBeUndefined();

    const stocksBadRes = await getStocks(
      new NextRequest('http://localhost/api/stocks?symbols=A,B,C,D'),
    );
    const stocksBadJson = await stocksBadRes.json();
    expect(stocksBadRes.status).toBe(400);
    expect(stocksBadJson.error.details).toBeUndefined();
  });

  it('pins validated DNS IPs and enforces maxBytes on compressed streams in safeFetchText', async () => {
    const lookupFn = buildPinnedDnsLookup([
      { address: '93.184.216.34', family: 4 },
    ]);

    const singleResult = await new Promise<{ address: string; family?: number }>(
      (resolve) => {
        lookupFn('rebind.example', { family: 4 }, (_err, address, family) => {
          resolve({ address: String(address), family });
        });
      },
    );
    expect(singleResult).toEqual({ address: '93.184.216.34', family: 4 });

    const allResult = await new Promise<Array<{ address: string; family: number }>>(
      (resolve) => {
        lookupFn('rebind.example', { all: true }, (_err, addrs) => {
          resolve(addrs as unknown as Array<{ address: string; family: number }>);
        });
      },
    );
    expect(allResult).toEqual([{ address: '93.184.216.34', family: 4 }]);

    // Verify safeFetchText resolves DNS only once and rejects gzip bomb > maxBytes
    const dnsMock = vi
      .fn()
      .mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }])
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);

    const compressedBomb = zlib.gzipSync(Buffer.alloc(4096, 'A'));
    const mockHttpsRequest = vi.fn((options, callback) => {
      const req = new EventEmitter() as EventEmitter & { end: () => void };
      req.end = () => {
        // Trigger pinned lookup passed to https.request and confirm it returns pinned IP
        (options.lookup as typeof lookupFn)(
          'rebind.example',
          { all: true },
          (_err, addrs) => {
            expect(addrs).toEqual([{ address: '93.184.216.34', family: 4 }]);
          },
        );
        const resStream = new PassThrough() as PassThrough & {
          statusCode: number;
          headers: Record<string, string>;
          complete: boolean;
        };
        resStream.statusCode = 200;
        resStream.headers = { 'content-encoding': 'gzip' };
        resStream.complete = false;
        callback(resStream);
        resStream.end(compressedBomb);
        resStream.complete = true;
      };
      return req;
    });

    await expect(
      safeFetchText('https://rebind.example/bomb', {
        lookup: dnsMock,
        maxBytes: 1024,
        httpsRequestFn: mockHttpsRequest as unknown as typeof https.request,
      }),
    ).rejects.toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });

    expect(dnsMock).toHaveBeenCalledTimes(1);
  });

  it('configures HTTP security headers and unique CSP script nonces', async () => {
    const headerRules = await nextConfig.headers?.();
    expect(headerRules?.length).toBeGreaterThanOrEqual(2);

    const rootHeaders = new Map(
      headerRules?.[0]?.headers.map((h) => [h.key.toLowerCase(), h.value]),
    );
    expect(rootHeaders.get('x-content-type-options')).toBe('nosniff');
    expect(rootHeaders.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(rootHeaders.get('x-frame-options')).toBe('DENY');
    expect(rootHeaders.get('permissions-policy')).toContain('camera=()');

    const apiHeaders = new Map(
      headerRules?.[1]?.headers.map((h) => [h.key.toLowerCase(), h.value]),
    );
    expect(apiHeaders.get('content-security-policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );

    const res1 = proxy(new NextRequest('http://localhost/'));
    const res2 = proxy(new NextRequest('http://localhost/'));
    const csp1 = res1.headers.get('content-security-policy') ?? '';
    const csp2 = res2.headers.get('content-security-policy') ?? '';

    expect(csp1).toContain("script-src 'self' 'nonce-");
    expect(csp1).toContain("'strict-dynamic'");
    expect(csp1).toContain("frame-ancestors 'none'");
    expect(csp1).toContain("object-src 'none'");
    expect(csp1).not.toBe(csp2);
  });
});
