import { NextRequest, NextResponse } from 'next/server';
import { musicOembedCache } from '@/lib/cache/ttl-cache';
import { safeFetchText, SafeFetchError } from '@/lib/http/safe-fetch';
import {
  parseYouTubeUrl,
  sanitizeYouTubeThumbnailUrl,
} from '@/lib/music/youtube';
import {
  YoutubeOembedQuerySchema,
  type ApiErrorResponse,
  type YoutubeOembedCacheEntry,
  type YoutubeOembedResponse,
} from '@/lib/schemas/api';
import {
  apiErrorResponse,
  enforceApiRateLimit,
} from '@/lib/security/api-guards';

export const dynamic = 'force-dynamic';

const MUSIC_OEMBED_CACHE_CONTROL =
  'public, max-age=0, s-maxage=86400, stale-while-revalidate=172800';

export async function GET(
  request: NextRequest,
): Promise<NextResponse<YoutubeOembedResponse | ApiErrorResponse>> {
  const rateLimited = enforceApiRateLimit(request, 'music-oembed');
  if (rateLimited) {
    return rateLimited;
  }

  const rawUrlParam = request.nextUrl.searchParams.get('url') ?? '';
  const queryCheck = YoutubeOembedQuerySchema.safeParse({ url: rawUrlParam.trim() });
  if (!queryCheck.success) {
    return apiErrorResponse(
      'VALIDATION_ERROR',
      queryCheck.error.issues[0]?.message ?? 'URL YouTube không hợp lệ.',
      400,
    );
  }

  const parsedUrl = parseYouTubeUrl(queryCheck.data.url);
  if (!parsedUrl.ok) {
    return apiErrorResponse('VALIDATION_ERROR', parsedUrl.error, 400);
  }

  const { videoId, canonicalUrl } = parsedUrl;
  const cachedEntry = musicOembedCache.getEntry(videoId);

  if (cachedEntry?.fresh) {
    return NextResponse.json(
      {
        ...cachedEntry.value,
        cached: true,
      },
      { headers: { 'Cache-Control': MUSIC_OEMBED_CACHE_CONTROL } },
    );
  }

  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;

  try {
    const response = await safeFetchText(oembedUrl, {
      timeoutMs: 5000,
      maxBytes: 200_000,
      headers: {
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      if (cachedEntry) {
        return NextResponse.json(
          {
            ...cachedEntry.value,
            cached: true,
            stale: true,
          },
          { headers: { 'Cache-Control': 'no-store' } },
        );
      }
      if (response.status === 401 || response.status === 403) {
        return apiErrorResponse(
          'PARSE_FAILED',
          'Video YouTube này bị chủ kênh tắt quyền nhúng phát bên ngoài.',
          403,
        );
      }
      if (response.status === 404) {
        return apiErrorResponse(
          'PARSE_FAILED',
          'Không tìm thấy video YouTube hoặc video đang ở chế độ riêng tư.',
          404,
        );
      }
      return apiErrorResponse(
        'UPSTREAM_ERROR',
        `Không thể tải thông tin bài hát (HTTP ${response.status}).`,
        502,
      );
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(response.text);
    } catch {
      return apiErrorResponse(
        'PARSE_FAILED',
        'Phản hồi metadata YouTube không đúng định dạng JSON.',
        502,
      );
    }

    if (typeof rawJson !== 'object' || rawJson === null) {
      return apiErrorResponse(
        'PARSE_FAILED',
        'Phản hồi metadata YouTube không hợp lệ.',
        502,
      );
    }

    const record = rawJson as Record<string, unknown>;
    const rawTitle = typeof record.title === 'string' ? record.title.trim() : '';
    const rawAuthor =
      typeof record.author_name === 'string' ? record.author_name.trim() : '';

    const entry: YoutubeOembedCacheEntry = {
      videoId,
      canonicalUrl,
      title: (rawTitle || `YouTube (${videoId})`).slice(0, 140),
      authorName: (rawAuthor || 'YouTube').slice(0, 80),
      thumbnailUrl: sanitizeYouTubeThumbnailUrl(record.thumbnail_url, videoId),
    };

    musicOembedCache.set(videoId, entry);

    return NextResponse.json(
      {
        ...entry,
        cached: false,
      },
      { headers: { 'Cache-Control': MUSIC_OEMBED_CACHE_CONTROL } },
    );
  } catch (err) {
    if (cachedEntry) {
      return NextResponse.json(
        {
          ...cachedEntry.value,
          cached: true,
          stale: true,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (err instanceof SafeFetchError && err.code === 'SSRF_BLOCKED') {
      return apiErrorResponse('SSRF_BLOCKED', err.message, 400);
    }

    if (err instanceof SafeFetchError && err.code === 'UPSTREAM_TIMEOUT') {
      return apiErrorResponse(
        'UPSTREAM_TIMEOUT',
        'Kết nối tới YouTube oEmbed quá thời gian chờ.',
        504,
      );
    }

    // Best-effort metadata fallback? No, surface clear upstream error when network completely fails and cache empty
    return apiErrorResponse(
      'UPSTREAM_ERROR',
      'Không thể tải metadata YouTube lúc này.',
      502,
    );
  }
}
