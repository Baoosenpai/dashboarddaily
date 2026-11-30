import { NextRequest, NextResponse } from 'next/server';
import { pcSearchCache } from '@/lib/cache/ttl-cache';
import {
  PcSearchQueryModelSchema,
  type ApiErrorResponse,
  type PcSearchResponse,
} from '@/lib/schemas/api';
import {
  FORCE_REFRESH_COOLDOWN_MS,
  apiErrorResponse,
  enforceApiRateLimit,
} from '@/lib/security/api-guards';
import { searchPcModelPrices } from '@/lib/scrapers/pc-search';

export const dynamic = 'force-dynamic';

const PC_SEARCH_CACHE_CONTROL =
  'public, max-age=0, s-maxage=21600, stale-while-revalidate=86400';

function searchResponseHeaders(options?: {
  forceRefresh?: boolean;
  stale?: boolean;
}): HeadersInit {
  if (options?.forceRefresh || options?.stale) {
    return { 'Cache-Control': 'no-store' };
  }
  return { 'Cache-Control': PC_SEARCH_CACHE_CONTROL };
}

export async function GET(
  request: NextRequest,
): Promise<NextResponse<PcSearchResponse | ApiErrorResponse>> {
  const rateLimited = enforceApiRateLimit(request, 'pc-price');
  if (rateLimited) {
    return rateLimited;
  }

  const rawModel = request.nextUrl.searchParams.get('model') ?? '';
  const parsedModel = PcSearchQueryModelSchema.safeParse(rawModel);
  if (!parsedModel.success) {
    return apiErrorResponse(
      'VALIDATION_ERROR',
      parsedModel.error.issues[0]?.message ??
        'Tên model tìm kiếm phải từ 2 đến 100 ký tự.',
      400,
    );
  }

  const model = parsedModel.data;
  const cacheKey = model.toLowerCase();
  const requestedRefresh = request.nextUrl.searchParams.get('refresh') === '1';
  const cachedEntry = pcSearchCache.getEntry(cacheKey);

  const allowForceRefresh =
    requestedRefresh &&
    (!cachedEntry || Date.now() - cachedEntry.createdAt >= FORCE_REFRESH_COOLDOWN_MS);

  if (cachedEntry && cachedEntry.fresh && !allowForceRefresh) {
    return NextResponse.json(
      {
        ...cachedEntry.value,
        cached: true,
      },
      { headers: searchResponseHeaders({ forceRefresh: requestedRefresh }) },
    );
  }

  try {
    const liveResult = await searchPcModelPrices(model);

    if (liveResult.summary.matchedCount > 0) {
      pcSearchCache.set(cacheKey, liveResult);
      return NextResponse.json(
        {
          ...liveResult,
          cached: false,
        },
        { headers: searchResponseHeaders({ forceRefresh: requestedRefresh }) },
      );
    }

    if (cachedEntry && cachedEntry.value.summary.matchedCount > 0) {
      return NextResponse.json(
        {
          ...cachedEntry.value,
          cached: true,
          stale: true,
        },
        { headers: searchResponseHeaders({ forceRefresh: requestedRefresh, stale: true }) },
      );
    }

    return NextResponse.json(
      {
        ...liveResult,
        cached: false,
      },
      { headers: searchResponseHeaders({ stale: true }) },
    );
  } catch {
    if (cachedEntry && cachedEntry.value.summary.matchedCount > 0) {
      return NextResponse.json(
        {
          ...cachedEntry.value,
          cached: true,
          stale: true,
        },
        { headers: searchResponseHeaders({ forceRefresh: requestedRefresh, stale: true }) },
      );
    }

    return apiErrorResponse(
      'UPSTREAM_ERROR',
      'Không thể tìm giá linh kiện từ các cửa hàng lúc này.',
      502,
    );
  }
}
