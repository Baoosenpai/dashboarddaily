import * as fs from 'node:fs';
import * as path from 'node:path';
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
  weatherCache,
} from '@/lib/cache/ttl-cache';
import { parseDashboardImport, serializeDashboardExport } from '@/lib/domain/export-import';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import {
  UpstreamCircuitBreaker,
  resetUpstreamCircuitBreakers,
} from '@/lib/http/circuit-breaker';
import { buildPinnedDnsLookup, safeFetchText } from '@/lib/http/safe-fetch';
import { validateWidgetConfig } from '@/lib/registry/widget-registry';
import { PcPriceRequestSchema } from '@/lib/schemas/api';
import { DashboardAppearanceSchema } from '@/lib/schemas/dashboard';
import { PcPartItemSchema } from '@/lib/schemas/widgets';
import {
  BoundedMemoryRateLimiter,
  enforceApiRateLimit,
  extractClientIp,
  resetApiRateLimiters,
} from '@/lib/security/api-guards';
import {
  hasForbiddenObjectKeys,
  hasValidRasterImageMagicBytes,
  isSafeRasterDataUrl,
  sanitizeScrapedText,
} from '@/lib/security/validators';
import {
  SEED_GOLD_SNAPSHOT,
  parseGoldBrandHtml,
} from '@/lib/scrapers/gold';
import {
  SEED_PETROLIMEX_SNAPSHOT,
  parsePetrolimexHtml,
} from '@/lib/scrapers/petrolimex';
import { parsePcPriceHtml } from '@/lib/scrapers/pc-price';
import { normalizeYahooStockSymbol } from '@/lib/scrapers/stocks';
import {
  DASHBOARD_CORRUPTED_BACKUP_KEY,
  DASHBOARD_STORAGE_KEY,
  localDashboardRepository,
} from '@/lib/storage/local-storage-adapter';
import { proxy } from '@/proxy';

