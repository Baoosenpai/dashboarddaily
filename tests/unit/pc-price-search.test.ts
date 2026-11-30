import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { lookupMock } = vi.hoisted(() => ({
  lookupMock: vi.fn(),
}));

vi.mock('node:dns/promises', () => ({
  default: { lookup: lookupMock },
  lookup: lookupMock,
}));

import { GET as getPcPriceSearch } from '@/app/api/pc-price/search/route';
import { pcSearchCache } from '@/lib/cache/ttl-cache';
import {
  isAllowedPcSearchHost,
  parseShopSearchHtml,
  parseVndSearchPrice,
  scoreModelMatch,
  searchPcModelPrices,
} from '@/lib/scrapers/pc-search';
import { resetApiRateLimiters } from '@/lib/security/api-guards';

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

describe('PC price model search scraper & API', () => {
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
      scoreModelMatch(
        'RTX 4060 8GB',
        'VGA ASUS Dual GeForce RTX 4060 8GB OC',
      ),
    ).toBeGreaterThan(0);

    expect(
      scoreModelMatch(
        'RTX 4060 8GB',
        'VGA ASUS Dual GeForce RTX 4060 Ti 8GB',
      ),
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

  it('parses HTML from Hoàng Hà PC, An Phát PC, MemoryZone, and GearVN, stripping old-price and resolving relative HTTPS links', () => {
    const query = 'Kingston Fury Beast 16GB DDR5';

    const hh = parseShopSearchHtml('hoanghapc', HOANGHA_HTML, query);
    expect(hh.status).toBe('ok');
    expect(hh.priceVnd).toBe(1_290_000);
    expect(hh.url).toBe('https://hoanghapc.vn/ram-kingston-fury-beast-16gb-ddr5-5600');
    expect(hh.matchedTitle).toContain('DDR5');

    const ap = parseShopSearchHtml('anphatpc', ANPHAT_HTML, query);
    expect(ap.status).toBe('ok');
    expect(ap.priceVnd).toBe(1_350_000);
    expect(ap.url).toBe(
      'https://www.anphatpc.com.vn/ram-kingston-fury-beast-16gb-ddr5.html',
    );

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

  it('automatically falls back to GearVN when a primary shop hits Cloudflare challenge or timeout', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('hoanghapc.vn')) {
        return new Response(HOANGHA_HTML, { status: 200 });
      }
      if (url.includes('anphatpc.com.vn')) {
        return new Response('<html><title>Just a moment...</title></html>', {
          status: 200,
        });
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

    expect(result.quotes).toHaveLength(3);
    expect(result.quotes.some((q) => q.sourceId === 'gearvn' && q.status === 'ok')).toBe(true);
    expect(result.summary.matchedCount).toBe(3);
    expect(result.summary.minPriceVnd).toBe(1_290_000);
    expect(result.summary.maxPriceVnd).toBe(1_390_000);
    expect(result.summary.spreadVnd).toBe(100_000);
    expect(result.summary.bestSourceName).toBe('Hoàng Hà PC');
  });

  it('blocks disallowed hosts and private IP resolutions (SSRF protection)', async () => {
    expect(isAllowedPcSearchHost('evil.example')).toBe(false);
    expect(isAllowedPcSearchHost('localhost')).toBe(false);
    expect(isAllowedPcSearchHost('hoanghapc.vn')).toBe(true);

    const fetchMock = vi.fn(async () => new Response(HOANGHA_HTML, { status: 200 }));
    const blockedResult = await searchPcModelPrices('Kingston Fury Beast 16GB DDR5', {
      fetchFn: fetchMock as unknown as typeof fetch,
      lookup: async () => [{ address: '127.0.0.1', family: 4 }],
    });

    expect(blockedResult.summary.matchedCount).toBe(0);
    expect(blockedResult.quotes.every((q) => q.status === 'error')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serves GET /api/pc-price/search with 6h Edge Cache-Control and returns cached hits without re-fetching', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('hoanghapc.vn')) {
          return new Response(HOANGHA_HTML, { status: 200 });
        }
        if (url.includes('anphatpc.com.vn')) {
          return new Response(ANPHAT_HTML, { status: 200 });
        }
        if (url.includes('memoryzone.com.vn')) {
          return new Response(MEMORYZONE_HTML, { status: 200 });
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
    expect(firstJson.summary.bestSourceName).toBe('Hoàng Hà PC');
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Second request hits 6h cache with zero upstream network calls
    const secondReq = new NextRequest(
      'http://localhost/api/pc-price/search?model=kingston+fury+beast+16gb+ddr5',
      { headers: { 'x-forwarded-for': '203.0.113.10' } },
    );
    const secondRes = await getPcPriceSearch(secondReq);
    expect(secondRes.status).toBe(200);
    const secondJson = await secondRes.json();
    expect(secondJson.cached).toBe(true);
    expect(secondJson.summary.minPriceVnd).toBe(1_290_000);
    expect(fetchSpy).toHaveBeenCalledTimes(3);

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
      new Response(HOANGHA_HTML, { status: 200 }),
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
