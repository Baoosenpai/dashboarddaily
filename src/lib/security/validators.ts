import { z } from 'zod';

export const MAX_HTTPS_URL_LENGTH = 2048;
export const MAX_WALLPAPER_FILE_BYTES = 5 * 1024 * 1024;

const SAFE_RASTER_DATA_URL_REGEX =
  /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i;

const FORBIDDEN_OBJECT_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

/**
 * Checks that a string represents an HTTPS URL without leading/trailing whitespace.
 * Intended for schema-level scheme enforcement (rejecting javascript:, data:, http:, etc.).
 */
export function isHttpsUrl(value: string): boolean {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > MAX_HTTPS_URL_LENGTH ||
    value !== value.trim()
  ) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export const HttpsUrlSchema = z
  .string()
  .max(MAX_HTTPS_URL_LENGTH)
  .refine(isHttpsUrl, {
    message: 'URL phải sử dụng giao thức https:// hợp lệ.',
  });

/**
 * Ensures wallpaper Data URLs are strictly base64 raster images (never SVG or external URLs).
 */
export function isSafeRasterDataUrl(value: string): boolean {
  if (typeof value !== 'string' || value.length === 0) {
    return false;
  }
  return SAFE_RASTER_DATA_URL_REGEX.test(value);
}

/**
 * Verifies the leading 12 magic bytes of an image file match PNG, JPEG, WebP, GIF, or AVIF.
 */
export function hasValidRasterImageMagicBytes(
  header: ArrayBuffer | Uint8Array,
): boolean {
  const bytes = header instanceof Uint8Array ? header : new Uint8Array(header);

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true;
  }

  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return true;
  }

  // GIF: GIF87a / GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return true;
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }

  // AVIF: ....ftypavif / ....ftypavis
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70 &&
    bytes[8] === 0x61 &&
    bytes[9] === 0x76 &&
    bytes[10] === 0x69 &&
    (bytes[11] === 0x66 || bytes[11] === 0x73)
  ) {
    return true;
  }

  return false;
}

/**
 * Iteratively checks parsed JSON values for dangerous prototype-pollution keys
 * (__proto__, constructor, prototype) or excessive nesting depth.
 */
export function hasForbiddenObjectKeys(
  root: unknown,
  maxDepth = 32,
): boolean {
  const stack: Array<{ value: unknown; depth: number }> = [
    { value: root, depth: 0 },
  ];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current.depth > maxDepth) {
      return true;
    }

    const { value, depth } = current;
    if (typeof value !== 'object' || value === null) {
      continue;
    }

    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i += 1) {
        stack.push({ value: value[i], depth: depth + 1 });
      }
      continue;
    }

    const record = value as Record<string, unknown>;
    for (const key of Object.getOwnPropertyNames(record)) {
      if (FORBIDDEN_OBJECT_KEYS.has(key)) {
        return true;
      }
      stack.push({ value: record[key], depth: depth + 1 });
    }
  }

  return false;
}
