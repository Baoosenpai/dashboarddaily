import { z } from 'zod';

export const ApiSourceSchema = z.enum([
  'live',
  'cache',
  'stale-cache',
  'seed-fallback',
  'manual',
]);
export type ApiSource = z.infer<typeof ApiSourceSchema>;

export const ApiErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'SSRF_BLOCKED',
  'UPSTREAM_TIMEOUT',
  'UPSTREAM_ERROR',
  'PARSE_FAILED',
  'BLOCKED_OR_DYNAMIC',
  'PAYLOAD_TOO_LARGE',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export interface ApiSuccessResponse<T> {
  data: T;
  updatedAt: string; // ISO-8601
  source: ApiSource;
  stale?: boolean;
  warning?: string;
}

export interface ApiErrorResponse {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
  };
}

// --- 1. Weather API (/api/weather?lat=...&lon=...) ---
export const WeatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  days: z.coerce.number().int().min(1).max(7).default(5),
});
export type WeatherQuery = z.infer<typeof WeatherQuerySchema>;

export const WeatherDailyItemSchema = z.object({
  date: z.string(), // YYYY-MM-DD
  weatherCode: z.number().int(),
  tempMax: z.number(),
  tempMin: z.number(),
  precipitationProbabilityMax: z.number().nullable(),
});
export type WeatherDailyItem = z.infer<typeof WeatherDailyItemSchema>;

export const WeatherPayloadSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string(),
  current: z.object({
    temperature: z.number(),
    apparentTemperature: z.number(),
    humidity: z.number(),
    windSpeed: z.number(),
    weatherCode: z.number().int(),
    observedAt: z.string(),
  }),
  daily: z.array(WeatherDailyItemSchema),
});
export type WeatherPayload = z.infer<typeof WeatherPayloadSchema>;

// --- 2. Petrolimex API (/api/petrolimex) ---
export const FuelPriceItemSchema = z.object({
  code: z.string(),
  name: z.string(),
  zone1Price: z.number().int().nonnegative(),
  zone2Price: z.number().int().nonnegative(),
});
export type FuelPriceItem = z.infer<typeof FuelPriceItemSchema>;

export const PetrolimexPayloadSchema = z.object({
  effectiveFrom: z.string(),
  currency: z.literal('VND'),
  unit: z.literal('lít'),
  items: z.array(FuelPriceItemSchema).min(1),
});
export type PetrolimexPayload = z.infer<typeof PetrolimexPayloadSchema>;

// --- 3. PC Price API (POST /api/pc-price) ---
export const PcPriceRequestSchema = z.object({
  url: z.string().url().max(2048),
});
export type PcPriceRequest = z.infer<typeof PcPriceRequestSchema>;

export const PcPricePayloadSchema = z.object({
  url: z.string().url(),
  shop: z.string(),
  productTitle: z.string().nullable(),
  price: z.number().int().positive(),
  currency: z.literal('VND'),
  inStock: z.boolean().nullable(),
  extractionMethod: z.enum(['shop-adapter', 'json-ld', 'meta-tag']),
});
export type PcPricePayload = z.infer<typeof PcPricePayloadSchema>;
