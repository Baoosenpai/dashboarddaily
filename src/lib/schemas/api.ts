import { z } from 'zod';
import { HttpsUrlSchema } from '@/lib/security/validators';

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
  'RATE_LIMITED',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export interface ApiSuccessResponse<T> {
  data: T;
  updatedAt: string; // ISO-8601
  source: ApiSource;
  stale?: boolean;
  circuitOpen?: boolean;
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
  url: HttpsUrlSchema,
});
export type PcPriceRequest = z.infer<typeof PcPriceRequestSchema>;

export const PcPricePayloadSchema = z.object({
  url: HttpsUrlSchema,
  shop: z.string(),
  productTitle: z.string().nullable(),
  price: z.number().int().positive(),
  currency: z.literal('VND'),
  inStock: z.boolean().nullable(),
  extractionMethod: z.enum(['shop-adapter', 'json-ld', 'meta-tag']),
});
export type PcPricePayload = z.infer<typeof PcPricePayloadSchema>;

// --- 3b. PC Price Model Search API (GET /api/pc-price/search?model=...) ---
export const PcSearchSourceIdSchema = z.enum([
  'anphatpc',
  'phucanh',
  'nguyencongpc',
  'hacom',
  'tncstore',
  'kccshop',
  'hoanghapc',
  'memoryzone',
  'gearvn',
]);
export type PcSearchSourceId = z.infer<typeof PcSearchSourceIdSchema>;

export const PcSearchQueryModelSchema = z
  .string()
  .transform((val) =>
    val
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  )
  .pipe(
    z
      .string()
      .min(2, 'Tên model phải có từ 2 đến 100 ký tự.')
      .max(100, 'Tên model phải có từ 2 đến 100 ký tự.'),
  );

export const PcSearchQuoteSchema = z.object({
  sourceId: PcSearchSourceIdSchema,
  sourceName: z.string().min(1),
  matchedTitle: z.string().nullable(),
  priceVnd: z.number().int().min(100_000).max(200_000_000).nullable(),
  url: HttpsUrlSchema.nullable(),
  status: z.enum(['ok', 'not_found', 'error']),
});
export type PcSearchQuote = z.infer<typeof PcSearchQuoteSchema>;

export const PcSearchSummarySchema = z.object({
  minPriceVnd: z.number().int().positive().nullable(),
  maxPriceVnd: z.number().int().positive().nullable(),
  spreadVnd: z.number().int().nonnegative().nullable(),
  bestSourceName: z.string().nullable(),
  matchedCount: z.number().int().min(0).max(3),
});
export type PcSearchSummary = z.infer<typeof PcSearchSummarySchema>;

export const PcSearchResponseSchema = z.object({
  model: z.string().min(2).max(100),
  quotes: z.array(PcSearchQuoteSchema).max(3),
  summary: PcSearchSummarySchema,
  updatedAt: z.string(),
  cached: z.boolean(),
  stale: z.boolean().optional(),
});
export type PcSearchResponse = z.infer<typeof PcSearchResponseSchema>;

export type PcSearchCacheEntry = Omit<PcSearchResponse, 'cached' | 'stale'>;

export const PcSearchProbeStatusSchema = z.enum([
  'ok',
  'no_match',
  'blocked',
  'timeout',
  'parse_empty',
  'http_error',
]);
export type PcSearchProbeStatus = z.infer<typeof PcSearchProbeStatusSchema>;

export const PcSearchProbeTierSchema = z.enum(['primary', 'fallback']);
export type PcSearchProbeTier = z.infer<typeof PcSearchProbeTierSchema>;

export const PcSearchProbeErrorCodeSchema = z.enum([
  'cloudflare',
  'timeout',
  'http_error',
  'parse_empty',
  'no_match',
  'network_error',
]);
export type PcSearchProbeErrorCode = z.infer<typeof PcSearchProbeErrorCodeSchema>;

export const PcSearchProbeItemSchema = z.object({
  sourceId: PcSearchSourceIdSchema,
  sourceName: z.string().min(1),
  tier: PcSearchProbeTierSchema,
  searchUrl: HttpsUrlSchema,
  status: PcSearchProbeStatusSchema,
  errorCode: PcSearchProbeErrorCodeSchema.nullable().optional(),
  httpStatus: z.number().int().nullable(),
  latencyMs: z.number().int().nonnegative(),
  candidatesFound: z.number().int().nonnegative(),
  matchedTitle: z.string().nullable(),
  priceVnd: z.number().int().min(100_000).max(200_000_000).nullable(),
  productUrl: HttpsUrlSchema.nullable(),
  errorDetail: z.string().nullable(),
});
export type PcSearchProbeItem = z.infer<typeof PcSearchProbeItemSchema>;

