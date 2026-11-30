import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { lookupMock } = vi.hoisted(() => ({
  lookupMock: vi.fn(),
}));

vi.mock('node:dns/promises', () => ({
  default: { lookup: lookupMock },
  lookup: lookupMock,
}));

import { GET as getPcPriceHealth } from '@/app/api/pc-price/health/route';
import { GET as getPcPriceSearch } from '@/app/api/pc-price/search/route';
import { pcSearchCache } from '@/lib/cache/ttl-cache';
import {
  ALL_PC_SEARCH_SOURCE_IDS,
  isAllowedPcSearchHost,
  parseShopSearchHtml,
  parseVndSearchPrice,
  probeAllPcSources,
  scoreModelMatch,
  searchPcModelPrices,
} from '@/lib/scrapers/pc-search';
import { resetApiRateLimiters } from '@/lib/security/api-guards';

function makeHuraHtml(
  href: string,
  title: string,
  priceText: string,
  oldPriceText = '1.990.000 đ',
): string {
  return `
    <html><body>
      <div class="p-item">
        <a class="p-name" href="${href}">${title}</a>
        <del class="old-price">${oldPriceText}</del>
        <span class="p-price">${priceText}</span>
      </div>
    </body></html>
  `;
}

const ANPHAT_HTML = `
  <html><body>
    <div class="p-item">
      <a class="p-name" href="/ram-kingston-fury-beast-32gb-ddr5.html">RAM Kingston Fury Beast 32GB (2x16GB) DDR5 5600MHz</a>
      <span class="p-price">2.590.000 đ</span>
    </div>
    <div class="p-item">
      <a class="p-name" href="https://www.anphatpc.com.vn/ram-kingston-fury-beast-16gb-ddr5.html">RAM Kingston Fury Beast 16GB DDR5 5600MHz KF556C40BB-16</a>
      <span class="p-price">1.350.000 đ</span>
    </div>
  </body></html>
`;

const PHUCANH_HTML = makeHuraHtml(
  '/ram-kingston-fury-beast-16gb-ddr5-5600.html',
  'RAM Kingston Fury Beast 16GB DDR5 5600MHz',
  '1.310.000 đ',
);

const NGUYENCONG_HTML = makeHuraHtml(
  '/ram-kingston-fury-beast-16gb-ddr5',
  'RAM Kingston Fury Beast 16GB DDR5 5600MHz',
  '1.330.000 đ',
);

const HACOM_HTML = `
  <html><body>
    <div class="p-item">
      <a class="p-name" href="/ram-kingston-fury-beast-16gb-ddr5-hacom">RAM Kingston Fury Beast 16GB DDR5 5600MHz</a>
      <s class="price-old">1.650.000 đ</s>
      <span class="gia-km">1.280.000 đ</span>
    </div>
  </body></html>
`;

const TNC_ARTICLE_FALLBACK_HTML = `
  <html><body>
    <section class="grid">
      <article>
        <a href="/ram-kingston-fury-beast-16gb-ddr5">RAM Kingston Fury Beast 16GB DDR5 5600MHz</a>
        <strong>1.340.000 đ</strong>
      </article>
    </section>
  </body></html>
`;

const KCCSHOP_HTML = makeHuraHtml(
  '/ram-kingston-fury-beast-16gb-ddr5-kcc',
  'RAM Kingston Fury Beast 16GB DDR5 5600MHz',
  '1.270.000 đ',
);

const HOANGHA_HTML = `
  <html><body>
    <div class="p-item">
      <a class="p-name" href="/ram-kingston-fury-beast-16gb-ddr4-3200">RAM Kingston Fury Beast 16GB DDR4 3200MHz</a>
      <span class="p-price">950.000 đ</span>
    </div>
    <div class="p-item">
      <a class="p-name" href="/pc-gaming-rtx-4060-kingston-fury-beast-16gb-ddr5">PC Gaming RTX 4060 Kingston Fury Beast 16GB DDR5</a>
      <span class="p-price">19.990.000 đ</span>
    </div>
    <div class="p-item">
      <a class="p-name" href="/ram-kingston-fury-beast-16gb-ddr5-5600">RAM Kingston Fury Beast 16GB (1x16GB) DDR5 5600MHz</a>
      <del class="old-price">1.690.000 đ</del>
      <span class="p-price">1.290.000 đ</span>
    </div>
  </body></html>
`;

