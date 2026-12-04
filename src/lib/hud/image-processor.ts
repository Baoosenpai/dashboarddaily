import { MAX_WALLPAPER_STORAGE_CHARS } from '@/lib/schemas/dashboard';
import {
  MAX_WALLPAPER_FILE_BYTES,
  hasValidRasterImageMagicBytes,
  isSafeRasterDataUrl,
} from '@/lib/security/validators';

export const WALLPAPER_EXPORT_WIDTH = 480;
export const WALLPAPER_EXPORT_HEIGHT = 860;
export const MAX_COMPRESSED_WALLPAPER_BYTES = 150 * 1024;
export const MAX_CUSTOM_FRAME_WIDTH = 460;

export interface WallpaperCropSpec {
  zoom: number;
  panX: number; // [-1, 1]
  panY: number; // [-1, 1]
}

export function clampUnitPan(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(2.5, value));
}

export function computeCoverCropPlacement(
  naturalWidth: number,
  naturalHeight: number,
  targetWidth: number,
  targetHeight: number,
  crop: WallpaperCropSpec,
): { drawX: number; drawY: number; drawWidth: number; drawHeight: number } {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const zoom = clampZoom(crop.zoom);
  const panX = clampUnitPan(crop.panX);
  const panY = clampUnitPan(crop.panY);

  const coverScale = Math.max(targetWidth / safeW, targetHeight / safeH);
  const drawWidth = safeW * coverScale * zoom;
  const drawHeight = safeH * coverScale * zoom;
  const maxShiftX = Math.max(0, (drawWidth - targetWidth) / 2);
  const maxShiftY = Math.max(0, (drawHeight - targetHeight) / 2);

  return {
    drawX: (targetWidth - drawWidth) / 2 + panX * maxShiftX,
    drawY: (targetHeight - drawHeight) / 2 + panY * maxShiftY,
    drawWidth,
    drawHeight,
  };
}

const ALLOWED_RASTER_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export async function validateRasterImageFile(
  file: File,
  maxBytes = MAX_WALLPAPER_FILE_BYTES,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!ALLOWED_RASTER_MIME_TYPES.has(file.type.toLowerCase())) {
    return {
      ok: false,
      error: 'Vui lòng chọn tệp ảnh hợp lệ (PNG, JPEG hoặc WebP).',
    };
  }

  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `Tệp ảnh vượt quá giới hạn tối đa ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    };
  }

  const magicBuffer = await file
    .slice(0, 12)
    .arrayBuffer()
    .catch(() => null);
  if (!magicBuffer || !hasValidRasterImageMagicBytes(magicBuffer)) {
    return {
      ok: false,
      error:
        'Tệp không khớp chữ ký ảnh raster hợp lệ (PNG, JPEG hoặc WebP).',
    };
  }

  return { ok: true };
}

function estimateBase64DecodedBytes(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) return Number.POSITIVE_INFINITY;
  const b64 = dataUrl.slice(commaIndex + 1);
  return Math.floor((b64.length * 3) / 4);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });
}

export async function renderCroppedWallpaperDataUrl(
  sourceUrl: string,
  crop: WallpaperCropSpec,
): Promise<string | null> {
  const img = await loadImageElement(sourceUrl).catch(() => null);
  if (!img || img.naturalWidth < 1 || img.naturalHeight < 1) {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = WALLPAPER_EXPORT_WIDTH;
  canvas.height = WALLPAPER_EXPORT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const { drawX, drawY, drawWidth, drawHeight } = computeCoverCropPlacement(
    img.naturalWidth,
    img.naturalHeight,
    WALLPAPER_EXPORT_WIDTH,
    WALLPAPER_EXPORT_HEIGHT,
    crop,
  );

  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, WALLPAPER_EXPORT_WIDTH, WALLPAPER_EXPORT_HEIGHT);
  ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

  const candidates: Array<[string, number]> = [
    ['image/webp', 0.84],
    ['image/webp', 0.72],
    ['image/webp', 0.58],
    ['image/webp', 0.45],
    ['image/jpeg', 0.82],
    ['image/jpeg', 0.68],
    ['image/jpeg', 0.54],
  ];

  for (const [mime, quality] of candidates) {
    const dataUrl = canvas.toDataURL(mime, quality);
    if (
      isSafeRasterDataUrl(dataUrl) &&
      dataUrl.length <= MAX_WALLPAPER_STORAGE_CHARS &&
      estimateBase64DecodedBytes(dataUrl) <= MAX_COMPRESSED_WALLPAPER_BYTES
    ) {
      return dataUrl;
    }
  }

  const fallback = canvas.toDataURL('image/jpeg', 0.45);
  return isSafeRasterDataUrl(fallback) &&
    fallback.length <= MAX_WALLPAPER_STORAGE_CHARS
    ? fallback
    : null;
}

export async function compressCustomFrameFile(
  file: File,
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  const valid = await validateRasterImageFile(file, 8 * 1024 * 1024);
  if (!valid.ok) {
    return valid;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl).catch(() => null);
    if (!img || img.naturalWidth < 1 || img.naturalHeight < 1) {
      return { ok: false, error: 'Không thể giải mã tệp ảnh khung đã chọn.' };
    }

    const targetWidth = Math.min(img.naturalWidth, MAX_CUSTOM_FRAME_WIDTH);
    const scale = targetWidth / img.naturalWidth;
    const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, error: 'Trình duyệt không hỗ trợ xử lý Canvas.' };
    }

    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const attempts = [
      canvas.toDataURL('image/webp', 0.9),
      canvas.toDataURL('image/webp', 0.78),
      canvas.toDataURL('image/png'),
    ];

    for (const candidate of attempts) {
      if (
        isSafeRasterDataUrl(candidate) &&
        candidate.length <= MAX_WALLPAPER_STORAGE_CHARS
      ) {
        return { ok: true, dataUrl: candidate };
      }
    }

    return {
      ok: false,
      error: 'Ảnh khung sau nén vẫn vượt giới hạn lưu trữ trình duyệt (~260 KB).',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
