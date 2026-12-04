import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockLookup } = vi.hoisted(() => ({
  mockLookup: vi.fn(),
}));

vi.mock('node:dns/promises', () => ({
  lookup: mockLookup,
  default: { lookup: mockLookup },
}));

import {
  goldCache,
  pcPriceCache,
  petrolimexCache,
  stockCache,
  weatherCache,
} from '@/lib/cache/ttl-cache';
import { computeExamCountdown, VN_EXAM_PRESETS } from '@/lib/domain/exam';
import { applyMetricStep, getTodayVnDate } from '@/lib/domain/metrics';
import {
  VN_CITY_PRESETS,
  describeWmoCodeVi,
} from '@/lib/domain/weather-presets';
import {
  SEED_GOLD_SNAPSHOT,
  normalizeGoldPriceToVndChi,
  parseGoldBrandHtml,
  parseWorldGoldHtml,
} from '@/lib/scrapers/gold';
import {
  SEED_PETROLIMEX_SNAPSHOT,
  parsePetrolimexHtml,
} from '@/lib/scrapers/petrolimex';
import { parsePcPriceHtml } from '@/lib/scrapers/pc-price';
import {
  normalizeYahooStockSymbol,
  parseYahooChartResponse,
} from '@/lib/scrapers/stocks';
import { GET as getGold } from '@/app/api/gold/route';
import { GET as getHealth } from '@/app/api/health/route';
import { GET as getPetrolimex } from '@/app/api/petrolimex/route';
import { GET as getStocks } from '@/app/api/stocks/route';
import { GET as getWeather } from '@/app/api/weather/route';
import { POST as postPcPrice } from '@/app/api/pc-price/route';
import { resetUpstreamCircuitBreakers } from '@/lib/http/circuit-breaker';
import { resetApiRateLimiters } from '@/lib/security/api-guards';

const PETROLIMEX_HTML_FIXTURE = `
<!doctype html>
<html lang="vi">
<body>
  <div class="note">Giá bán lẻ xăng dầu từ 15:00 ngày 26/11/2026</div>
  <table>
    <thead>
      <tr><th>Mặt hàng</th><th>Vùng 1</th><th>Vùng 2</th></tr>
    </thead>
    <tbody>
      <tr><td>Xăng E10 RON 95-V</td><td>21.350</td><td>21.770</td></tr>
      <tr><td>Xăng E10 RON 95-III</td><td>20.680</td><td>21.090</td></tr>
      <tr><td>Xăng E5 RON 92-II</td><td>19.940</td><td>20.330</td></tr>
      <tr><td>Dầu DO 0,001S-V</td><td>19.420</td><td>19.800</td></tr>
      <tr><td>Dầu DO 0,05S-II</td><td>18.860</td><td>19.230</td></tr>
      <tr><td>Dầu hỏa 2-K</td><td>19.220</td><td>19.600</td></tr>
    </tbody>
  </table>
</body>
</html>
`;