describe('Security hardening verification', () => {
  beforeEach(() => {
    resetApiRateLimiters();
    resetUpstreamCircuitBreakers();
    weatherCache.clear();
    goldCache.clear();
    petrolimexCache.clear();
    stockCache.clear();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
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
    expect(headerRules?.length).toBeGreaterThanOrEqual(3);

    const nonEmbedSource = headerRules?.[0]?.source ?? '';
    expect(nonEmbedSource).toContain('(?!embed');
    const nonEmbedRegex = new RegExp(`^${nonEmbedSource}$`);
    expect(nonEmbedRegex.test('/')).toBe(true);
    expect(nonEmbedRegex.test('/api/gold')).toBe(true);
    expect(nonEmbedRegex.test('/embed')).toBe(false);
    expect(nonEmbedRegex.test('/embed/nested')).toBe(false);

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
    expect(apiHeaders.get('x-frame-options')).toBe('DENY');

    const embedRule = headerRules?.find((r) => r.source === '/embed');
    expect(embedRule).toBeDefined();
    const embedHeaders = new Map(
      embedRule?.headers.map((h) => [h.key.toLowerCase(), h.value]),
    );
    expect(embedHeaders.get('x-frame-options')).toBeUndefined();
    expect(embedHeaders.get('x-content-type-options')).toBe('nosniff');

    const res1 = await proxy(new NextRequest('http://localhost/'));
    const res2 = await proxy(new NextRequest('http://localhost/'));
    const resEmbed = await proxy(new NextRequest('http://localhost/embed'));
    const resEmbeddedOther = await proxy(new NextRequest('http://localhost/embedded-other'));
    const csp1 = res1.headers.get('content-security-policy') ?? '';
    const csp2 = res2.headers.get('content-security-policy') ?? '';
    const cspEmbed = resEmbed.headers.get('content-security-policy') ?? '';
    const cspEmbeddedOther =
      resEmbeddedOther.headers.get('content-security-policy') ?? '';

    expect(csp1).toContain("script-src 'self' 'nonce-");
    expect(csp1).toContain("'strict-dynamic'");
    expect(csp1).toContain('https://www.youtube.com');
    expect(csp1).toContain('https://s.ytimg.com');
    expect(csp1).toContain(
      "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    );
    expect(csp1).toContain('https://i.ytimg.com');
    expect(csp1).not.toContain("'unsafe-eval'");
    expect(csp1).not.toMatch(/\*\s|:\s*\*/);
    expect(csp1).toContain("frame-ancestors 'none'");
    expect(csp1).not.toContain('chrome-extension://*');
    expect(csp1).toContain("object-src 'none'");
    expect(csp1).not.toBe(csp2);

    // /embed allows framing only from same origin or chrome-extension://*, while sibling routes remain locked
    expect(cspEmbed).toContain("frame-ancestors 'self' chrome-extension://*");
    expect(cspEmbed).not.toContain("frame-ancestors 'none'");
    expect(cspEmbeddedOther).toContain("frame-ancestors 'none'");

    // Non-production must omit Strict-Transport-Security
    expect(rootHeaders.get('strict-transport-security')).toBeUndefined();

    // Production must enforce Strict-Transport-Security on COMMON_SECURITY_HEADERS
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const { default: prodNextConfig } = await import('../../next.config');
    const prodHeaderRules = await prodNextConfig.headers?.();
    const prodRootHeaders = new Map(
      prodHeaderRules?.[0]?.headers.map((h) => [h.key.toLowerCase(), h.value]),
    );
    const prodApiHeaders = new Map(
      prodHeaderRules?.[1]?.headers.map((h) => [h.key.toLowerCase(), h.value]),
    );
    const prodEmbedRule = prodHeaderRules?.find((r) => r.source === '/embed');
    const prodEmbedHeaders = new Map(
      prodEmbedRule?.headers.map((h) => [h.key.toLowerCase(), h.value]),
    );
    expect(prodRootHeaders.get('strict-transport-security')).toBe(
      'max-age=31536000; includeSubDomains',
    );
    expect(prodApiHeaders.get('strict-transport-security')).toBe(
      'max-age=31536000; includeSubDomains',
    );
    expect(prodEmbedHeaders.get('strict-transport-security')).toBe(
      'max-age=31536000; includeSubDomains',
    );
    expect(prodEmbedHeaders.get('x-frame-options')).toBeUndefined();
  });

  it('validates Manifest V3 Chrome Extension least-privilege permissions, real PNG icons, and MV3 CSP compliance', () => {
    const extRoot = path.resolve(process.cwd(), 'extension');
    const manifest = JSON.parse(
      fs.readFileSync(path.join(extRoot, 'manifest.json'), 'utf8'),
    ) as {
      manifest_version: number;
      permissions: string[];
      host_permissions?: string[];
      background?: { service_worker?: string };
      side_panel?: { default_path?: string };
      action?: { default_popup?: string };
      icons?: Record<string, string>;
      commands?: Record<string, { suggested_key?: Record<string, string> }>;
    };

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['sidePanel', 'storage']);
    expect(manifest.host_permissions).toEqual(['https://dashboarddaily.vercel.app/*']);
    expect(manifest.action?.default_popup).toBeUndefined();
    expect(manifest.background?.service_worker).toBe('background.js');
    expect(manifest.side_panel?.default_path).toBe('sidepanel.html');
    expect(manifest.commands?._execute_action?.suggested_key).toEqual({
      default: 'Alt+D',
      mac: 'Alt+D',
    });

    for (const expectedSize of [16, 48, 128]) {
      const relPath = manifest.icons?.[String(expectedSize)];
      expect(relPath).toBeTruthy();
      const buf = fs.readFileSync(path.join(extRoot, relPath!));
      expect(buf.subarray(0, 8)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      );
      expect(buf.readUInt32BE(16)).toBe(expectedSize);
      expect(buf.readUInt32BE(20)).toBe(expectedSize);
    }

    const backgroundJs = fs.readFileSync(path.join(extRoot, 'background.js'), 'utf8');
    expect(backgroundJs).toContain('openPanelOnActionClick: true');
    expect(backgroundJs).not.toContain('openPanelOnActionIconClick');

    const sidepanelJs = fs.readFileSync(path.join(extRoot, 'sidepanel.js'), 'utf8');
    expect(sidepanelJs).toContain('event.origin !== expectedOrigin');
    expect(sidepanelJs).toContain('HUD_STORAGE_GET');
    expect(sidepanelJs).toContain('HUD_STORAGE_SET');
    expect(sidepanelJs).toContain('HUD_STORAGE_REMOVE');

    const sidepanelHtml = fs.readFileSync(
      path.join(extRoot, 'sidepanel.html'),
      'utf8',
    );
    expect(sidepanelHtml).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
    expect(sidepanelHtml).not.toMatch(/\son[a-z]+\s*=/i);
    expect(sidepanelHtml).not.toContain('allow="clipboard-write"');
    expect(sidepanelHtml).toContain(
      'sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"',
    );
    expect(sidepanelHtml).toContain('config.js');
    expect(sidepanelHtml).toContain('sidepanel.js');
  });

  it('extracts client IP safely based on VERCEL and TRUST_PROXY, falls back to subnet + UA hash, and audits safely', () => {
    const spoofedReq = new NextRequest('http://localhost/api/gold', {
      headers: {
        'x-vercel-forwarded-for': '198.51.100.10',
        'cf-connecting-ip': '198.51.100.20',
        'x-real-ip': '198.51.100.30',
        'x-forwarded-for': '198.51.100.40, 10.0.0.1',
        'user-agent': 'Mozilla/5.0 VitestBrowser/1.0',
      },
    });

    // Without VERCEL=1 or TRUST_PROXY=true, produce semi-anonymous /24 subnet + ua hash (never full IP or shared bare 'local')
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('TRUST_PROXY', '');
    const fallbackWithIp = extractClientIp(spoofedReq);
    expect(fallbackWithIp).toMatch(/^subnet:198\.51\.100\.0\/24:ua_[a-f0-9]{8}$/);

    // IPv6 fallback masks to /48 + ua hash
    const ipv6FallbackReq = new NextRequest('http://localhost/api/gold', {
      headers: {
        'x-forwarded-for': '2001:db8:85a3:9999::42',
        'user-agent': 'Mozilla/5.0 VitestBrowser/1.0',
      },
    });
    expect(extractClientIp(ipv6FallbackReq)).toMatch(
      /^subnet:2001:db8:85a3::\/48:ua_[a-f0-9]{8}$/,
    );

    // Local requests without proxy IP headers distinguish clients by User-Agent hash
    const localReqA = new NextRequest('http://localhost/api/gold', {
      headers: { 'user-agent': 'AgentA/1.0' },
    });
    const localReqB = new NextRequest('http://localhost/api/gold', {
      headers: { 'user-agent': 'AgentB/2.0' },
    });
    const localKeyA = extractClientIp(localReqA);
    const localKeyB = extractClientIp(localReqB);
    expect(localKeyA).toMatch(/^local:ua_[a-f0-9]{8}$/);
    expect(localKeyB).toMatch(/^local:ua_[a-f0-9]{8}$/);
    expect(localKeyA).not.toBe('local');
    expect(localKeyA).not.toBe(localKeyB);

    // On Vercel (VERCEL=1), trust x-vercel-forwarded-for exclusively over unverified headers
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('TRUST_PROXY', 'false');
    expect(extractClientIp(spoofedReq)).toBe('198.51.100.10');

    const forwardedOnlyReq = new NextRequest('http://localhost/api/gold', {
      headers: {
        'x-forwarded-for': '203.0.113.99',
        'user-agent': 'Mozilla/5.0',
      },
    });
    expect(extractClientIp(forwardedOnlyReq)).toMatch(
      /^subnet:203\.0\.113\.0\/24:ua_[a-f0-9]{8}$/,
    );

    // When TRUST_PROXY=true (outside Vercel), trust proxy chain headers in priority order
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('TRUST_PROXY', 'true');
    expect(extractClientIp(spoofedReq)).toBe('198.51.100.20');
    expect(extractClientIp(forwardedOnlyReq)).toBe('203.0.113.99');

    const realIpReq = new NextRequest('http://localhost/api/gold', {
      headers: {
        'x-real-ip': '203.0.113.88',
        'x-forwarded-for': '203.0.113.99',
      },
    });
    expect(extractClientIp(realIpReq)).toBe('203.0.113.88');

    // ENABLE_IP_AUDIT_LOG masks IP to /24 and never logs full IP, cookies, or auth tokens
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('ENABLE_IP_AUDIT_LOG', 'true');
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const sensitiveReq = new NextRequest('http://localhost/api/gold', {
      headers: {
        'x-vercel-forwarded-for': '198.51.100.42',
        cookie: 'session=super-secret-cookie-value',
        authorization: 'Bearer secret-jwt-token',
      },
    });
    expect(enforceApiRateLimit(sensitiveReq, 'gold')).toBeNull();
    expect(infoSpy).toHaveBeenCalledTimes(1);
    const loggedPayload = JSON.stringify(infoSpy.mock.calls[0]);
    expect(loggedPayload).toContain('[ip-audit]');
    expect(loggedPayload).toContain('198.51.100.0/24');
    expect(loggedPayload).not.toContain('198.51.100.42');
    expect(loggedPayload).not.toContain('super-secret-cookie-value');
    expect(loggedPayload).not.toContain('secret-jwt-token');
  });

  it('validates PNG, JPEG, and WebP magic bytes + Data URLs strictly (rejecting GIF, AVIF, and SVG)', () => {
    // Valid headers (PNG, JPEG, WebP only)
    expect(
      hasValidRasterImageMagicBytes(
        Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]),
      ),
    ).toBe(true); // PNG
    expect(
      hasValidRasterImageMagicBytes(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])),
    ).toBe(true); // JPEG
    expect(
      hasValidRasterImageMagicBytes(
        Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe(true); // WebP

    // Disallowed formats (GIF, AVIF, SVG) & spoofed headers
    expect(
      hasValidRasterImageMagicBytes(Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])),
    ).toBe(false); // GIF89a
    expect(
      hasValidRasterImageMagicBytes(Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x37, 0x61])),
    ).toBe(false); // GIF87a
    expect(
      hasValidRasterImageMagicBytes(
        Uint8Array.from([0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]),
      ),
    ).toBe(false); // AVIF
    expect(
      hasValidRasterImageMagicBytes(new TextEncoder().encode('<svg onload=x>')),
    ).toBe(false);
    expect(
      hasValidRasterImageMagicBytes(new TextEncoder().encode('%PDF-1.7\n...')),
    ).toBe(false);
    expect(
      hasValidRasterImageMagicBytes(
        Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]),
      ),
    ).toBe(false); // AVI RIFF
    expect(
      hasValidRasterImageMagicBytes(
        Uint8Array.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
      ),
    ).toBe(false); // MP4 isom
    expect(hasValidRasterImageMagicBytes(Uint8Array.from([0xff, 0xd8]))).toBe(false);

    // Data URL allowlist rejects gif, avif, svg+xml
    expect(isSafeRasterDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeRasterDataUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
    expect(isSafeRasterDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQ')).toBe(true);
    expect(isSafeRasterDataUrl('data:image/gif;base64,R0lGODlh')).toBe(false);
    expect(isSafeRasterDataUrl('data:image/avif;base64,AAAAIGZ0eXBhdmlm')).toBe(false);
    expect(isSafeRasterDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
  });

  it('enforces 60s refresh cooldown on /api/weather?refresh=1', async () => {
    const now = Date.now();
    weatherCache.set(
      '21.03,105.85,days=5',
      {
        latitude: 21.03,
        longitude: 105.85,
        timezone: 'Asia/Ho_Chi_Minh',
        current: {
          temperature: 26,
          apparentTemperature: 28,
          humidity: 72,
          windSpeed: 10,
          weatherCode: 2,
          observedAt: '2026-12-04T09:00',
        },
        daily: [
          {
            date: '2026-12-04',
            weatherCode: 2,
            tempMax: 28,
            tempMin: 21,
            precipitationProbabilityMax: 15,
          },
        ],
      },
      { now },
    );

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const res = await getWeather(
      new NextRequest('http://localhost/api/weather?lat=21.03&lon=105.85&refresh=1'),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('cache');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('blocks SSRF/traversal characters in stock symbols via allowlist and /api/stocks returns 400', async () => {
    const invalidSymbols = [
      '../etc/passwd',
      'https://evil.com/FPT',
      'http://127.0.0.1/FPT',
      'FPT?foo=bar',
      'FPT#frag',
      'FPT@evil',
      'FPT VCB',
      'A',
      'TOOLONGSYMBOL',
    ];

    for (const bad of invalidSymbols) {
      expect(() => normalizeYahooStockSymbol(bad)).toThrow();
      const res = await getStocks(
        new NextRequest(
          `http://localhost/api/stocks?symbols=${encodeURIComponent(bad)}`,
        ),
      );
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe('VALIDATION_ERROR');
    }

    // Valid allowlisted symbols continue to normalize cleanly
    expect(normalizeYahooStockSymbol('fpt')).toEqual({
      displaySymbol: 'FPT',
      yahooSymbol: 'FPT.VN',
    });
    expect(normalizeYahooStockSymbol('^vnindex')).toEqual({
      displaySymbol: '^VNINDEX',
      yahooSymbol: '^VNINDEX.VN',
    });
  });

  it('opens circuit breaker after 5 consecutive failures, returns cached/fallback with circuitOpen: true, and recovers via HALF_OPEN', async () => {
    let fakeNow = 1_700_000_000_000;
    const breaker = new UpstreamCircuitBreaker({
      failureThreshold: 5,
      failureWindowMs: 5 * 60_000,
      openDurationMs: 10 * 60_000,
      now: () => fakeNow,
    });

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    for (let i = 0; i < 4; i += 1) {
      expect(breaker.recordFailure('test-upstream')).toBe('CLOSED');
      expect(breaker.canRequest('test-upstream').allowed).toBe(true);
    }
    expect(breaker.recordFailure('test-upstream')).toBe('OPEN');
    expect(breaker.getState('test-upstream')).toBe('OPEN');
    expect(breaker.canRequest('test-upstream')).toMatchObject({
      allowed: false,
      state: 'OPEN',
    });
    expect(warnSpy).toHaveBeenCalled();

    // Advance 10 minutes -> HALF_OPEN allows 1 recovery probe
    fakeNow += 10 * 60_000;
    expect(breaker.getState('test-upstream')).toBe('HALF_OPEN');
    expect(breaker.canRequest('test-upstream')).toMatchObject({
      allowed: true,
      state: 'HALF_OPEN',
    });
    expect(breaker.canRequest('test-upstream').allowed).toBe(false); // Concurrent extra calls blocked while probe runs

    // Probe failure re-opens circuit; another 10 min + success closes it
    expect(breaker.recordFailure('test-upstream')).toBe('OPEN');
    fakeNow += 10 * 60_000;
    expect(breaker.canRequest('test-upstream')).toMatchObject({
      allowed: true,
      state: 'HALF_OPEN',
    });
    breaker.recordSuccess('test-upstream');
    expect(breaker.getState('test-upstream')).toBe('CLOSED');
    expect(breaker.canRequest('test-upstream').allowed).toBe(true);

    // End-to-end check on /api/petrolimex: 5 failures open circuit; 6th request skips fetch and returns circuitOpen: true
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Upstream down'));

    for (let i = 0; i < 5; i += 1) {
      const res = await getPetrolimex(
        new NextRequest('http://localhost/api/petrolimex', {
          headers: { 'user-agent': `cb-probe-${i}` },
        }),
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.source).toBe('seed-fallback');
      expect(body.circuitOpen).toBeUndefined();
    }

    const callsBeforeOpen = fetchSpy.mock.calls.length;
    const circuitOpenRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex', {
        headers: { 'user-agent': 'cb-probe-open' },
      }),
    );
    expect(circuitOpenRes.status).toBe(200);
    const circuitOpenBody = await circuitOpenRes.json();
    expect(circuitOpenBody.source).toBe('seed-fallback');
    expect(circuitOpenBody.stale).toBe(true);
    expect(circuitOpenBody.circuitOpen).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(callsBeforeOpen);
  });

  it('sanitizes HTML tags and control characters from scraped upstream text', () => {
    const cleaned = sanitizeScrapedText(
      'Xăng <script>alert(1)</script><img src=x onerror=alert(1)> RON   95\u0000\u0007',
      180,
    );
    expect(cleaned).toBe('Xăng alert(1) RON 95');
    expect(cleaned).not.toContain('<');
    expect(cleaned).not.toContain('>');
    expect(cleaned).not.toMatch(/[\u0000-\u001F\u007F]/);

    // Parser defense-in-depth against decoded HTML entities (&lt;script&gt; / &lt;img&gt;)
    const injectedPetrolHtml = `
      <html><body>
        <table>
          <thead><tr><th>Mặt hàng</th><th>Vùng 1</th><th>Vùng 2</th></tr></thead>
          <tbody>
            <tr><td>Xăng E10 &lt;script&gt;xss()&lt;/script&gt; RON 95-V</td><td>21.350</td><td>21.770</td></tr>
          </tbody>
        </table>
      </body></html>
    `;
    const petrolParsed = parsePetrolimexHtml(injectedPetrolHtml);
    expect(petrolParsed.items[0]?.name).toBe('Xăng E10 xss() RON 95-V');
    expect(petrolParsed.items[0]?.name).not.toContain('<');

    const injectedGoldHtml = `
      <html><body>
        <table>
          <thead><tr><th>Loại vàng</th><th>Mua vào</th><th>Bán ra</th></tr></thead>
          <tbody>
            <tr><td>SJC &lt;img onerror=alert(1)&gt; 1L</td><td>12.800.000</td><td>13.100.000</td></tr>
          </tbody>
        </table>
      </body></html>
    `;
    const goldParsed = parseGoldBrandHtml(injectedGoldHtml, 'sjc');
    expect(goldParsed.items[0]?.name).toBe('SJC 1L');
    expect(goldParsed.items[0]?.name).not.toContain('<');

    const injectedPcHtml = `
      <html><body>
        <h1>RAM DDR5 &lt;script&gt;pwn()&lt;/script&gt; 32GB</h1>
        <div class="pro-price">3.290.000₫</div>
      </body></html>
    `;
    const pcParsed = parsePcPriceHtml(injectedPcHtml, 'https://gearvn.com/products/ram');
    expect(pcParsed.productTitle).toBe('RAM DDR5 pwn() 32GB');
    expect(pcParsed.productTitle).not.toContain('<');
  });

  it('hardens supabase/schema.sql with size constraint, search_path lock, and authenticated RLS policies', () => {
    const schemaSql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/schema.sql'),
      'utf8',
    );
    expect(schemaSql).toContain('check (pg_column_size(document) <= 524288)');
    expect(schemaSql).toContain("set search_path = ''");
    expect(schemaSql.match(/\bto authenticated\b/g)).toHaveLength(4);
  });
});
