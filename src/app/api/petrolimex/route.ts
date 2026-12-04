import { NextRequest, NextResponse } from 'next/server';
import { petrolimexCache } from '@/lib/cache/ttl-cache';
import { CircuitBreakerOpenError } from '@/lib/http/circuit-breaker';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  PetrolimexPayload,
} from '@/lib/schemas/api';
import {
  FORCE_REFRESH_COOLDOWN_MS,
  cdnCacheHeaders,
  enforceApiRateLimit,
} from '@/lib/security/api-guards';
import {
  SEED_PETROLIMEX_SNAPSHOT,
  fetchLivePetrolimex,
} from '@/lib/scrapers/petrolimex';

export const dynamic = 'force-dynamic';

const PETROLIMEX_CACHE_KEY = 'petrolimex:latest';

export async function GET(
  request: NextRequest,
): Promise<NextResponse<ApiSuccessResponse<PetrolimexPayload> | ApiErrorResponse>> {
  const rateLimited = enforceApiRateLimit(request, 'petrolimex');
  if (rateLimited) {
    return rateLimited;
  }

  const requestedRefresh = request.nextUrl.searchParams.get('refresh') === '1';
  const cached = petrolimexCache.getEntry(PETROLIMEX_CACHE_KEY);
  const allowForceRefresh =
    requestedRefresh &&
    (!cached || Date.now() - cached.createdAt >= FORCE_REFRESH_COOLDOWN_MS);

  if (cached && cached.fresh && !allowForceRefresh) {
    return NextResponse.json(
      {
        data: cached.value,
        updatedAt: new Date(cached.createdAt).toISOString(),
        source: 'cache',
      },
      { headers: cdnCacheHeaders(7200, { forceRefresh: requestedRefresh }) },
    );
  }

  try {
    const livePayload = await fetchLivePetrolimex();
    const entry = petrolimexCache.set(PETROLIMEX_CACHE_KEY, livePayload);

    return NextResponse.json(
      {
        data: livePayload,
        updatedAt: new Date(entry.createdAt).toISOString(),
        source: 'live',
      },
      { headers: cdnCacheHeaders(7200, { forceRefresh: requestedRefresh }) },
    );
  } catch (error) {
    const circuitOpen = error instanceof CircuitBreakerOpenError;

    if (cached) {
      return NextResponse.json(
        {
          data: cached.value,
          updatedAt: new Date(cached.createdAt).toISOString(),
          source: 'stale-cache',
          stale: true,
          ...(circuitOpen ? { circuitOpen: true } : {}),
          warning:
            'Không thể cập nhật bảng giá trực tiếp từ Petrolimex; đang hiển thị dữ liệu đã lưu gần nhất.',
        },
        {
          headers: cdnCacheHeaders(7200, {
            forceRefresh: requestedRefresh,
            stale: true,
          }),
        },
      );
    }

    return NextResponse.json(
      {
        data: SEED_PETROLIMEX_SNAPSHOT,
        updatedAt: new Date().toISOString(),
        source: 'seed-fallback',
        stale: true,
        ...(circuitOpen ? { circuitOpen: true } : {}),
        warning:
          'Trang Petrolimex không phản hồi hoặc thay đổi cấu trúc; đang hiển thị bảng giá tham chiếu gần nhất.',
      },
      {
        headers: cdnCacheHeaders(7200, {
          forceRefresh: requestedRefresh,
          stale: true,
        }),
      },
    );
  }
}
