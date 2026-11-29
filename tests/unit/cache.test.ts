import { describe, expect, it } from 'vitest';
import {
  MemoryTtlCache,
  goldCache,
  pcPriceCache,
  petrolimexCache,
  stockCache,
  weatherCache,
} from '@/lib/cache/ttl-cache';
import { SEED_GOLD_SNAPSHOT } from '@/lib/scrapers/gold';
import { SEED_PETROLIMEX_SNAPSHOT } from '@/lib/scrapers/petrolimex';

describe('MemoryTtlCache (LRU + fresh/stale windows)', () => {
  it('distinguishes fresh, stale, and completely expired entries', () => {
    let now = 1_000_000;
    const cache = new MemoryTtlCache<string>({
      maxEntries: 10,
      ttlMs: 1000,
      staleWindowMs: 5000,
      now: () => now,
    });

    cache.set('k1', 'v1');

    // Fresh window: [1_000_000, 1_001_000)
    expect(cache.get('k1')).toBe('v1');
    expect(cache.getEntry('k1')).toMatchObject({ value: 'v1', fresh: true });

    // Stale window: [1_001_000, 1_006_000)
    now = 1_001_000;
    expect(cache.get('k1')).toBeNull();
    expect(cache.getEntry('k1')).toMatchObject({ value: 'v1', fresh: false });

    // Completely expired: >= 1_006_000
    now = 1_006_000;
    expect(cache.getEntry('k1')).toBeNull();
    expect(cache.size).toBe(0);
  });

  it('evicts the least-recently-used entry when maxEntries is exceeded', () => {
    let now = 100;
    const cache = new MemoryTtlCache<number>({
      maxEntries: 2,
      ttlMs: 10_000,
      staleWindowMs: 10_000,
      now: () => now,
    });

    cache.set('a', 1);
    now += 10;
    cache.set('b', 2);
    now += 10;

    // Access 'a' so 'b' becomes the LRU entry
    expect(cache.get('a')).toBe(1);

    now += 10;
    cache.set('c', 3);

    expect(cache.size).toBe(2);
    expect(cache.get('b')).toBeNull();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });

  it('prunes expired stale entries before evicting active entries', () => {
    let now = 0;
    const cache = new MemoryTtlCache<string>({
      maxEntries: 2,
      ttlMs: 50,
      staleWindowMs: 50,
      now: () => now,
    });

    cache.set('short', 'old', { ttlMs: 10, staleWindowMs: 10 });
    cache.set('long', 'keep', { ttlMs: 500, staleWindowMs: 500 });

    now = 100;
    cache.set('newest', 'fresh');

    expect(cache.get('short')).toBeNull();
    expect(cache.get('long')).toBe('keep');
    expect(cache.get('newest')).toBe('fresh');
  });

  it('supports delete and clear', () => {
    const cache = new MemoryTtlCache<string>({
      maxEntries: 5,
      ttlMs: 1000,
      staleWindowMs: 1000,
    });

    cache.set('x', '1');
    cache.set('y', '2');
    expect(cache.delete('x')).toBe(true);
    expect(cache.delete('x')).toBe(false);
    expect(cache.get('x')).toBeNull();
    expect(cache.get('y')).toBe('2');

    cache.clear();
    expect(cache.size).toBe(0);
  });

  it('registers globalThis singletons for HMR persistence', () => {
    const globalObj = globalThis as typeof globalThis & {
      __weatherCache?: unknown;
      __petrolimexCache?: unknown;
      __pcPriceCache?: unknown;
    };
    expect(globalObj.__weatherCache).toBe(weatherCache);
    expect(globalObj.__petrolimexCache).toBe(petrolimexCache);
    expect(globalObj.__pcPriceCache).toBe(pcPriceCache);
  });

  it('enforces synchronized server TTLs including 2-hour TTL & 7-day stale window for petrolimexCache', () => {
    const MIN = 60 * 1000;
    const HOUR = 60 * MIN;
    const DAY = 24 * HOUR;
    const baseNow = 1_700_000_000_000;

    try {
      petrolimexCache.clear();
      goldCache.clear();
      stockCache.clear();
      weatherCache.clear();
      pcPriceCache.clear();

      // petrolimexCache: 2 hours TTL, 7 days stale window
      petrolimexCache.set('petrol-ttl', SEED_PETROLIMEX_SNAPSHOT, { now: baseNow });
      expect(
        petrolimexCache.getEntry('petrol-ttl', baseNow + 30 * MIN)?.fresh,
      ).toBe(true);
      expect(
        petrolimexCache.getEntry('petrol-ttl', baseNow + 2 * HOUR - 1)?.fresh,
      ).toBe(true);
      expect(
        petrolimexCache.getEntry('petrol-ttl', baseNow + 2 * HOUR)?.fresh,
      ).toBe(false);
      expect(
        petrolimexCache.getEntry('petrol-ttl', baseNow + 2 * HOUR + 7 * DAY - 1)
          ?.fresh,
      ).toBe(false);
      expect(
        petrolimexCache.getEntry('petrol-ttl', baseNow + 2 * HOUR + 7 * DAY),
      ).toBeNull();

      // stockCache (10m), weatherCache (15m), goldCache (15m), pcPriceCache (60m)
      stockCache.set(
        'FPT.VN',
        {
          symbol: 'FPT',
          yahooSymbol: 'FPT.VN',
          shortName: 'FPT',
          currency: 'VND',
          price: 130000,
          previousClose: 129000,
          change: 1000,
          changePercent: 0.78,
        },
        { now: baseNow },
      );
      expect(stockCache.getEntry('FPT.VN', baseNow + 10 * MIN - 1)?.fresh).toBe(
        true,
      );
      expect(stockCache.getEntry('FPT.VN', baseNow + 10 * MIN)?.fresh).toBe(
        false,
      );

      goldCache.set('gold-ttl', SEED_GOLD_SNAPSHOT, { now: baseNow });
      expect(goldCache.getEntry('gold-ttl', baseNow + 15 * MIN - 1)?.fresh).toBe(
        true,
      );
      expect(goldCache.getEntry('gold-ttl', baseNow + 15 * MIN)?.fresh).toBe(
        false,
      );

      weatherCache.set(
        '21.03,105.85,days=3',
        {
          latitude: 21.03,
          longitude: 105.85,
          timezone: 'Asia/Ho_Chi_Minh',
          current: {
            temperature: 25,
            apparentTemperature: 26,
            humidity: 70,
            windSpeed: 10,
            weatherCode: 1,
            observedAt: '2026-11-29T15:00',
          },
          daily: [],
        },
        { now: baseNow },
      );
      expect(
        weatherCache.getEntry('21.03,105.85,days=3', baseNow + 15 * MIN - 1)
          ?.fresh,
      ).toBe(true);
      expect(
        weatherCache.getEntry('21.03,105.85,days=3', baseNow + 15 * MIN)?.fresh,
      ).toBe(false);

      pcPriceCache.set(
        'https://gearvn.com/item',
        {
          url: 'https://gearvn.com/item',
          shop: 'gearvn.com',
          productTitle: 'SSD',
          price: 1500000,
          currency: 'VND',
          inStock: true,
          extractionMethod: 'json-ld',
        },
        { now: baseNow },
      );
      expect(
        pcPriceCache.getEntry('https://gearvn.com/item', baseNow + 60 * MIN - 1)
          ?.fresh,
      ).toBe(true);
      expect(
        pcPriceCache.getEntry('https://gearvn.com/item', baseNow + 60 * MIN)
          ?.fresh,
      ).toBe(false);
    } finally {
      petrolimexCache.clear();
      goldCache.clear();
      stockCache.clear();
      weatherCache.clear();
      pcPriceCache.clear();
    }
  });
});