const MEMORYZONE_HTML = `
  <html><body>
    <div class="item_product_main">
      <h3 class="product-name"><a href="/ram-kingston-fury-beast-16gb-ddr5">RAM Desktop Kingston Fury Beast 16GB DDR5</a></h3>
      <div class="price-box">
        <span class="old-price">1.490.000₫</span>
        <span class="special-price"><span class="price">1.320.000₫</span></span>
      </div>
    </div>
  </body></html>
`;

const GEARVN_HTML = `
  <html><body>
    <div class="proloop">
      <h3 class="proloop-name"><a href="/products/ram-kingston-fury-beast-16gb-ddr5-5600mhz">RAM Kingston Fury Beast 16GB DDR5 5600MHz</a></h3>
      <span class="proloop-price--compare">1.550.000₫</span>
      <span class="proloop-price--highlight">1.390.000₫</span>
    </div>
  </body></html>
`;

describe('PC price model search 9-shop pool, diagnostics probe & API', () => {
  beforeEach(() => {
    pcSearchCache.clear();
    resetApiRateLimiters();
    lookupMock.mockResolvedValue([{ address: '104.26.10.228', family: 4 }]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('disambiguates exact component models and disqualifies mismatched kits, generations, tiers, and PC bundles', () => {
    expect(
      scoreModelMatch(
        'Kingston Fury Beast 16GB DDR5',
        'RAM Kingston Fury Beast 16GB DDR5 5600MHz',
      ),
    ).toBeGreaterThan(0);

    expect(
      scoreModelMatch(
        'Kingston Fury Beast 16GB DDR5',
        'RAM Kingston Fury Beast 16GB DDR4 3200MHz',
      ),
    ).toBe(-1);

    expect(
      scoreModelMatch(
        'Kingston Fury Beast 16GB DDR5',
        'RAM Kingston Fury Beast 32GB (2x16GB) DDR5 5600MHz',
      ),
    ).toBe(-1);

    expect(
      scoreModelMatch('RTX 4060 8GB', 'VGA ASUS Dual GeForce RTX 4060 8GB OC'),
    ).toBeGreaterThan(0);

    expect(
      scoreModelMatch('RTX 4060 8GB', 'VGA ASUS Dual GeForce RTX 4060 Ti 8GB'),
    ).toBe(-1);

    expect(
      scoreModelMatch(
        'RTX 4060 8GB',
        'PC Gaming Assassin i5 12400F / RTX 4060 8GB',
      ),
    ).toBe(-1);

    expect(
      scoreModelMatch(
        'Samsung 990 EVO 1TB',
        'SSD Samsung 990 EVO 1TB M.2 NVMe',
      ),
    ).toBeGreaterThan(0);

    expect(
      scoreModelMatch(
        'Samsung 990 EVO 1TB',
        'SSD Samsung 990 PRO 1TB PCIe 4.0',
      ),
    ).toBe(-1);
  });

  it('validates VND search prices strictly within 100.000đ - 200.000.000đ and skips placeholder strings', () => {
    expect(parseVndSearchPrice('1.290.000 đ')).toBe(1_290_000);
    expect(parseVndSearchPrice('Liên hệ')).toBeNull();
    expect(parseVndSearchPrice('-')).toBeNull();
    expect(parseVndSearchPrice('99.000 đ')).toBeNull();
    expect(parseVndSearchPrice('250.000.000 đ')).toBeNull();
  });

  it('parses HuraSoft, Haravan, and fallback article containers while stripping old prices and resolving HTTPS links', () => {
    const query = 'Kingston Fury Beast 16GB DDR5';

    const hacom = parseShopSearchHtml('hacom', HACOM_HTML, query);
    expect(hacom.status).toBe('ok');
    expect(hacom.priceVnd).toBe(1_280_000);
    expect(hacom.url).toBe('https://hacom.vn/ram-kingston-fury-beast-16gb-ddr5-hacom');

    const tnc = parseShopSearchHtml('tncstore', TNC_ARTICLE_FALLBACK_HTML, query);
    expect(tnc.status).toBe('ok');
    expect(tnc.priceVnd).toBe(1_340_000);
    expect(tnc.url).toBe('https://tncstore.vn/ram-kingston-fury-beast-16gb-ddr5');

    const mz = parseShopSearchHtml('memoryzone', MEMORYZONE_HTML, query);
    expect(mz.status).toBe('ok');
    expect(mz.priceVnd).toBe(1_320_000);
    expect(mz.url).toBe('https://memoryzone.com.vn/ram-kingston-fury-beast-16gb-ddr5');

    const gvn = parseShopSearchHtml('gearvn', GEARVN_HTML, query);
    expect(gvn.status).toBe('ok');
    expect(gvn.priceVnd).toBe(1_390_000);
    expect(gvn.url).toBe(
      'https://gearvn.com/products/ram-kingston-fury-beast-16gb-ddr5-5600mhz',
    );
  });

  it('runs 2-batch fallback pool so Cloudflare/timeouts in Batch 1 still yield 3 transparent ok quotes', async () => {
    const calledUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);

      // Batch 1: An Phát PC ok, HACOM ok; Phúc Anh Cloudflare 403, Nguyễn Công timeout, TNC 500
      if (url.includes('anphatpc.com.vn')) {
        return new Response(ANPHAT_HTML, { status: 200 });
      }
      if (url.includes('phucanh.vn')) {
        return new Response('<html><title>Just a moment...</title></html>', {
          status: 403,
        });
      }
      if (url.includes('nguyencongpc.vn')) {
        throw new DOMException('Request timed out', 'TimeoutError');
      }
      if (url.includes('hacom.vn')) {
        return new Response(HACOM_HTML, { status: 200 });
      }
      if (url.includes('tncstore.vn')) {
        return new Response('Server error', { status: 502 });
      }

      // Batch 2 fallback: KCC Shop ok (1.27M), Hoàng Hà ok (1.29M), MemoryZone ok (1.32M), GearVN ok (1.39M)
      if (url.includes('kccshop.vn')) {
        return new Response(KCCSHOP_HTML, { status: 200 });
      }
      if (url.includes('hoanghapc.vn')) {
        return new Response(HOANGHA_HTML, { status: 200 });
      }
      if (url.includes('memoryzone.com.vn')) {
        return new Response(MEMORYZONE_HTML, { status: 200 });
      }
      if (url.includes('gearvn.com')) {
        return new Response(GEARVN_HTML, { status: 200 });
      }
      return new Response('', { status: 404 });
    });

    const result = await searchPcModelPrices('Kingston Fury Beast 16GB DDR5', {
      fetchFn: fetchMock as unknown as typeof fetch,
      lookup: async () => [{ address: '104.26.10.228', family: 4 }],
    });

    // Batch 1 only had 2 ok -> Batch 2 fallback ran and recovered full 3 transparent 'ok' quotes!
    expect(calledUrls.some((u) => u.includes('kccshop.vn'))).toBe(true);
    expect(calledUrls.some((u) => u.includes('hoanghapc.vn'))).toBe(true);
    expect(result.quotes).toHaveLength(3);
    expect(result.quotes.every((q) => q.status === 'ok')).toBe(true);
    expect(result.summary.matchedCount).toBe(3);
    expect(result.summary.minPriceVnd).toBe(1_270_000);
    expect(result.summary.bestSourceName).toBe('KCC Shop');
  });

  it('blocks disallowed hosts and private IP resolutions across the 9-shop allowlist (SSRF protection)', async () => {
    expect(ALL_PC_SEARCH_SOURCE_IDS).toHaveLength(9);
    for (const allowedHost of [
      'www.anphatpc.com.vn',
      'www.phucanh.vn',
      'nguyencongpc.vn',
      'hacom.vn',
      'tncstore.vn',
      'kccshop.vn',
      'hoanghapc.vn',
      'memoryzone.com.vn',
      'gearvn.com',
    ]) {
      expect(isAllowedPcSearchHost(allowedHost)).toBe(true);
    }

    expect(isAllowedPcSearchHost('evil.example')).toBe(false);
    expect(isAllowedPcSearchHost('localhost')).toBe(false);
    expect(isAllowedPcSearchHost('metadata.google.internal')).toBe(false);

    const fetchMock = vi.fn(async () => new Response(HOANGHA_HTML, { status: 200 }));
    const blockedResult = await searchPcModelPrices('Kingston Fury Beast 16GB DDR5', {
      fetchFn: fetchMock as unknown as typeof fetch,
      lookup: async () => [{ address: '127.0.0.1', family: 4 }],
    });

    expect(blockedResult.summary.matchedCount).toBe(0);
    expect(blockedResult.quotes.every((q) => q.status === 'error')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('classifies blocked (403/CF), timeout, parse_empty, no_match, and http_error accurately across all 9 shops in probe & /api/pc-price/health', async () => {
    const fetchImpl = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('anphatpc.com.vn')) {
        return new Response(ANPHAT_HTML, { status: 200 });
      }
      if (url.includes('phucanh.vn')) {
        return new Response('<html><title>Just a moment...</title></html>', {
          status: 403,
        });
      }
      if (url.includes('nguyencongpc.vn')) {
        throw new DOMException('Aborted by timeout', 'TimeoutError');
      }
      if (url.includes('hacom.vn')) {
        return new Response('<html><body><p>Empty body</p></body></html>', {
          status: 200,
        });
      }
      if (url.includes('tncstore.vn')) {
        return new Response(
          makeHuraHtml(
            '/chuot-logitech-g102',
            'Chuột Gaming Logitech G102 Lightsync',
            '450.000 đ',
          ),
          { status: 200 },
        );
      }
      if (url.includes('kccshop.vn')) {
        return new Response('Bad gateway', { status: 502 });
      }
      if (url.includes('hoanghapc.vn')) {
        return new Response(HOANGHA_HTML, { status: 200 });
      }
      if (url.includes('memoryzone.com.vn')) {
        return new Response(MEMORYZONE_HTML, { status: 200 });
      }
      if (url.includes('gearvn.com')) {
        return new Response(GEARVN_HTML, { status: 200 });
      }
      return new Response('', { status: 404 });
    };

    const probeReport = await probeAllPcSources('Kingston Fury Beast 16GB DDR5', {
      fetchFn: fetchImpl as unknown as typeof fetch,
      lookup: async () => [{ address: '104.26.10.228', family: 4 }],
    });

    expect(probeReport.summary.totalSources).toBe(9);
    expect(probeReport.summary.okCount).toBe(4);
    expect(probeReport.summary.failedCount).toBe(5);

    const byId = Object.fromEntries(
      probeReport.sources.map((s) => [s.sourceId, s]),
    );
    expect(byId.anphatpc?.status).toBe('ok');
    expect(byId.anphatpc?.priceVnd).toBe(1_350_000);
    expect(byId.phucanh?.status).toBe('blocked');
    expect(byId.phucanh?.errorCode).toBe('cloudflare');
    expect(byId.phucanh?.httpStatus).toBe(403);
    expect(byId.nguyencongpc?.status).toBe('timeout');
    expect(byId.nguyencongpc?.errorCode).toBe('timeout');
    expect(byId.hacom?.status).toBe('parse_empty');
    expect(byId.hacom?.errorCode).toBe('parse_empty');
    expect(byId.hacom?.httpStatus).toBe(200);
    expect(byId.tncstore?.status).toBe('no_match');
    expect(byId.tncstore?.candidatesFound).toBe(1);
    expect(byId.kccshop?.status).toBe('http_error');
    expect(byId.kccshop?.httpStatus).toBe(502);

    // HTTP route GET /api/pc-price/health
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      fetchImpl as typeof fetch,
    );
    const res = await getPcPriceHealth(
      new NextRequest(
        'http://localhost/api/pc-price/health?model=Kingston+Fury+Beast+16GB+DDR5',
      ),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const json = await res.json();
    expect(json.summary.totalSources).toBe(9);
    expect(json.summary.okCount).toBe(4);

    // Invalid model returns 400
    const badRes = await getPcPriceHealth(
      new NextRequest('http://localhost/api/pc-price/health?model=a'),
    );
    expect(badRes.status).toBe(400);
  });

  it('serves GET /api/pc-price/search with 6h Edge Cache-Control and skips Batch 2 + future refetches on cache hits', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('anphatpc.com.vn')) {
          return new Response(ANPHAT_HTML, { status: 200 });
        }
        if (url.includes('phucanh.vn')) {
          return new Response(PHUCANH_HTML, { status: 200 });
        }
        if (url.includes('nguyencongpc.vn')) {
          return new Response(NGUYENCONG_HTML, { status: 200 });
        }
        if (url.includes('hacom.vn')) {
          return new Response(HACOM_HTML, { status: 200 });
        }
        if (url.includes('tncstore.vn')) {
          return new Response(TNC_ARTICLE_FALLBACK_HTML, { status: 200 });
        }
        return new Response('', { status: 404 });
      });

    const firstReq = new NextRequest(
      'http://localhost/api/pc-price/search?model=Kingston+Fury+Beast+16GB+DDR5',
      { headers: { 'x-forwarded-for': '203.0.113.10' } },
    );
    const firstRes = await getPcPriceSearch(firstReq);
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=21600, stale-while-revalidate=86400',
    );
    const firstJson = await firstRes.json();
    expect(firstJson.cached).toBe(false);
    expect(firstJson.summary.matchedCount).toBe(3);
    expect(firstJson.summary.minPriceVnd).toBe(1_280_000);
    expect(firstJson.summary.bestSourceName).toBe('HACOM');
    // Only Batch 1 (5 primary shops) fetched since all 5 returned ok (>= 3)
    expect(fetchSpy).toHaveBeenCalledTimes(5);

    // Second request hits 6h cache with zero upstream network calls
    const secondReq = new NextRequest(
      'http://localhost/api/pc-price/search?model=kingston+fury+beast+16gb+ddr5',
      { headers: { 'x-forwarded-for': '203.0.113.10' } },
    );
    const secondRes = await getPcPriceSearch(secondReq);
    expect(secondRes.status).toBe(200);
    const secondJson = await secondRes.json();
    expect(secondJson.cached).toBe(true);
    expect(secondJson.summary.minPriceVnd).toBe(1_280_000);
    expect(fetchSpy).toHaveBeenCalledTimes(5);

    // Explicit ?refresh=1 enforces no-store header
    const refreshReq = new NextRequest(
      'http://localhost/api/pc-price/search?model=Kingston+Fury+Beast+16GB+DDR5&refresh=1',
      { headers: { 'x-forwarded-for': '203.0.113.10' } },
    );
    const refreshRes = await getPcPriceSearch(refreshReq);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects invalid model queries with 400 and enforces rate limits (429)', async () => {
    const shortRes = await getPcPriceSearch(
      new NextRequest('http://localhost/api/pc-price/search?model=a', {
        headers: { 'x-forwarded-for': '203.0.113.11' },
      }),
    );
    expect(shortRes.status).toBe(400);
    const shortJson = await shortRes.json();
    expect(shortJson.error.code).toBe('VALIDATION_ERROR');

    const longModel = 'x'.repeat(101);
    const longRes = await getPcPriceSearch(
      new NextRequest(
        `http://localhost/api/pc-price/search?model=${longModel}`,
        { headers: { 'x-forwarded-for': '203.0.113.12' } },
      ),
    );
    expect(longRes.status).toBe(400);

    // Reset rate limit bucket before running the 15 req/min burst check
    resetApiRateLimiters();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(ANPHAT_HTML, { status: 200 }),
    );
    for (let i = 0; i < 15; i += 1) {
      const okRes = await getPcPriceSearch(
        new NextRequest(
          'http://localhost/api/pc-price/search?model=Kingston+Fury+Beast+16GB+DDR5',
          { headers: { 'x-forwarded-for': '203.0.113.99' } },
        ),
      );
      expect(okRes.status).toBe(200);
    }

    const throttledRes = await getPcPriceSearch(
      new NextRequest(
        'http://localhost/api/pc-price/search?model=Kingston+Fury+Beast+16GB+DDR5',
        { headers: { 'x-forwarded-for': '203.0.113.99' } },
      ),
    );
    expect(throttledRes.status).toBe(429);
    const throttledJson = await throttledRes.json();
    expect(throttledJson.error.code).toBe('RATE_LIMITED');
  });
});
