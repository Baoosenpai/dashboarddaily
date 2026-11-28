import { describe, expect, it } from 'vitest';
import {
  MemoryTtlCache,
  pcPriceCache,
  petrolimexCache,
  weatherCache,
} from '@/lib/cache/ttl-cache';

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
});
