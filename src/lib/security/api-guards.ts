import { NextRequest, NextResponse } from 'next/server';
import type { ApiErrorCode, ApiErrorResponse } from '@/lib/schemas/api';
import { hasForbiddenObjectKeys } from '@/lib/security/validators';

export const FORCE_REFRESH_COOLDOWN_MS = 60_000;
export const MAX_PC_PRICE_REQUEST_BYTES = 16 * 1024;

export type ApiRateLimitBucket =
  | 'gold'
  | 'petrolimex'
  | 'stocks'
  | 'pc-price'
  | 'pc-price-health'
  | 'music-oembed'
  | 'weather';

interface RateLimitRule {
  limit: number;
  windowMs: number;
}

const RATE_LIMIT_RULES: Record<ApiRateLimitBucket, RateLimitRule> = {
  'pc-price': { limit: 15, windowMs: 60_000 },
  'pc-price-health': { limit: 8, windowMs: 60_000 },
  'music-oembed': { limit: 30, windowMs: 60_000 },
  gold: { limit: 30, windowMs: 60_000 },
  petrolimex: { limit: 30, windowMs: 60_000 },
  stocks: { limit: 30, windowMs: 60_000 },
  weather: { limit: 45, windowMs: 60_000 },
};

interface RateLimitEntry {
  count: number;
  resetAtMs: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export class BoundedMemoryRateLimiter {
  private readonly maxEntries: number;
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly entries = new Map<string, RateLimitEntry>();

  constructor(options: { maxEntries?: number; limit: number; windowMs: number }) {
    this.maxEntries = options.maxEntries ?? 2000;
    this.limit = options.limit;
    this.windowMs = options.windowMs;
  }

  check(key: string, now: number = Date.now()): RateLimitCheckResult {
    const existing = this.entries.get(key);
    if (!existing || now >= existing.resetAtMs) {
      if (existing) {
        this.entries.delete(key);
      } else if (this.entries.size >= this.maxEntries) {
        this.pruneExpired(now);
        if (this.entries.size >= this.maxEntries) {
          const oldestKey = this.entries.keys().next().value;
          if (oldestKey !== undefined) {
            this.entries.delete(oldestKey);
          }
        }
      }

      const resetAtMs = now + this.windowMs;
      this.entries.set(key, { count: 1, resetAtMs });
      return {
        allowed: true,
        limit: this.limit,
        remaining: Math.max(0, this.limit - 1),
        retryAfterSeconds: Math.ceil(this.windowMs / 1000),
      };
    }

    // Touch key for LRU eviction fairness
    this.entries.delete(key);
    this.entries.set(key, existing);

    if (existing.count >= this.limit) {
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      limit: this.limit,
      remaining: Math.max(0, this.limit - existing.count),
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000)),
    };
  }

  clear(): void {
    this.entries.clear();
  }

  private pruneExpired(now: number): void {
    for (const [k, v] of this.entries.entries()) {
      if (now >= v.resetAtMs) {
        this.entries.delete(k);
      }
    }
  }
}

const globalForRateLimits = globalThis as typeof globalThis & {
  __apiRateLimiters?: Partial<Record<ApiRateLimitBucket, BoundedMemoryRateLimiter>>;
};

function getLimiter(bucket: ApiRateLimitBucket): BoundedMemoryRateLimiter {
  const store = (globalForRateLimits.__apiRateLimiters ??= {});
  let limiter = store[bucket];
  if (!limiter) {
    const rule = RATE_LIMIT_RULES[bucket];
    limiter = new BoundedMemoryRateLimiter({
      maxEntries: 2000,
      limit: rule.limit,
      windowMs: rule.windowMs,
    });
    store[bucket] = limiter;
  }
  return limiter;
}

export function resetApiRateLimiters(): void {
  const store = globalForRateLimits.__apiRateLimiters;
  if (!store) return;
  for (const limiter of Object.values(store)) {
    limiter?.clear();
  }
}

function normalizeIpCandidate(raw: string | null): string | null {
  if (!raw) return null;
  const first = raw.split(',')[0]?.trim();
  if (!first) return null;
  return first.slice(0, 64);
}

