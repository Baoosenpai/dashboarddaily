import { NextRequest, NextResponse } from 'next/server';
import { goldCache } from '@/lib/cache/ttl-cache';
import { CircuitBreakerOpenError } from '@/lib/http/circuit-breaker';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  GoldPayload,
} from '@/lib/schemas/api';
import {
  FORCE_REFRESH_COOLDOWN_MS,
  cdnCacheHeaders,
  enforceApiRateLimit,
} from '@/lib/security/api-guards';
import { SEED_GOLD_SNAPSHOT, fetchLiveGold } from '@/lib/scrapers/gold';

export const dynamic = 'force-dynamic';

const GOLD_CACHE_KEY = 'gold:latest';

export async function GET(
  request: NextRequest,
): Promise<NextResponse<ApiSuccessResponse<GoldPayload> | ApiErrorResponse>> {
  const rateLimited = enforceApiRateLimit(request, 'gold');
  if (rateLimited) {
    return rateLimited;
  }

  const requestedRefresh = request.nextUrl.searchParams.get('refresh') === '1';
  const cached = goldCache.getEntry(GOLD_CACHE_KEY);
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
      { headers: cdnCacheHeaders(900, { forceRefresh: requestedRefresh }) },
    );
  }

  try {
    const liveResult = await fetchLiveGold(cached?.value ?? null);
    if (liveResult.allFresh) {
      const entry = goldCache.set(GOLD_CACHE_KEY, liveResult.payload);
      return NextResponse.json(
        {
          data: liveResult.payload,
          updatedAt: new Date(entry.createdAt).toISOString(),
          source: 'live',
        },
        { headers: cdnCacheHeaders(900, { forceRefresh: requestedRefresh }) },
      );
    }

    return NextResponse.json(
      {
        data: liveResult.payload,
        updatedAt: new Date().toISOString(),
        source: 'live',
        stale: true,
        ...(liveResult.circuitOpen ? { circuitOpen: true } : {}),
        warning: liveResult.warning,
      },
      {
        headers: cdnCacheHeaders(900, {
          forceRefresh: requestedRefresh,
          stale: true,
        }),
      },
    );
  } catch (error) {
    const circuitOpen = error instanceof CircuitBreakerOpenError;

    if (cached) {
      return NextResponse.json(
        {
          data: {
            world: { ...cached.value.world, stale: true },
            brands: cached.value.brands.map((brand) => ({ ...brand, stale: true })),
          },
          updatedAt: new Date(cached.createdAt).toISOString(),
          source: 'stale-cache',
          stale: true,
          ...(circuitOpen ? { circuitOpen: true } : {}),
          warning:
            'Không thể cập nhật giá vàng trực tiếp; đang hiển thị dữ liệu đã lưu gần nhất.',
        },
        {
          headers: cdnCacheHeaders(900, {
            forceRefresh: requestedRefresh,
            stale: true,
          }),
        },
      );
    }

    return NextResponse.json(
      {
        data: SEED_GOLD_SNAPSHOT,
        updatedAt: new Date().toISOString(),
        source: 'seed-fallback',
        stale: true,
        ...(circuitOpen ? { circuitOpen: true } : {}),
        warning:
          'Nguồn giá vàng không phản hồi hoặc thay đổi cấu trúc; đang hiển thị bảng giá tham chiếu.',
      },
      {
        headers: cdnCacheHeaders(900, {
          forceRefresh: requestedRefresh,
          stale: true,
        }),
      },
    );
  }
}
