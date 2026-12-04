import { NextRequest, NextResponse } from 'next/server';
import { stockCache } from '@/lib/cache/ttl-cache';
import { CircuitBreakerOpenError } from '@/lib/http/circuit-breaker';
import { SafeFetchError } from '@/lib/http/safe-fetch';
import {
  StocksPayloadSchema,
  StocksQuerySchema,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type StockQuoteItem,
  type StocksPayload,
} from '@/lib/schemas/api';
import {
  FORCE_REFRESH_COOLDOWN_MS,
  apiErrorResponse,
  cdnCacheHeaders,
  enforceApiRateLimit,
} from '@/lib/security/api-guards';
import {
  fetchYahooStockQuote,
  normalizeYahooStockSymbol,
} from '@/lib/scrapers/stocks';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
): Promise<NextResponse<ApiSuccessResponse<StocksPayload> | ApiErrorResponse>> {
  const rateLimited = enforceApiRateLimit(request, 'stocks');
  if (rateLimited) {
    return rateLimited;
  }

  const rawSymbols = request.nextUrl.searchParams.get('symbols') ?? '';
  const requestedRefresh = request.nextUrl.searchParams.get('refresh') === '1';

  const splitSymbols = Array.from(
    new Set(
      rawSymbols
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length > 0),
    ),
  );

  const parsedQuery = StocksQuerySchema.safeParse({ symbols: splitSymbols });
  if (!parsedQuery.success) {
    return apiErrorResponse(
      'VALIDATION_ERROR',
      'Danh sách mã chứng khoán phải có từ 1 đến 3 mã hợp lệ.',
      400,
    );
  }

  const symbols = parsedQuery.data.symbols;
  const items: StockQuoteItem[] = [];
  const unavailableSymbols: string[] = [];
  let anyLive = false;
  let anyCached = false;
  let anyStale = false;
  let anyCircuitOpen = false;
  let oldestTimestampMs = Date.now();
  let lastError: unknown = null;

  await Promise.all(
    symbols.map(async (rawSymbol) => {
      const { displaySymbol, yahooSymbol } = normalizeYahooStockSymbol(rawSymbol);
      const cached = stockCache.getEntry(yahooSymbol);
      const allowForceRefresh =
        requestedRefresh &&
        (!cached || Date.now() - cached.createdAt >= FORCE_REFRESH_COOLDOWN_MS);

      if (cached && cached.fresh && !allowForceRefresh) {
        anyCached = true;
        oldestTimestampMs = Math.min(oldestTimestampMs, cached.createdAt);
        items.push({ ...cached.value, symbol: displaySymbol });
        return;
      }

      try {
        const quote = await fetchYahooStockQuote(rawSymbol);
        const entry = stockCache.set(yahooSymbol, quote);
        anyLive = true;
        oldestTimestampMs = Math.min(oldestTimestampMs, entry.createdAt);
        items.push(quote);
      } catch (err) {
        lastError = err;
        if (err instanceof CircuitBreakerOpenError) {
          anyCircuitOpen = true;
        }
        if (cached) {
          anyStale = true;
          oldestTimestampMs = Math.min(oldestTimestampMs, cached.createdAt);
          items.push({
            ...cached.value,
            symbol: displaySymbol,
            stale: true,
          });
        } else {
          unavailableSymbols.push(displaySymbol);
        }
      }
    }),
  );

  // Preserve requested symbol order
  const orderIndex = new Map<string, number>();
  symbols.forEach((sym, idx) => {
    orderIndex.set(normalizeYahooStockSymbol(sym).displaySymbol, idx);
  });
  items.sort(
    (a, b) =>
      (orderIndex.get(a.symbol) ?? 99) - (orderIndex.get(b.symbol) ?? 99),
  );

  if (items.length === 0) {
    if (lastError instanceof CircuitBreakerOpenError) {
      return apiErrorResponse(
        'UPSTREAM_ERROR',
        'Nguồn Yahoo Finance đang tạm ngưng kiểm tra tự động do lỗi liên tiếp.',
        503,
      );
    }
    if (lastError instanceof SafeFetchError) {
      const status = lastError.code === 'UPSTREAM_TIMEOUT' ? 504 : 502;
      return apiErrorResponse(lastError.code, lastError.message, status);
    }
    return apiErrorResponse(
      'UPSTREAM_ERROR',
      'Không thể tải dữ liệu chứng khoán từ Yahoo Finance.',
      502,
    );
  }

  const payload = StocksPayloadSchema.parse({
    items,
    ...(unavailableSymbols.length > 0 ? { unavailableSymbols } : {}),
  });

  const source = anyStale
    ? 'stale-cache'
    : anyLive
      ? 'live'
      : anyCached
        ? 'cache'
        : 'live';

  const warnings: string[] = [];
  if (anyCircuitOpen) {
    warnings.push('Nguồn chứng khoán đang tạm mở circuit breaker; dùng cache gần nhất.');
  } else if (anyStale) {
    warnings.push('Một số mã chứng khoán đang hiển thị dữ liệu cache cũ.');
  }
  if (unavailableSymbols.length > 0) {
    warnings.push(
      `Không tìm thấy hoặc không thể tải mã: ${unavailableSymbols.join(', ')}.`,
    );
  }

  return NextResponse.json(
    {
      data: payload,
      updatedAt: new Date(oldestTimestampMs).toISOString(),
      source,
      ...(anyStale ? { stale: true } : {}),
      ...(anyCircuitOpen ? { circuitOpen: true } : {}),
      ...(warnings.length > 0 ? { warning: warnings.join(' ') } : {}),
    },
    {
      headers: cdnCacheHeaders(600, {
        forceRefresh: requestedRefresh,
        stale: anyStale,
      }),
    },
  );
}
