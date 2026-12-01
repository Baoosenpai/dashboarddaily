import {
  YoutubeOembedResponseSchema,
  type ApiErrorResponse,
} from '@/lib/schemas/api';
import type { MusicTrackItem } from '@/lib/schemas/widgets';

export type FetchTrackMetadataResult =
  | {
      ok: true;
      item: MusicTrackItem;
    }
  | {
      ok: false;
      error: string;
    };

export function createMusicTrackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `yt-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `yt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function fetchYouTubeTrackFromOembed(
  canonicalUrl: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<FetchTrackMetadataResult> {
  try {
    const res = await fetchFn(
      `/api/music/oembed?url=${encodeURIComponent(canonicalUrl)}`,
      { method: 'GET', cache: 'no-store' },
    );
    let rawJson: unknown = null;
    try {
      rawJson = await res.json();
    } catch {
      rawJson = null;
    }

    if (
      !res.ok ||
      (typeof rawJson === 'object' && rawJson !== null && 'error' in rawJson)
    ) {
      const errBody = rawJson as Partial<ApiErrorResponse>;
      return {
        ok: false,
        error:
          errBody.error?.message ??
          'Không thể lấy thông tin bài hát từ YouTube.',
      };
    }

    const parsedMeta = YoutubeOembedResponseSchema.safeParse(rawJson);
    if (!parsedMeta.success) {
      return {
        ok: false,
        error: 'Dữ liệu metadata YouTube không hợp lệ.',
      };
    }

    return {
      ok: true,
      item: {
        id: createMusicTrackId(),
        videoId: parsedMeta.data.videoId,
        title: parsedMeta.data.title,
        authorName: parsedMeta.data.authorName || 'YouTube',
        thumbnailUrl: parsedMeta.data.thumbnailUrl,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Lỗi kết nối khi lấy thông tin bài hát YouTube.',
    };
  }
}

export async function fetchYouTubeTracksBatch(
  canonicalUrls: readonly string[],
  options?: {
    concurrency?: number;
    fetchFn?: typeof fetch;
  },
): Promise<{
  items: MusicTrackItem[];
  errors: string[];
}> {
  const concurrency = Math.max(1, options?.concurrency ?? 3);
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  const results: Array<FetchTrackMetadataResult | null> = new Array(
    canonicalUrls.length,
  ).fill(null);

  let nextIdx = 0;
  async function worker() {
    while (nextIdx < canonicalUrls.length) {
      const idx = nextIdx;
      nextIdx += 1;
      const url = canonicalUrls[idx];
      if (!url) continue;
      results[idx] = await fetchYouTubeTrackFromOembed(url, fetchFn);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, canonicalUrls.length) },
    () => worker(),
  );
  await Promise.all(workers);

  const items: MusicTrackItem[] = [];
  const errors: string[] = [];
  for (const res of results) {
    if (!res) continue;
    if (res.ok) {
      items.push(res.item);
    } else {
      errors.push(res.error);
    }
  }

  return { items, errors };
}
