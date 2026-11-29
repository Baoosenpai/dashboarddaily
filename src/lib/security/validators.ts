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
