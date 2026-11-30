import type {
  GoldPayload,
  PcPricePayload,
  PcSearchCacheEntry,
  PetrolimexPayload,
  StockQuoteItem,
  WeatherPayload,
  YoutubeOembedCacheEntry,
} from '@/lib/schemas/api';

export interface CacheEntry<T> {
  value: T;
  createdAt: number;
  expiresAt: number;
  staleUntil: number;
}

export interface CacheLookupResult<T> {
  value: T;
  fresh: boolean;
  createdAt: number;
  expiresAt: number;
  staleUntil: number;
}

export interface CacheSetOptions {
  ttlMs?: number;
  staleWindowMs?: number;
  now?: number;
}

export interface MemoryTtlCacheOptions {
  maxEntries: number;
  ttlMs: number;
  staleWindowMs: number;
  now?: () => number;
}

/**
 * Storage-agnostic cache contract so in-memory LRU cache can be swapped
 * for Upstash Redis / Vercel KV in Stage 2 without changing callers.
 */
export interface CacheStore<T> {
  get(key: string, now?: number): T | null;
  getEntry(key: string, now?: number): CacheLookupResult<T> | null;
  set(key: string, value: T, options?: CacheSetOptions): CacheEntry<T>;
  delete(key: string): boolean;
  clear(): void;
}

export class MemoryTtlCache<T> implements CacheStore<T> {
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;
  private readonly defaultStaleWindowMs: number;
  private readonly nowProvider: () => number;
  private readonly entries = new Map<string, CacheEntry<T>>();

  constructor(options: MemoryTtlCacheOptions) {
    if (!Number.isInteger(options.maxEntries) || options.maxEntries < 1) {
      throw new Error('MemoryTtlCache maxEntries must be a positive integer');
    }
    if (!Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
      throw new Error('MemoryTtlCache ttlMs must be non-negative');
    }
    if (!Number.isFinite(options.staleWindowMs) || options.staleWindowMs < 0) {
      throw new Error('MemoryTtlCache staleWindowMs must be non-negative');
    }

    this.maxEntries = options.maxEntries;
    this.defaultTtlMs = options.ttlMs;
    this.defaultStaleWindowMs = options.staleWindowMs;
    this.nowProvider = options.now ?? Date.now;
  }

  get size(): number {
    return this.entries.size;
  }

  get(key: string, now: number = this.nowProvider()): T | null {
    const existing = this.entries.get(key);
    if (!existing) {
      return null;
    }

    if (now >= existing.staleUntil) {
      this.entries.delete(key);
      return null;
    }

    if (now >= existing.expiresAt) {
      return null;
    }

    this.touchEntry(key, existing);
    return existing.value;
  }

  getEntry(
    key: string,
    now: number = this.nowProvider(),
  ): CacheLookupResult<T> | null {
    const existing = this.entries.get(key);
    if (!existing) {
      return null;
    }

    if (now >= existing.staleUntil) {
      this.entries.delete(key);
      return null;
    }

    this.touchEntry(key, existing);
    return {
      value: existing.value,
      fresh: now < existing.expiresAt,
      createdAt: existing.createdAt,
      expiresAt: existing.expiresAt,
      staleUntil: existing.staleUntil,
    };
  }

  set(key: string, value: T, options?: CacheSetOptions): CacheEntry<T> {
    const now = options?.now ?? this.nowProvider();
    const ttlMs = options?.ttlMs ?? this.defaultTtlMs;
    const staleWindowMs = options?.staleWindowMs ?? this.defaultStaleWindowMs;
    const expiresAt = now + ttlMs;
    const staleUntil = expiresAt + staleWindowMs;

    const entry: CacheEntry<T> = {
      value,
      createdAt: now,
      expiresAt,
      staleUntil,
    };

    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxEntries) {
      this.pruneExpired(now);
      while (this.entries.size >= this.maxEntries) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) {
          break;
        }
        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, entry);
    return entry;
  }

  delete(key: string): boolean {
    return this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
  }

  private touchEntry(key: string, entry: CacheEntry<T>): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
  }

  private pruneExpired(now: number): void {
    for (const [key, entry] of this.entries.entries()) {
      if (now >= entry.staleUntil) {
        this.entries.delete(key);
      }
    }
  }
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const globalForDashboardCache = globalThis as typeof globalThis & {
  __weatherCache?: MemoryTtlCache<WeatherPayload>;
  __petrolimexCache?: MemoryTtlCache<PetrolimexPayload>;
  __pcPriceCache?: MemoryTtlCache<PcPricePayload>;
  __pcSearchCache?: MemoryTtlCache<PcSearchCacheEntry>;
  __goldCache?: MemoryTtlCache<GoldPayload>;
  __stockCache?: MemoryTtlCache<StockQuoteItem>;
  __musicOembedCache?: MemoryTtlCache<YoutubeOembedCacheEntry>;
};