describe('Petrolimex, Gold, Stocks, PC Price scrapers, domain helpers, and API routes', () => {
  beforeEach(() => {
    resetApiRateLimiters();
    resetUpstreamCircuitBreakers();
    weatherCache.clear();
    petrolimexCache.clear();
    pcPriceCache.clear();
    goldCache.clear();
    stockCache.clear();
    mockLookup.mockReset();
    mockLookup.mockResolvedValue([{ address: '104.26.10.228', family: 4 }]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses Petrolimex HTML table for Zone 1 and Zone 2 prices', () => {
    const parsed = parsePetrolimexHtml(PETROLIMEX_HTML_FIXTURE);
    expect(parsed.effectiveFrom).toContain('26/11/2026');
    expect(parsed.items).toHaveLength(6);
    expect(parsed.items[0]).toEqual({
      code: 'RON95_V',
      name: 'Xăng E10 RON 95-V',
      zone1Price: 21350,
      zone2Price: 21770,
    });
    expect(parsed.items[4]).toEqual({
      code: 'DO_005S',
      name: 'Dầu DO 0,05S-II',
      zone1Price: 18860,
      zone2Price: 19230,
    });
  });

  it('throws PARSE_FAILED when Petrolimex HTML has no fuel table', () => {
    expect(() =>
      parsePetrolimexHtml('<html><body><p>Bảo trì hệ thống</p></body></html>'),
    ).toThrowError();
  });

  it('/api/petrolimex follows live -> cache -> stale-cache -> seed-fallback chain', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(PETROLIMEX_HTML_FIXTURE, { status: 200 }));

    // 1. Live scrape
    const liveRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    const liveBody = await liveRes.json();
    expect(liveRes.status).toBe(200);
    expect(liveBody.source).toBe('live');
    expect(liveBody.data.items[0].zone1Price).toBe(21350);

    // 2. Cache hit without calling fetch again
    const cacheRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    const cacheBody = await cacheRes.json();
    expect(cacheBody.source).toBe('cache');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // 3. Stale cache fallback when TTL expired and both upstream sources fail
    petrolimexCache.set('petrolimex:latest', liveBody.data, {
      ttlMs: 0,
      staleWindowMs: 60_000,
      now: Date.now() - 1000,
    });
    fetchSpy
      .mockRejectedValueOnce(new Error('Webgia down'))
      .mockRejectedValueOnce(new Error('Petrolimex down'));

    const staleRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    const staleBody = await staleRes.json();
    expect(staleRes.status).toBe(200);
    expect(staleBody.source).toBe('stale-cache');
    expect(staleBody.stale).toBe(true);
    expect(staleBody.warning).toBeTruthy();

    // 4. Seed fallback when cache completely cleared and both upstream sources fail
    petrolimexCache.clear();
    fetchSpy
      .mockResolvedValueOnce(new Response('<html>broken</html>', { status: 500 }))
      .mockResolvedValueOnce(new Response('<html>broken</html>', { status: 500 }));

    const seedRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    const seedBody = await seedRes.json();
    expect(seedRes.status).toBe(200);
    expect(seedBody.source).toBe('seed-fallback');
    expect(seedBody.stale).toBe(true);
    expect(seedBody.data.items).toHaveLength(SEED_PETROLIMEX_SNAPSHOT.items.length);
  });

  it('parses webgia.com Petrolimex HTML table skipping +/- delta column', () => {
    const webgiaFuelHtml = `
      <html><body>
        <h2>Bảng giá xăng dầu Petrolimex ngày 26/11/2026</h2>
        <table>
          <thead>
            <tr><th>Sản phẩm</th><th>Tăng/Giảm (+/-)</th><th>Giá Vùng 1</th><th>Giá Vùng 2</th></tr>
          </thead>
          <tbody>
            <tr><td>Xăng E10 RON 95-V</td><td>+450</td><td>21.250</td><td>21.670</td></tr>
            <tr><td>Xăng E10 RON 95-III</td><td>+320</td><td>20.580</td><td>20.990</td></tr>
            <tr><td>Xăng E5 RON 92-II</td><td>-120</td><td>19.840</td><td>20.230</td></tr>
            <tr><td>DO 0,001S-V</td><td>+200</td><td>19.320</td><td>19.700</td></tr>
            <tr><td>DO 0,05S-II</td><td>+150</td><td>18.760</td><td>19.130</td></tr>
            <tr><td>Dầu hỏa 2-K</td><td>+100</td><td>19.120</td><td>19.500</td></tr>
          </tbody>
        </table>
      </body></html>
    `;
    const parsed = parsePetrolimexHtml(webgiaFuelHtml);
    expect(parsed.items).toHaveLength(6);
    expect(parsed.items.map((i) => i.code)).toEqual([
      'RON95_V',
      'RON95_III',
      'E5_RON92',
      'DO_0001S',
      'DO_005S',
      'KEROSENE',
    ]);
    expect(parsed.items[0]).toMatchObject({
      zone1Price: 21250,
      zone2Price: 21670,
    });
  });

  it('parses World Gold (XAU/USD) and 3 VN brands (BTMH, BTMC, SJC) and serves /api/gold cache chain', async () => {
    const worldHtml = `
      <html><body>
        <table>
          <tbody>
            <tr>
              <td>Vàng thế giới (XAU/USD)</td>
              <td>3,653.98</td>
              <td>+85.34 (+2.39%)</td>
            </tr>
          </tbody>
        </table>
      </body></html>
    `;
    const world = parseWorldGoldHtml(worldHtml);
    expect(world).toMatchObject({
      symbol: 'XAU/USD',
      priceUsd: 3653.98,
      changeUsd: 85.34,
      changePercent: 2.39,
      unit: 'USD/oz',
    });

    const btmhHtml = `
      <html><body>
        <p>Đơn vị: nghìn đồng/chỉ</p>
        <table>
          <thead><tr><th>Loại vàng</th><th>Mua vào</th><th>Bán ra</th></tr></thead>
          <tbody>
            <tr><td>Nhẫn ép vỉ Kim Gia Bảo 999.9</td><td>8,420</td><td>8,530</td></tr>
            <tr><td>Vàng miếng SJC</td><td>8,400</td><td>8,650</td></tr>
          </tbody>
        </table>
      </body></html>
    `;
    const btmcHtml = `
      <html><body>
        <table>
          <thead><tr><th>Loại vàng</th><th>Mua vào (VNĐ/lượng)</th><th>Bán ra (VNĐ/lượng)</th></tr></thead>
          <tbody>
            <tr><td>Nhẫn tròn trơn Vàng Rồng Thăng Long</td><td>84,280,000</td><td>85,380,000</td></tr>
            <tr><td>Vàng miếng SJC</td><td>132,000,000</td><td>134,500,000</td></tr>
          </tbody>
        </table>
      </body></html>
    `;
    const sjcHtml = `
      <html><body>
        <table>
          <thead><tr><th>Loại vàng SJC</th><th>Mua vào</th><th>Bán ra</th></tr></thead>
          <tbody>
            <tr><td>SJC 1L - 10L</td><td>12,950,000</td><td>13,200,000</td></tr>
            <tr><td>Nhẫn tròn trơn SJC 9999</td><td>18,450,000</td><td>18,750,000</td></tr>
          </tbody>
        </table>
      </body></html>
    `;

    // Kiểm tra chuẩn hóa đ/chỉ: > 50tr chia 10, 10-25tr/chỉ giữ nguyên không chia nhầm
    expect(normalizeGoldPriceToVndChi('132,000,000')).toBe(13200000);
    expect(normalizeGoldPriceToVndChi('12,950,000')).toBe(12950000);
    expect(normalizeGoldPriceToVndChi('24,800,000')).toBe(24800000);

    const btmh = parseGoldBrandHtml(btmhHtml, 'btmh');
    expect(btmh.unit).toBe('đ/chỉ');
    expect(btmh.items[0]).toMatchObject({
      name: 'Nhẫn ép vỉ Kim Gia Bảo 999.9',
      buyPrice: 8420000,
      sellPrice: 8530000,
      unit: 'đ/chỉ',
    });

    const btmc = parseGoldBrandHtml(btmcHtml, 'btmc');
    expect(btmc.unit).toBe('đ/chỉ');
    expect(btmc.items[0]?.buyPrice).toBe(8428000);
    expect(btmc.items[1]?.buyPrice).toBe(13200000);

    const sjc = parseGoldBrandHtml(sjcHtml, 'sjc');
    expect(sjc.unit).toBe('đ/chỉ');
    expect(sjc.items[0]?.buyPrice).toBe(12950000);
    expect(sjc.items[0]?.sellPrice).toBe(13200000);
    expect(sjc.items[1]?.buyPrice).toBe(18450000);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/the-gioi/')) return new Response(worldHtml, { status: 200 });
        if (url.includes('bao-tin-manh-hai')) return new Response(btmhHtml, { status: 200 });
        if (url.includes('bao-tin-minh-chau')) return new Response(btmcHtml, { status: 200 });
        if (url.includes('/sjc/')) return new Response(sjcHtml, { status: 200 });
        return new Response('', { status: 404 });
      });

    // 1. Live
    const liveRes = await getGold(new NextRequest('http://localhost/api/gold'));
    const liveBody = await liveRes.json();
    expect(liveRes.status).toBe(200);
    expect(liveBody.source).toBe('live');
    expect(liveBody.data.world.priceUsd).toBe(3653.98);
    expect(liveBody.data.brands).toHaveLength(3);

    // 2. Cache hit
    const cacheRes = await getGold(new NextRequest('http://localhost/api/gold'));
    const cacheBody = await cacheRes.json();
    expect(cacheBody.source).toBe('cache');
    expect(fetchSpy).toHaveBeenCalledTimes(4);

    // 3. Stale cache fallback
    goldCache.set('gold:latest', liveBody.data, {
      ttlMs: 0,
      staleWindowMs: 60_000,
      now: Date.now() - 1000,
    });
    fetchSpy.mockRejectedValue(new Error('All gold sources down'));
    const staleRes = await getGold(new NextRequest('http://localhost/api/gold'));
    const staleBody = await staleRes.json();
    expect(staleBody.source).toBe('stale-cache');
    expect(staleBody.stale).toBe(true);

    // 4. Seed fallback
    goldCache.clear();
    const seedRes = await getGold(new NextRequest('http://localhost/api/gold'));
    const seedBody = await seedRes.json();
    expect(seedBody.source).toBe('seed-fallback');
    expect(seedBody.stale).toBe(true);
    expect(seedBody.data.brands).toHaveLength(SEED_GOLD_SNAPSHOT.brands.length);
  });

  it('handles rowspan tables without shifting buy/sell columns into product names and excludes WTI/Brent/Oil/Silver/FX sidebars', () => {
    const complexGoldHtml = `
      <html><body>
        <aside class="sidebar">
          <table>
            <thead><tr><th>Hàng hóa</th><th>Giá</th><th>Thay đổi</th></tr></thead>
            <tbody>
              <tr><td>Dầu WTI</td><td>70.25</td><td>71.10</td></tr>
              <tr><td>Dầu Brent</td><td>74.80</td><td>75.20</td></tr>
              <tr><td>Bạc nguyên liệu</td><td>2.950.000</td><td>3.050.000</td></tr>
            </tbody>
          </table>
        </aside>

        <table>
          <caption>Tỷ giá ngoại tệ</caption>
          <thead><tr><th>Mã</th><th>Mua vào</th><th>Bán ra</th></tr></thead>
          <tbody>
            <tr><td>USD</td><td>25,300</td><td>25,450</td></tr>
            <tr><td>EUR</td><td>26,900</td><td>27,200</td></tr>
          </tbody>
        </table>

        <table>
          <caption>Bảng giá vàng SJC hôm nay (đ/chỉ)</caption>
          <thead>
            <tr>
              <th>Khu vực</th>
              <th>Loại vàng</th>
              <th>Mua vào</th>
              <th>Bán ra</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td rowspan="3">Hà Nội</td>
              <td>Vàng miếng SJC 1L - 10L</td>
              <td>13.100.000</td>
              <td>13.300.000</td>
            </tr>
            <tr>
              <td>Nhẫn SJC 99,99% 1 chỉ, 2 chỉ, 5 chỉ</td>
              <td>12.950.000</td>
              <td>13.150.000</td>
            </tr>
            <tr>
              <td>Bạc miếng SJC</td>
              <td>2.100.000</td>
              <td>2.300.000</td>
            </tr>
            <tr>
              <td>Nhẫn tròn trơn Bảo Tín Minh Châu</td>
              <td>13.020.000</td>
              <td>13.220.000</td>
            </tr>
            <tr>
              <td>Dầu thô WTI Spot</td>
              <td>72.40</td>
              <td>73.00</td>
            </tr>
          </tbody>
        </table>
      </body></html>
    `;

    const parsed = parseGoldBrandHtml(complexGoldHtml, 'sjc');
    expect(parsed.items).toHaveLength(3);
    expect(parsed.items).toEqual([
      {
        name: 'Vàng miếng SJC 1L - 10L',
        buyPrice: 13100000,
        sellPrice: 13300000,
        unit: 'đ/chỉ',
      },
      {
        name: 'Nhẫn SJC 99,99% 1 chỉ, 2 chỉ, 5 chỉ',
        buyPrice: 12950000,
        sellPrice: 13150000,
        unit: 'đ/chỉ',
      },
      {
        name: 'Nhẫn tròn trơn Bảo Tín Minh Châu',
        buyPrice: 13020000,
        sellPrice: 13220000,
        unit: 'đ/chỉ',
      },
    ]);

    // Không bao giờ lấy nhầm chuỗi số giá thành tên sản phẩm hoặc lẫn WTI/Brent/Dầu/Bạc/USD/EUR
    for (const row of parsed.items) {
      expect(row.name).not.toMatch(/^[\d.,]+$/);
      expect(row.name).not.toMatch(/wti|brent|dầu|bạc|usd|eur/i);
      expect(row.buyPrice).not.toBeNull();
      expect(row.sellPrice).not.toBeNull();
    }
  });

  it('preserves SJC gold rows in Bạc Liêu province while still excluding genuine silver (Bạc) rows', () => {
    const bacLieuHtml = `
      <html><body>
        <table>
          <caption>Bảng giá vàng SJC theo khu vực (đ/chỉ)</caption>
          <thead>
            <tr>
              <th>Khu vực</th>
              <th>Loại vàng</th>
              <th>Mua vào</th>
              <th>Bán ra</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>TP.HCM</td>
              <td>Vàng miếng SJC 1L - 10L</td>
              <td>13.100.000</td>
              <td>13.300.000</td>
            </tr>
            <tr>
              <td>Bạc Liêu</td>
              <td>Vàng SJC Bạc Liêu</td>
              <td>13.090.000</td>
              <td>13.290.000</td>
            </tr>
            <tr>
              <td>Bạc Liêu</td>
              <td>13.080.000</td>
              <td>13.280.000</td>
            </tr>
            <tr>
              <td>Bạc Liêu</td>
              <td>Bạc nguyên liệu 999</td>
              <td>2.150.000</td>
              <td>2.250.000</td>
            </tr>
          </tbody>
        </table>
      </body></html>
    `;

    const parsed = parseGoldBrandHtml(bacLieuHtml, 'sjc');
    expect(parsed.items.map((item) => item.name)).toEqual([
      'Vàng miếng SJC 1L - 10L',
      'Vàng SJC Bạc Liêu',
      'Bạc Liêu',
    ]);
    expect(parsed.items[1]).toMatchObject({
      buyPrice: 13090000,
      sellPrice: 13290000,
    });
    expect(parsed.items[2]).toMatchObject({
      buyPrice: 13080000,
      sellPrice: 13280000,
    });
    expect(
      parsed.items.some((item) => /nguyên liệu/i.test(item.name)),
    ).toBe(false);
  });

  it('normalizes VN/US stock symbols, parses Yahoo v8 chart JSON, and enforces max(3) on /api/stocks', async () => {
    expect(normalizeYahooStockSymbol('^vnindex')).toEqual({
      displaySymbol: '^VNINDEX',
      yahooSymbol: '^VNINDEX.VN',
    });
    expect(normalizeYahooStockSymbol('fpt')).toEqual({
      displaySymbol: 'FPT',
      yahooSymbol: 'FPT.VN',
    });
    expect(normalizeYahooStockSymbol('VCB.VN')).toEqual({
      displaySymbol: 'VCB',
      yahooSymbol: 'VCB.VN',
    });
    expect(normalizeYahooStockSymbol('AAPL')).toEqual({
      displaySymbol: 'AAPL',
      yahooSymbol: 'AAPL',
    });
    expect(normalizeYahooStockSymbol('NVDA')).toEqual({
      displaySymbol: 'NVDA',
      yahooSymbol: 'NVDA',
    });

    const mockYahooJson = (sym: string, price: number, prev: number, currency = 'VND') => ({
      chart: {
        result: [
          {
            meta: {
              symbol: sym,
              currency,
              exchangeName: currency === 'VND' ? 'HOSE' : 'NMS',
              shortName: `${sym} Corp`,
              regularMarketPrice: price,
              chartPreviousClose: prev,
              regularMarketTime: 1764316800,
            },
          },
        ],
        error: null,
      },
    });

    const parsed = parseYahooChartResponse(
      mockYahooJson('FPT.VN', 138500, 136000, 'VND'),
      'FPT',
      'FPT.VN',
    );
    expect(parsed).toMatchObject({
      symbol: 'FPT',
      yahooSymbol: 'FPT.VN',
      price: 138500,
      previousClose: 136000,
      change: 2500,
      changePercent: 1.84,
    });

    // Rejects > 3 symbols with 400 VALIDATION_ERROR
    const tooManyRes = await getStocks(
      new NextRequest('http://localhost/api/stocks?symbols=^VNINDEX,FPT,VCB,HPG'),
    );
    expect(tooManyRes.status).toBe(400);
    const tooManyBody = await tooManyRes.json();
    expect(tooManyBody.error.code).toBe('VALIDATION_ERROR');

    // Live -> Cache -> Stale-cache chain for 3 symbols
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('FPT.VN')) {
          return new Response(JSON.stringify(mockYahooJson('FPT.VN', 138500, 136000)), { status: 200 });
        }
        if (url.includes('AAPL')) {
          return new Response(JSON.stringify(mockYahooJson('AAPL', 185.92, 182.52, 'USD')), { status: 200 });
        }
        return new Response(JSON.stringify(mockYahooJson('^VNINDEX.VN', 1250.5, 1245.0)), { status: 200 });
      });

    const liveRes = await getStocks(
      new NextRequest('http://localhost/api/stocks?symbols=^VNINDEX,FPT,AAPL'),
    );
    const liveBody = await liveRes.json();
    expect(liveRes.status).toBe(200);
    expect(liveBody.source).toBe('live');
    expect(liveBody.data.items.map((i: { symbol: string }) => i.symbol)).toEqual([
      '^VNINDEX',
      'FPT',
      'AAPL',
    ]);

    const cacheRes = await getStocks(
      new NextRequest('http://localhost/api/stocks?symbols=^VNINDEX,FPT,AAPL'),
    );
    const cacheBody = await cacheRes.json();
    expect(cacheBody.source).toBe('cache');
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Stale fallback when TTL expires and Yahoo fails
    const cachedFpt = stockCache.get('FPT.VN')!;
    stockCache.set('FPT.VN', cachedFpt, {
      ttlMs: 0,
      staleWindowMs: 60_000,
      now: Date.now() - 1000,
    });
    fetchSpy.mockRejectedValueOnce(new Error('Yahoo timeout'));
    const staleRes = await getStocks(
      new NextRequest('http://localhost/api/stocks?symbols=FPT'),
    );
    const staleBody = await staleRes.json();
    expect(staleRes.status).toBe(200);
    expect(staleBody.source).toBe('stale-cache');
    expect(staleBody.stale).toBe(true);
  });

  it('prioritizes meta.previousClose then validCloses[length - 2] over 5d chartPreviousClose', () => {
    // 1. Khi Yahoo range=5d thiếu meta.previousClose nhưng có chuỗi close -> ưu tiên phiên liền trước thay vì chartPreviousClose 5 ngày trước
    const fiveDaySeriesPayload = {
      chart: {
        result: [
          {
            meta: {
              symbol: 'FPT.VN',
              currency: 'VND',
              exchangeName: 'HOSE',
              shortName: 'FPT Corp',
              regularMarketPrice: 138500,
              chartPreviousClose: 120000,
              regularMarketTime: 1764316800,
            },
            indicators: {
              quote: [
                {
                  close: [122000, 125000, 130000, 136000, 138500],
                },
              ],
            },
          },
        ],
        error: null,
      },
    };

    const parsedFromSeries = parseYahooChartResponse(
      fiveDaySeriesPayload,
      'FPT',
      'FPT.VN',
    );
    expect(parsedFromSeries).toMatchObject({
      price: 138500,
      previousClose: 136000,
      change: 2500,
      changePercent: 1.84,
    });

    // 2. Khi có meta.previousClose tường minh -> ưu tiên meta.previousClose trước cả series và chartPreviousClose
    const explicitMetaPrevPayload = {
      chart: {
        result: [
          {
            meta: {
              symbol: 'FPT.VN',
              currency: 'VND',
              exchangeName: 'HOSE',
              shortName: 'FPT Corp',
              regularMarketPrice: 138500,
              previousClose: 135000,
              chartPreviousClose: 120000,
              regularMarketTime: 1764316800,
            },
            indicators: {
              quote: [
                {
                  close: [122000, 125000, 130000, 136000, 138500],
                },
              ],
            },
          },
        ],
        error: null,
      },
    };

    const parsedFromMeta = parseYahooChartResponse(
      explicitMetaPrevPayload,
      'FPT',
      'FPT.VN',
    );
    expect(parsedFromMeta).toMatchObject({
      price: 138500,
      previousClose: 135000,
      change: 3500,
      changePercent: 2.59,
    });
  });

  it('extracts PC price via shop adapter, JSON-LD, and meta tags', () => {
    const adapterHtml = `
      <html><body>
        <h1 class="product-title">ASUS Dual RTX 4070 Super</h1>
        <div class="pro-price">18.490.000₫</div>
        <button>Mua ngay</button>
      </body></html>
    `;
    const adapterRes = parsePcPriceHtml(
      adapterHtml,
      'https://gearvn.com/products/rtx-4070-super',
    );
    expect(adapterRes).toMatchObject({
      shop: 'gearvn.com',
      productTitle: 'ASUS Dual RTX 4070 Super',
      price: 18490000,
      inStock: true,
      extractionMethod: 'shop-adapter',
    });

    const jsonLdHtml = `
      <html><head>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Product",
                "name": "AMD Ryzen 7 7800X3D",
                "offers": {
                  "@type": "Offer",
                  "priceCurrency": "VND",
                  "price": "10590000",
                  "availability": "https://schema.org/InStock"
                }
              }
            ]
          }
        </script>
      </head><body></body></html>
    `;
    const jsonLdRes = parsePcPriceHtml(
      jsonLdHtml,
      'https://example-pc-shop.vn/cpu',
    );
    expect(jsonLdRes).toMatchObject({
      productTitle: 'AMD Ryzen 7 7800X3D',
      price: 10590000,
      inStock: true,
      extractionMethod: 'json-ld',
    });

    const metaHtml = `
      <html><head>
        <meta property="og:title" content="SSD Samsung 990 Pro 1TB" />
        <meta property="product:price:amount" content="2890000" />
        <meta property="product:price:currency" content="VND" />
      </head><body></body></html>
    `;
    const metaRes = parsePcPriceHtml(metaHtml, 'https://shop-abc.vn/ssd');
    expect(metaRes).toMatchObject({
      productTitle: 'SSD Samsung 990 Pro 1TB',
      price: 2890000,
      extractionMethod: 'meta-tag',
    });
  });

  it('detects Cloudflare / CSR pages and returns BLOCKED_OR_DYNAMIC (HTTP 422) on /api/pc-price', async () => {
    const cfHtml = '<html><head><title>Just a moment...</title></head><body>cf-browser-verification</body></html>';
    expect(() =>
      parsePcPriceHtml(cfHtml, 'https://gearvn.com/products/ram'),
    ).toThrowError();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Forbidden', { status: 403 }),
    );

    const req = new NextRequest('http://localhost/api/pc-price', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://gearvn.com/products/ram' }),
    });
    const res = await postPcPrice(req);
    const body = await res.json();
    expect(res.status).toBe(422);
    expect(body.error.code).toBe('BLOCKED_OR_DYNAMIC');
  });

  it('blocks SSRF URLs on POST /api/pc-price', async () => {
    const req = new NextRequest('http://localhost/api/pc-price', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://169.254.169.254/latest/meta-data' }),
    });
    const res = await postPcPrice(req);
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.error.code).toBe('SSRF_BLOCKED');
  });

  it('serves /api/health and /api/weather with 2-decimal rounded cache key & stale fallback', async () => {
    const healthRes = await getHealth();
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toMatchObject({ ok: true });

    const invalidWeatherRes = await getWeather(
      new NextRequest('http://localhost/api/weather'),
    );
    expect(invalidWeatherRes.status).toBe(400);

    const openMeteoJson = {
      latitude: 21.03,
      longitude: 105.85,
      timezone: 'Asia/Ho_Chi_Minh',
      current: {
        temperature_2m: 24.5,
        apparent_temperature: 25.1,
        relative_humidity_2m: 72,
        wind_speed_10m: 11.2,
        weather_code: 2,
        time: '2026-11-28T13:00',
      },
      daily: {
        time: ['2026-11-28', '2026-11-29', '2026-11-30'],
        weather_code: [2, 61, 0],
        temperature_2m_max: [27, 25, 28],
        temperature_2m_min: [19, 18, 20],
        precipitation_probability_max: [20, 80, 10],
      },
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(openMeteoJson), { status: 200 }),
      );

    const res1 = await getWeather(
      new NextRequest(
        'http://localhost/api/weather?lat=21.0285&lon=105.8542&days=3',
      ),
    );
    const body1 = await res1.json();
    expect(res1.status).toBe(200);
    expect(body1.source).toBe('live');
    expect(body1.data.daily).toHaveLength(3);

    // Nearby coordinate rounds to identical 2-decimal key (21.03, 105.85)
    const res2 = await getWeather(
      new NextRequest(
        'http://localhost/api/weather?lat=21.0299&lon=105.8511&days=3',
      ),
    );
    const body2 = await res2.json();
    expect(body2.source).toBe('cache');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('computes exam countdown, VN daily metric history merge, and 8 VN city presets', () => {
    expect(VN_CITY_PRESETS).toHaveLength(8);
    expect(describeWmoCodeVi(95)).toEqual({ label: 'Dông bão', iconKey: 'storm' });

    expect(VN_EXAM_PRESETS).toHaveLength(2);
    const preset = VN_EXAM_PRESETS[0]!;
    const targetMs = Date.parse(preset.targetIso);
    const before = computeExamCountdown(preset, targetMs - 90_061_000); // 1d 1h 1m 1s
    expect(before.isPast).toBe(false);
    expect(before.days).toBe(1);
    expect(before.hours).toBe(1);
    expect(before.minutes).toBe(1);
    expect(before.seconds).toBe(1);

    const after = computeExamCountdown(preset, targetMs + 5000);
    expect(after.isPast).toBe(true);
    expect(after.seconds).toBe(5);

    // Metric merge on same VN date and cap at 30 points
    const fixedDate = new Date('2026-11-28T16:30:00Z'); // 23:30 +07:00 => 2026-11-28
    expect(getTodayVnDate(fixedDate)).toBe('2026-11-28');

    const history30 = Array.from({ length: 30 }, (_, idx) => ({
      date: `2026-10-${String(idx + 1).padStart(2, '0')}`,
      value: idx,
    }));
    const metric = applyMetricStep(
      {
        id: 'm1',
        name: 'Chạy bộ',
        value: 5,
        unit: 'km',
        step: 1,
        history: history30,
      },
      2,
      fixedDate,
    );
    expect(metric.value).toBe(7);
    expect(metric.history).toHaveLength(30);
    expect(metric.history[29]).toEqual({ date: '2026-11-28', value: 7 });

    // Second step same day merges instead of duplicating
    const metricSameDay = applyMetricStep(metric, 1, fixedDate);
    expect(metricSameDay.history).toHaveLength(30);
    expect(metricSameDay.history[29]).toEqual({ date: '2026-11-28', value: 8 });
  });

  it('falls back cleanly to stale-cache/seed-fallback on Cloudflare 200 challenge pages and returns 422 BLOCKED_OR_DYNAMIC on /api/pc-price', async () => {
    const cloudflareChallengeHtml = `
      <!doctype html>
      <html>
        <head><title>Just a moment...</title></head>
        <body>
          <div id="cf-browser-verification">Checking your browser before accessing...</div>
        </body>
      </html>
    `;

    // 1. No cache -> /api/gold and /api/petrolimex fall back to seed-fallback (never crash or empty items)
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(cloudflareChallengeHtml, {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    );

    const goldSeedRes = await getGold(new NextRequest('http://localhost/api/gold'));
    const goldSeedBody = await goldSeedRes.json();
    expect(goldSeedRes.status).toBe(200);
    expect(goldSeedBody.source).toBe('seed-fallback');
    expect(goldSeedBody.stale).toBe(true);
    expect(goldSeedBody.data.brands.length).toBeGreaterThan(0);

    const fuelSeedRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    const fuelSeedBody = await fuelSeedRes.json();
    expect(fuelSeedRes.status).toBe(200);
    expect(fuelSeedBody.source).toBe('seed-fallback');
    expect(fuelSeedBody.stale).toBe(true);
    expect(fuelSeedBody.data.items.length).toBeGreaterThan(0);

    // 2. With expired stale cache -> both return stale-cache + stale: true
    goldCache.set('gold:latest', SEED_GOLD_SNAPSHOT, {
      ttlMs: 0,
      staleWindowMs: 60_000,
      now: Date.now() - 1000,
    });
    petrolimexCache.set('petrolimex:latest', SEED_PETROLIMEX_SNAPSHOT, {
      ttlMs: 0,
      staleWindowMs: 60_000,
      now: Date.now() - 1000,
    });

    const goldStaleRes = await getGold(new NextRequest('http://localhost/api/gold'));
    const goldStaleBody = await goldStaleRes.json();
    expect(goldStaleRes.status).toBe(200);
    expect(goldStaleBody.source).toBe('stale-cache');
    expect(goldStaleBody.stale).toBe(true);

    const fuelStaleRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    const fuelStaleBody = await fuelStaleRes.json();
    expect(fuelStaleRes.status).toBe(200);
    expect(fuelStaleBody.source).toBe('stale-cache');
    expect(fuelStaleBody.stale).toBe(true);

    // 3. /api/pc-price HTTP 200 Cloudflare HTML -> 422 BLOCKED_OR_DYNAMIC
    const pcCfRes = await postPcPrice(
      new NextRequest('http://localhost/api/pc-price', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: 'https://gearvn.com/products/ram-ddr5' }),
      }),
    );
    const pcCfBody = await pcCfRes.json();
    expect(pcCfRes.status).toBe(422);
    expect(pcCfBody.error.code).toBe('BLOCKED_OR_DYNAMIC');
  });

  it('rejects garbage price tokens ("Liên hệ", "-", "0", "999,999,999,999") and handles mixed . / , and mixed lượng + chỉ rows', () => {
    expect(normalizeGoldPriceToVndChi('Liên hệ')).toBeNull();
    expect(normalizeGoldPriceToVndChi('-')).toBeNull();
    expect(normalizeGoldPriceToVndChi('0')).toBeNull();
    expect(normalizeGoldPriceToVndChi('13.600.000')).toBe(13_600_000);
    expect(normalizeGoldPriceToVndChi('13,600,000')).toBe(13_600_000);
    expect(normalizeGoldPriceToVndChi('136.000.000')).toBe(13_600_000);
    expect(normalizeGoldPriceToVndChi('8.450,50')).toBe(8_450_500);

    const mixedAndDirtyHtml = `
      <html><body>
        <table>
          <thead>
            <tr><th>Loại vàng SJC</th><th>Mua vào</th><th>Bán ra</th></tr>
          </thead>
          <tbody>
            <tr><td>Vàng miếng SJC 1L</td><td>134.000.000</td><td>136.000.000</td></tr>
            <tr><td>Nhẫn trơn SJC 1 chỉ</td><td>13,400,000</td><td>13.600.000</td></tr>
            <tr><td>Vàng nhẫn 9999 đặt trước</td><td>Liên hệ</td><td>13,500,000</td></tr>
            <tr><td>Vàng lỗi giá không đồng</td><td>0</td><td>-</td></tr>
            <tr><td>Vàng lỗi quá ngưỡng</td><td>999,999,999,999</td><td>Liên hệ</td></tr>
          </tbody>
        </table>
      </body></html>
    `;

    const parsed = parseGoldBrandHtml(mixedAndDirtyHtml, 'sjc');
    expect(parsed.items.map((item) => item.name)).toEqual([
      'Vàng miếng SJC 1L',
      'Nhẫn trơn SJC 1 chỉ',
      'Vàng nhẫn 9999 đặt trước',
    ]);
    expect(parsed.items[0]).toMatchObject({
      buyPrice: 13_400_000,
      sellPrice: 13_600_000,
    });
    expect(parsed.items[1]).toMatchObject({
      buyPrice: 13_400_000,
      sellPrice: 13_600_000,
    });
    expect(parsed.items[2]).toMatchObject({
      buyPrice: null,
      sellPrice: 13_500_000,
    });
  });

  it('guards against NaN/Infinity on Yahoo Finance missing fields, holiday nulls, and 1-element close arrays', () => {
    // Missing regularMarketPrice, close contains multiple nulls and only 1 valid value
    const holidaySparsePayload = {
      chart: {
        result: [
          {
            meta: {
              symbol: 'VCB.VN',
              currency: 'VND',
              shortName: 'Vietcombank',
            },
            indicators: {
              quote: [
                {
                  close: [null, null, 91500, null],
                },
              ],
            },
          },
        ],
        error: null,
      },
    };
    const parsedSparse = parseYahooChartResponse(
      holidaySparsePayload,
      'VCB',
      'VCB.VN',
    );
    expect(parsedSparse.price).toBe(91500);
    expect(parsedSparse.previousClose).toBe(91500);
    expect(parsedSparse.change).toBe(0);
    expect(parsedSparse.changePercent).toBe(0);
    expect(Number.isFinite(parsedSparse.change)).toBe(true);
    expect(Number.isFinite(parsedSparse.changePercent)).toBe(true);

    // Zero previousClose artifact in metadata must not divide by zero to Infinity
    const zeroPrevClosePayload = {
      chart: {
        result: [
          {
            meta: {
              symbol: 'HPG.VN',
              currency: 'VND',
              regularMarketPrice: 28500,
              previousClose: 0,
              chartPreviousClose: 0,
            },
            indicators: {
              quote: [{ close: [28500] }],
            },
          },
        ],
        error: null,
      },
    };
    const parsedZeroPrev = parseYahooChartResponse(
      zeroPrevClosePayload,
      'HPG',
      'HPG.VN',
    );
    expect(parsedZeroPrev.previousClose).toBe(28500);
    expect(parsedZeroPrev.change).toBe(0);
    expect(parsedZeroPrev.changePercent).toBe(0);
    expect(Number.isFinite(parsedZeroPrev.changePercent)).toBe(true);

    // Completely null closes & no regularMarketPrice throws PARSE_FAILED instead of NaN
    const emptyHolidayPayload = {
      chart: {
        result: [
          {
            meta: { symbol: 'FPT.VN' },
            indicators: { quote: [{ close: [null, null] }] },
          },
        ],
        error: null,
      },
    };
    expect(() =>
      parseYahooChartResponse(emptyHolidayPayload, 'FPT', 'FPT.VN'),
    ).toThrowError();
  });
});
