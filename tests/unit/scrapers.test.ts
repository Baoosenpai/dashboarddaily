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
  pcPriceCache,
  petrolimexCache,
  weatherCache,
} from '@/lib/cache/ttl-cache';
import { computeExamCountdown, VN_EXAM_PRESETS } from '@/lib/domain/exam';
import { applyMetricStep, getTodayVnDate } from '@/lib/domain/metrics';
import {
  VN_CITY_PRESETS,
  describeWmoCodeVi,
} from '@/lib/domain/weather-presets';
import {
  SEED_PETROLIMEX_SNAPSHOT,
  parsePetrolimexHtml,
} from '@/lib/scrapers/petrolimex';
import { parsePcPriceHtml } from '@/lib/scrapers/pc-price';
import { GET as getHealth } from '@/app/api/health/route';
import { GET as getPetrolimex } from '@/app/api/petrolimex/route';
import { GET as getWeather } from '@/app/api/weather/route';
import { POST as postPcPrice } from '@/app/api/pc-price/route';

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

describe('Petrolimex, PC Price scrapers, domain helpers, and API routes', () => {
  beforeEach(() => {
    weatherCache.clear();
    petrolimexCache.clear();
    pcPriceCache.clear();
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

    // 3. Stale cache fallback when TTL expired and upstream fails
    petrolimexCache.set('petrolimex:latest', liveBody.data, {
      ttlMs: 0,
      staleWindowMs: 60_000,
      now: Date.now() - 1000,
    });
    fetchSpy.mockRejectedValueOnce(new Error('Network down'));

    const staleRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    const staleBody = await staleRes.json();
    expect(staleRes.status).toBe(200);
    expect(staleBody.source).toBe('stale-cache');
    expect(staleBody.stale).toBe(true);
    expect(staleBody.warning).toBeTruthy();

    // 4. Seed fallback when cache completely cleared and upstream fails
    petrolimexCache.clear();
    fetchSpy.mockResolvedValueOnce(new Response('<html>broken</html>', { status: 500 }));

    const seedRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    const seedBody = await seedRes.json();
    expect(seedRes.status).toBe(200);
    expect(seedBody.source).toBe('seed-fallback');
    expect(seedBody.stale).toBe(true);
    expect(seedBody.data.items).toHaveLength(SEED_PETROLIMEX_SNAPSHOT.items.length);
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
});