export const PC_SEARCH_CACHE_TTL_MS = 6 * HOUR_MS;
export const PC_SEARCH_STALE_WINDOW_MS = 7 * DAY_MS;
export const MUSIC_OEMBED_CACHE_TTL_MS = 24 * HOUR_MS;
export const MUSIC_OEMBED_STALE_WINDOW_MS = 7 * DAY_MS;

export const weatherCache: MemoryTtlCache<WeatherPayload> =
  globalForDashboardCache.__weatherCache ??
  new MemoryTtlCache<WeatherPayload>({
    maxEntries: 200,
    ttlMs: 15 * MINUTE_MS,
    staleWindowMs: DAY_MS,
  });

export const petrolimexCache: MemoryTtlCache<PetrolimexPayload> =
  globalForDashboardCache.__petrolimexCache ??
  new MemoryTtlCache<PetrolimexPayload>({
    maxEntries: 5,
    ttlMs: 2 * HOUR_MS,
    staleWindowMs: 7 * DAY_MS,
  });

export const pcPriceCache: MemoryTtlCache<PcPricePayload> =
  globalForDashboardCache.__pcPriceCache ??
  new MemoryTtlCache<PcPricePayload>({
    maxEntries: 100,
    ttlMs: 60 * MINUTE_MS,
    staleWindowMs: DAY_MS,
  });

export const pcSearchCache: MemoryTtlCache<PcSearchCacheEntry> =
  globalForDashboardCache.__pcSearchCache ??
  new MemoryTtlCache<PcSearchCacheEntry>({
    maxEntries: 200,
    ttlMs: PC_SEARCH_CACHE_TTL_MS,
    staleWindowMs: PC_SEARCH_STALE_WINDOW_MS,
  });

export const goldCache: MemoryTtlCache<GoldPayload> =
  globalForDashboardCache.__goldCache ??
  new MemoryTtlCache<GoldPayload>({
    maxEntries: 10,
    ttlMs: 15 * MINUTE_MS,
    staleWindowMs: 7 * DAY_MS,
  });

export const stockCache: MemoryTtlCache<StockQuoteItem> =
  globalForDashboardCache.__stockCache ??
  new MemoryTtlCache<StockQuoteItem>({
    maxEntries: 100,
    ttlMs: 10 * MINUTE_MS,
    staleWindowMs: 7 * DAY_MS,
  });

export const musicOembedCache: MemoryTtlCache<YoutubeOembedCacheEntry> =
  globalForDashboardCache.__musicOembedCache ??
  new MemoryTtlCache<YoutubeOembedCacheEntry>({
    maxEntries: 500,
    ttlMs: MUSIC_OEMBED_CACHE_TTL_MS,
    staleWindowMs: MUSIC_OEMBED_STALE_WINDOW_MS,
  });

if (process.env.NODE_ENV !== 'production') {
  globalForDashboardCache.__weatherCache = weatherCache;
  globalForDashboardCache.__petrolimexCache = petrolimexCache;
  globalForDashboardCache.__pcPriceCache = pcPriceCache;
  globalForDashboardCache.__pcSearchCache = pcSearchCache;
  globalForDashboardCache.__goldCache = goldCache;
  globalForDashboardCache.__stockCache = stockCache;
  globalForDashboardCache.__musicOembedCache = musicOembedCache;
}
