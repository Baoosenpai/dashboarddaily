import { NextRequest, NextResponse } from 'next/server';
import {
  PcSearchQueryModelSchema,
  type ApiErrorResponse,
  type PcSearchHealthResponse,
} from '@/lib/schemas/api';
import {
  apiErrorResponse,
  enforceApiRateLimit,
} from '@/lib/security/api-guards';
import { probeAllPcSources } from '@/lib/scrapers/pc-search';

export const dynamic = 'force-dynamic';

const DEFAULT_PROBE_MODEL = 'Kingston Fury Beast 16GB DDR5';

export async function GET(
  request: NextRequest,
): Promise<NextResponse<PcSearchHealthResponse | ApiErrorResponse>> {
  const rateLimited = enforceApiRateLimit(request, 'pc-price-health');
  if (rateLimited) {
    return rateLimited;
  }

  const rawParam = request.nextUrl.searchParams.get('model');
  const trimmedParam = rawParam?.trim() ?? '';

  let targetModel = DEFAULT_PROBE_MODEL;
  if (trimmedParam.length > 0) {
    const parsedModel = PcSearchQueryModelSchema.safeParse(trimmedParam);
    if (!parsedModel.success) {
      return apiErrorResponse(
        'VALIDATION_ERROR',
        parsedModel.error.issues[0]?.message ??
          'Tên model kiểm tra phải từ 2 đến 100 ký tự.',
        400,
      );
    }
    targetModel = parsedModel.data;
  }

  try {
    const report = await probeAllPcSources(targetModel);
    return NextResponse.json(report, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return apiErrorResponse(
      'UPSTREAM_ERROR',
      'Không thể chạy kiểm tra nguồn linh kiện PC lúc này.',
      502,
    );
  }
}
