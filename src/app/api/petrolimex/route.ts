import { NextRequest, NextResponse } from 'next/server';
import { petrolimexCache } from '@/lib/cache/ttl-cache';
import type {
  ApiSuccessResponse,
  PetrolimexPayload,
} from '@/lib/schemas/api';
import {
  SEED_PETROLIMEX_SNAPSHOT,
  fetchLivePetrolimex,
} from '@/lib/scrapers/petrolimex';

export const dynamic = 'force-dynamic';

const PETROLIMEX_CACHE_KEY = 'petrolimex:latest';

export async function GET(
  request: NextRequest,
): Promise<NextResponse<ApiSuccessResponse<PetrolimexPayload>>> {
  const forceRefresh = request.nextUrl.searchParams.get('refresh') === '1';
  const cached = petrolimexCache.getEntry(PETROLIMEX_CACHE_KEY);

  if (cached && cached.fresh && !forceRefresh) {
    return NextResponse.json({
      data: cached.value,
      updatedAt: new Date(cached.createdAt).toISOString(),
      source: 'cache',
    });
  }

  try {
    const livePayload = await fetchLivePetrolimex();
    const entry = petrolimexCache.set(PETROLIMEX_CACHE_KEY, livePayload);

    return NextResponse.json({
      data: livePayload,
      updatedAt: new Date(entry.createdAt).toISOString(),
      source: 'live',
    });
  } catch {
    if (cached) {
      return NextResponse.json({
        data: cached.value,
        updatedAt: new Date(cached.createdAt).toISOString(),
        source: 'stale-cache',
        stale: true,
        warning:
          'Không thể cập nhật bảng giá trực tiếp từ Petrolimex; đang hiển thị dữ liệu đã lưu gần nhất.',
      });
    }

    return NextResponse.json({
      data: SEED_PETROLIMEX_SNAPSHOT,
      updatedAt: new Date().toISOString(),
      source: 'seed-fallback',
      stale: true,
      warning:
        'Trang Petrolimex không phản hồi hoặc thay đổi cấu trúc; đang hiển thị bảng giá tham chiếu gần nhất.',
    });
  }
}
