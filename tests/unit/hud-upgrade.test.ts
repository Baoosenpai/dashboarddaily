import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getGold } from '@/app/api/gold/route';
import { GET as getPetrolimex } from '@/app/api/petrolimex/route';
import { GET as getStocks } from '@/app/api/stocks/route';
import { GET as getWeather } from '@/app/api/weather/route';
import {
  goldCache,
  petrolimexCache,
  stockCache,
  weatherCache,
} from '@/lib/cache/ttl-cache';
import { resolveAccentTokens, resolveDashboardAppearance } from '@/lib/hud/appearance';
import { DashboardAppearanceSchema, DashboardDocumentSchema } from '@/lib/schemas/dashboard';
import { SEED_GOLD_SNAPSHOT } from '@/lib/scrapers/gold';
import { SEED_PETROLIMEX_SNAPSHOT } from '@/lib/scrapers/petrolimex';
import { resetApiRateLimiters } from '@/lib/security/api-guards';

describe('DashboardAppearance backward-compatibility & API CDN Cache-Control', () => {
  beforeEach(() => {
    resetApiRateLimiters();
    weatherCache.clear();
    goldCache.clear();
    stocksClear();
    petrolimexCache.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function stocksClear() {
    stockCache.clear();
  }

  it('fills v2 appearance defaults seamlessly for legacy localStorage documents and validates new fields', () => {
    const legacyParsed = DashboardAppearanceSchema.safeParse({
      bgMode: 'acrylic',
      glassAlpha: 0.8,
      accentColor: '#34d399',
    });
    expect(legacyParsed.success).toBe(true);
    if (legacyParsed.success) {
      expect(legacyParsed.data.glassBlur).toBe(8);
      expect(legacyParsed.data.wallpaperScrim).toBe(0.2);
      expect(legacyParsed.data.frameId).toBe('none');
      expect(legacyParsed.data.ambientEffect).toBe('none');
      expect(legacyParsed.data.batterySaver).toBe(false);
      expect(legacyParsed.data.fontPreset).toBe('sans');
      expect(legacyParsed.data.density).toBe('comfortable');
      expect(legacyParsed.data.headerGreeting).toBe('');
      expect(legacyParsed.data.showHeaderGreeting).toBe(true);
    }

    const minZeroParsed = DashboardAppearanceSchema.safeParse({
      glassAlpha: 0,
      glassBlur: 0,
      wallpaperScrim: 0,
    });
    expect(minZeroParsed.success).toBe(true);
    if (minZeroParsed.success) {
      expect(minZeroParsed.data.glassAlpha).toBe(0);
      expect(minZeroParsed.data.glassBlur).toBe(0);
      expect(minZeroParsed.data.wallpaperScrim).toBe(0);
    }

    const legacyDocParsed = DashboardDocumentSchema.safeParse({
      schemaVersion: 1,
      id: 'legacy-1',
      name: 'Legacy',
      updatedAt: '2026-11-29T00:00:00Z',
      layouts: { lg: [], md: [], sm: [], xs: [], xxs: [] },
      widgets: {},
    });
    expect(legacyDocParsed.success).toBe(true);
    if (legacyDocParsed.success) {
      const resolved = resolveDashboardAppearance(legacyDocParsed.data);
      expect(resolved.glassAlpha).toBe(0.45);
      expect(resolved.glassBlur).toBe(8);
      expect(resolved.wallpaperScrim).toBe(0.2);
      expect(resolved.frameId).toBe('none');
    }

    // Rejects malicious SVG customFrameDataUrl and non-hex accentColor
    expect(
      DashboardAppearanceSchema.safeParse({
        customFrameDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }).success,
    ).toBe(false);
    expect(
      DashboardAppearanceSchema.safeParse({
        accentColor: 'red; background: url(https://evil)',
      }).success,
    ).toBe(false);

    // Accessible contrast foreground computation on arbitrary hex accent
    expect(resolveAccentTokens('#0f172a').fg).toBe('#fafafa');
    expect(resolveAccentTokens('#fef08a').fg).toBe('#09090b');
  });

  it('sets Vercel Edge Cache-Control headers when !refresh=1 and no-store when ?refresh=1', async () => {
    const now = Date.now();
    weatherCache.set(
      '21.03,105.85,days=3',
      {
        latitude: 21.03,
        longitude: 105.85,
        timezone: 'Asia/Ho_Chi_Minh',
        current: {
          temperature: 25,
          apparentTemperature: 25,
          humidity: 70,
          windSpeed: 10,
          weatherCode: 1,
          observedAt: '2026-11-29T15:00',
        },
        daily: [],
      },
      { now },
    );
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

    const wRes = await getWeather(
      new NextRequest('http://localhost/api/weather?lat=21.03&lon=105.85&days=3'),
    );
    expect(wRes.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=900, stale-while-revalidate=1800',
    );

    const gRes = await getGold(new NextRequest('http://localhost/api/gold'));
    expect(gRes.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=900, stale-while-revalidate=1800',
    );

    const sRes = await getStocks(
      new NextRequest('http://localhost/api/stocks?symbols=FPT'),
    );
    expect(sRes.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=600, stale-while-revalidate=1200',
    );

    const pRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex'),
    );
    expect(pRes.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=7200, stale-while-revalidate=14400',
    );

    // ?refresh=1 must return no-store for CDN bypass protection
    const gForceRes = await getGold(
      new NextRequest('http://localhost/api/gold?refresh=1'),
    );
    expect(gForceRes.headers.get('cache-control')).toBe('no-store');

    const pForceRes = await getPetrolimex(
      new NextRequest('http://localhost/api/petrolimex?refresh=1'),
    );
    expect(pForceRes.headers.get('cache-control')).toBe('no-store');
  });
});
