import { NextRequest, NextResponse } from 'next/server';
import { pcPriceCache } from '@/lib/cache/ttl-cache';
import { SafeFetchError, assertSafeExternalUrl } from '@/lib/http/safe-fetch';
import {
  PcPriceRequestSchema,
  type ApiErrorCode,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type PcPricePayload,
} from '@/lib/schemas/api';
import { scrapePcPrice } from '@/lib/scrapers/pc-price';

export const dynamic = 'force-dynamic';

function errorResponse(
  code: ApiErrorCode,
  message: string,
  status: number,
  details?: unknown,
): NextResponse<ApiErrorResponse> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status },
  );
}

export async function POST(
  request: NextRequest,
): Promise<NextResponse<ApiSuccessResponse<PcPricePayload> | ApiErrorResponse>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(
      'VALIDATION_ERROR',
      'Nội dung yêu cầu không phải JSON hợp lệ.',
      400,
    );
  }

  const parsed = PcPriceRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      'VALIDATION_ERROR',
      'URL sản phẩm không hợp lệ.',
      400,
      parsed.error.issues,
    );
  }

  let safeUrl: URL;
  try {
    safeUrl = await assertSafeExternalUrl(parsed.data.url);
  } catch (error) {
    if (error instanceof SafeFetchError) {
      return errorResponse(error.code, error.message, 400);
    }
    return errorResponse('SSRF_BLOCKED', 'URL không đạt kiểm tra bảo mật.', 400);
  }

  const cacheKey = safeUrl.toString();
  const cached = pcPriceCache.getEntry(cacheKey);
  if (cached && cached.fresh) {
    return NextResponse.json({
      data: cached.value,
      updatedAt: new Date(cached.createdAt).toISOString(),
      source: 'cache',
    });
  }

  try {
    const payload = await scrapePcPrice(cacheKey);
    const entry = pcPriceCache.set(cacheKey, payload);

    return NextResponse.json({
      data: payload,
      updatedAt: new Date(entry.createdAt).toISOString(),
      source: 'live',
    });
  } catch (error) {
    if (cached) {
      return NextResponse.json({
        data: cached.value,
        updatedAt: new Date(cached.createdAt).toISOString(),
        source: 'stale-cache',
        stale: true,
        warning:
          'Không thể cập nhật giá mới từ cửa hàng; đang hiển thị giá đã lưu gần nhất.',
      });
    }

    if (error instanceof SafeFetchError) {
      if (error.code === 'BLOCKED_OR_DYNAMIC') {
        return errorResponse('BLOCKED_OR_DYNAMIC', error.message, 422);
      }
      if (error.code === 'SSRF_BLOCKED' || error.code === 'VALIDATION_ERROR') {
        return errorResponse(error.code, error.message, 400);
      }
      if (error.code === 'PAYLOAD_TOO_LARGE') {
        return errorResponse(error.code, error.message, 413);
      }
      if (error.code === 'UPSTREAM_TIMEOUT') {
        return errorResponse(error.code, error.message, 504);
      }
      return errorResponse(error.code, error.message, 502);
    }

    return errorResponse(
      'UPSTREAM_ERROR',
      'Không thể lấy giá sản phẩm từ URL đã cung cấp.',
      502,
    );
  }
}