export function extractClientIp(request: NextRequest): string {
  // Prefer Vercel's platform-verified header when running on Vercel.
  if (process.env.VERCEL === '1') {
    const vercelIp = normalizeIpCandidate(
      request.headers.get('x-vercel-forwarded-for'),
    );
    if (vercelIp) {
      return vercelIp;
    }
  }

  // Only trust reverse-proxy headers when explicitly enabled behind a trusted proxy.
  if (process.env.TRUST_PROXY === 'true') {
    const cfIp = normalizeIpCandidate(request.headers.get('cf-connecting-ip'));
    if (cfIp) {
      return cfIp;
    }

    const realIp = normalizeIpCandidate(request.headers.get('x-real-ip'));
    if (realIp) {
      return realIp;
    }

    const forwardedIp = normalizeIpCandidate(
      request.headers.get('x-forwarded-for'),
    );
    if (forwardedIp) {
      return forwardedIp;
    }
  }

  return 'local';
}

export function apiErrorResponse(
  code: ApiErrorCode,
  message: string,
  status: number,
  headers?: HeadersInit,
): NextResponse<ApiErrorResponse> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    { status, headers },
  );
}

export function cdnCacheHeaders(
  sMaxAgeSeconds: number,
  options?: { forceRefresh?: boolean; stale?: boolean },
): HeadersInit {
  if (options?.forceRefresh || options?.stale) {
    return { 'Cache-Control': 'no-store' };
  }
  const swr = sMaxAgeSeconds * 2;
  return {
    'Cache-Control': `public, max-age=0, s-maxage=${sMaxAgeSeconds}, stale-while-revalidate=${swr}`,
  };
}

export function enforceApiRateLimit(
  request: NextRequest,
  bucket: ApiRateLimitBucket,
): NextResponse<ApiErrorResponse> | null {
  const clientIp = extractClientIp(request);
  const result = getLimiter(bucket).check(`${bucket}:${clientIp}`);
  if (result.allowed) {
    return null;
  }

  return apiErrorResponse(
    'RATE_LIMITED',
    'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít giây.',
    429,
    {
      'Retry-After': String(result.retryAfterSeconds),
      'X-RateLimit-Limit': String(result.limit),
      'X-RateLimit-Remaining': '0',
    },
  );
}

export async function readJsonBodyWithLimit(
  request: NextRequest,
  maxBytes: number,
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; response: NextResponse<ApiErrorResponse> }
> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return {
        ok: false,
        response: apiErrorResponse(
          'PAYLOAD_TOO_LARGE',
          'Dữ liệu yêu cầu vượt quá giới hạn dung lượng cho phép.',
          413,
        ),
      };
    }
  }

  if (!request.body) {
    return {
      ok: false,
      response: apiErrorResponse(
        'VALIDATION_ERROR',
        'Nội dung yêu cầu không phải JSON hợp lệ.',
        400,
      ),
    };
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let totalBytes = 0;
  let rawText = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          return {
            ok: false,
            response: apiErrorResponse(
              'PAYLOAD_TOO_LARGE',
              'Dữ liệu yêu cầu vượt quá giới hạn dung lượng cho phép.',
              413,
            ),
          };
        }
        rawText += decoder.decode(value, { stream: true });
      }
    }
    rawText += decoder.decode();
  } catch {
    return {
      ok: false,
      response: apiErrorResponse(
        'VALIDATION_ERROR',
        'Không thể đọc nội dung yêu cầu JSON.',
        400,
      ),
    };
  } finally {
    reader.releaseLock();
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      response: apiErrorResponse(
        'VALIDATION_ERROR',
        'Nội dung yêu cầu không phải JSON hợp lệ.',
        400,
      ),
    };
  }

  if (hasForbiddenObjectKeys(parsedJson)) {
    return {
      ok: false,
      response: apiErrorResponse(
        'VALIDATION_ERROR',
        'Dữ liệu JSON chứa khóa thuộc tính không hợp lệ.',
        400,
      ),
    };
  }

  return { ok: true, data: parsedJson };
}
