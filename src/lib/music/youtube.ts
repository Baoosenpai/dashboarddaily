export const YOUTUBE_ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

export const YOUTUBE_THUMBNAIL_ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'i.ytimg.com',
  'i9.ytimg.com',
  'img.youtube.com',
]);

const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export type ParsedYouTubeUrlResult =
  | {
      ok: true;
      videoId: string;
      canonicalUrl: string;
    }
  | {
      ok: false;
      error: string;
    };

export function isValidYouTubeVideoId(videoId: string): boolean {
  return YOUTUBE_VIDEO_ID_REGEX.test(videoId);
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function sanitizeYouTubeThumbnailUrl(
  rawUrl: unknown,
  videoId: string,
): string {
  if (typeof rawUrl === 'string') {
    try {
      const parsed = new URL(rawUrl.trim());
      if (
        parsed.protocol === 'https:' &&
        parsed.username === '' &&
        parsed.password === '' &&
        parsed.port === '' &&
        YOUTUBE_THUMBNAIL_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())
      ) {
        return parsed.toString();
      }
    } catch {
      // Fall back to deterministic i.ytimg.com thumbnail URL
    }
  }
  return getYouTubeThumbnailUrl(videoId);
}

/**
 * Parses and strictly validates HTTPS YouTube URLs across youtube.com, www.youtube.com,
 * m.youtube.com, music.youtube.com (watch/shorts/live/embed) and youtu.be/<id>.
 */
export function parseYouTubeUrl(rawInput: string): ParsedYouTubeUrlResult {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'URL YouTube phải là chuỗi hợp lệ.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 500) {
    return { ok: false, error: 'URL YouTube không hợp lệ hoặc quá dài.' };
  }

  if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) {
    return { ok: false, error: 'Giao thức URL không an toàn.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Định dạng URL YouTube không hợp lệ.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Chỉ chấp nhận liên kết YouTube HTTPS.' };
  }

  if (
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.port !== '' ||
    /^https:\/\/[^/?#]*@/i.test(trimmed)
  ) {
    return { ok: false, error: 'Liên kết YouTube chứa thành phần không hợp lệ.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!YOUTUBE_ALLOWED_HOSTS.has(hostname)) {
    return {
      ok: false,
      error: 'Chỉ hỗ trợ liên kết từ tên miền YouTube chính thức.',
    };
  }

  let candidateId: string | null = null;
  const pathSegments = parsed.pathname.split('/').filter(Boolean);

  if (hostname === 'youtu.be') {
    candidateId = pathSegments[0] ?? null;
  } else if (
    parsed.pathname === '/watch' ||
    parsed.pathname === '/watch/' ||
    parsed.pathname === '/'
  ) {
    candidateId = parsed.searchParams.get('v');
  } else if (
    pathSegments[0] === 'shorts' ||
    pathSegments[0] === 'live' ||
    pathSegments[0] === 'embed'
  ) {
    candidateId = pathSegments[1] ?? null;
  }

  if (!candidateId || !isValidYouTubeVideoId(candidateId)) {
    return {
      ok: false,
      error: 'Không tìm thấy mã video YouTube 11 ký tự hợp lệ trong liên kết.',
    };
  }

  return {
    ok: true,
    videoId: candidateId,
    canonicalUrl: `https://www.youtube.com/watch?v=${candidateId}`,
  };
}

export function parseYouTubeVideoId(rawInput: string): string | null {
  const parsed = parseYouTubeUrl(rawInput);
  return parsed.ok ? parsed.videoId : null;
}

export interface ParsedYouTubeBatchItem {
  videoId: string;
  canonicalUrl: string;
}

export interface ParsedBatchYouTubeUrlsResult {
  validUrls: ParsedYouTubeBatchItem[];
  invalidCount: number;
}

const WRAPPER_CHARS = new Set(['"', "'", '<', '>', '(', ')', '[', ']', '{', '}']);

function stripOuterWrapperChars(rawToken: string): string {
  let start = 0;
  let end = rawToken.length;
  while (start < end && WRAPPER_CHARS.has(rawToken[start] ?? '')) {
    start += 1;
  }
  while (end > start && WRAPPER_CHARS.has(rawToken[end - 1] ?? '')) {
    end -= 1;
  }
  return rawToken.slice(start, end);
}

/**
 * Splits multi-link input pasted by users (newlines, commas, whitespace),
 * validates every candidate strictly via parseYouTubeUrl, and deduplicates by videoId.
 */
export function parseMultipleYouTubeUrls(
  rawInput: string,
): ParsedBatchYouTubeUrlsResult {
  if (typeof rawInput !== 'string') {
    return { validUrls: [], invalidCount: 0 };
  }

  // Separate back-to-back pasted URLs (e.g. from single-line inputs that strip newlines)
  const normalizedInput = rawInput.replace(/(?!^)(https?:\/\/)/gi, ' $1');

  const tokens = normalizedInput
    .split(/[\s,;]+/)
    .map((part) => stripOuterWrapperChars(part.trim()))
    .filter(Boolean);

  const seenVideoIds = new Set<string>();
  const validUrls: ParsedYouTubeBatchItem[] = [];
  let invalidCount = 0;

  for (const token of tokens) {
    const parsed = parseYouTubeUrl(token);
    if (!parsed.ok) {
      invalidCount += 1;
      continue;
    }
    if (seenVideoIds.has(parsed.videoId)) {
      continue;
    }
    seenVideoIds.add(parsed.videoId);
    validUrls.push({
      videoId: parsed.videoId,
      canonicalUrl: parsed.canonicalUrl,
    });
  }

  return { validUrls, invalidCount };
}