export const PcSearchHealthSummarySchema = z.object({
  totalSources: z.number().int().positive(),
  okCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  testedModel: z.string().min(2).max(100),
  testedAt: z.string(),
});
export type PcSearchHealthSummary = z.infer<typeof PcSearchHealthSummarySchema>;

export const PcSearchHealthResponseSchema = z.object({
  sources: z.array(PcSearchProbeItemSchema),
  summary: PcSearchHealthSummarySchema,
});
export type PcSearchHealthResponse = z.infer<typeof PcSearchHealthResponseSchema>;

// --- 4. Gold API (/api/gold) ---
export const GoldBrandIdSchema = z.enum(['btmh', 'btmc', 'sjc']);
export type GoldBrandId = z.infer<typeof GoldBrandIdSchema>;

export const GoldPriceRowSchema = z.object({
  name: z.string().min(1),
  buyPrice: z.number().nonnegative().nullable(),
  sellPrice: z.number().nonnegative().nullable(),
  unit: z.string().default('đ/chỉ'),
});
export type GoldPriceRow = z.infer<typeof GoldPriceRowSchema>;

export const GoldBrandPricesSchema = z.object({
  brandId: GoldBrandIdSchema,
  brandName: z.string(),
  sourceUrl: HttpsUrlSchema,
  unit: z.string(),
  updatedLabel: z.string().optional(),
  stale: z.boolean().optional(),
  items: z.array(GoldPriceRowSchema).min(1),
});
export type GoldBrandPrices = z.infer<typeof GoldBrandPricesSchema>;

export const WorldGoldSchema = z.object({
  symbol: z.literal('XAU/USD'),
  priceUsd: z.number().positive(),
  changeUsd: z.number().nullable(),
  changePercent: z.number().nullable(),
  unit: z.literal('USD/oz'),
  stale: z.boolean().optional(),
});
export type WorldGold = z.infer<typeof WorldGoldSchema>;

export const GoldPayloadSchema = z.object({
  world: WorldGoldSchema,
  brands: z.array(GoldBrandPricesSchema).length(3),
});
export type GoldPayload = z.infer<typeof GoldPayloadSchema>;

// --- 5. Stocks API (/api/stocks?symbols=...) ---
export const VALID_STOCK_SYMBOL_REGEX = /^(?:\^?VNINDEX(?:\.VN)?|[A-Z]{2,5}(?:\.VN)?)$/;

export const StockSymbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(VALID_STOCK_SYMBOL_REGEX, 'Mã chứng khoán không hợp lệ.')
  .max(11);

export const StocksQuerySchema = z.object({
  symbols: z.array(StockSymbolSchema).min(1).max(3),
});
export type StocksQuery = z.infer<typeof StocksQuerySchema>;

export const StockQuoteItemSchema = z.object({
  symbol: z.string().min(1),
  yahooSymbol: z.string().min(1),
  shortName: z.string(),
  currency: z.string(),
  exchangeName: z.string().optional(),
  price: z.number().nonnegative(),
  previousClose: z.number().nonnegative(),
  change: z.number(),
  changePercent: z.number(),
  marketTime: z.string().optional(),
  stale: z.boolean().optional(),
});
export type StockQuoteItem = z.infer<typeof StockQuoteItemSchema>;

export const StocksPayloadSchema = z.object({
  items: z.array(StockQuoteItemSchema).min(1).max(3),
  unavailableSymbols: z.array(z.string()).optional(),
});
export type StocksPayload = z.infer<typeof StocksPayloadSchema>;

// --- 6. YouTube Music oEmbed API (GET /api/music/oembed?url=...) ---
export const YoutubeVideoIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{11}$/, 'Mã video YouTube không hợp lệ.');

export const YoutubeOembedQuerySchema = z.object({
  url: HttpsUrlSchema.max(500, 'URL YouTube quá dài.'),
});

export const YoutubeOembedResponseSchema = z.object({
  videoId: YoutubeVideoIdSchema,
  canonicalUrl: HttpsUrlSchema,
  title: z.string().min(1).max(140),
  authorName: z.string().max(80),
  thumbnailUrl: HttpsUrlSchema,
  cached: z.boolean(),
  stale: z.boolean().optional(),
});
export type YoutubeOembedResponse = z.infer<typeof YoutubeOembedResponseSchema>;

export type YoutubeOembedCacheEntry = Omit<
  YoutubeOembedResponse,
  'cached' | 'stale'
>;
