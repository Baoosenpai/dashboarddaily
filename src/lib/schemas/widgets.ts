import { z } from 'zod';
import { PcSearchSourceIdSchema } from '@/lib/schemas/api';
import { HttpsUrlSchema } from '@/lib/security/validators';

export const WidgetTypeSchema = z.enum([
  'weather',
  'gold-price',
  'petrolimex',
  'stock-watchlist',
  'exam-countdown',
  'evn-calculator',
  'personal-metrics',
  'pc-price-tracker',
  'yt-music-queue',
]);
export type WidgetType = z.infer<typeof WidgetTypeSchema>;

// 1. Thời tiết
export const WeatherConfigSchema = z.object({
  cityId: z.string().min(1),
  cityName: z.string().min(1).max(80),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  unit: z.enum(['celsius', 'fahrenheit']).default('celsius'),
  forecastDays: z.union([z.literal(3), z.literal(5)]).default(3),
});
export type WeatherConfig = z.infer<typeof WeatherConfigSchema>;

// 2. Đếm ngược lịch thi
export const ExamItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(100),
  targetIso: z.string().datetime({ offset: true }),
  note: z.string().max(160).optional(),
});
export type ExamItem = z.infer<typeof ExamItemSchema>;

export const ExamCountdownConfigSchema = z.object({
  exams: z.array(ExamItemSchema).max(12),
});
export type ExamCountdownConfig = z.infer<typeof ExamCountdownConfigSchema>;

// 3. Giá xăng dầu Petrolimex
export const PetrolimexConfigSchema = z.object({
  region: z.union([z.literal(1), z.literal(2)]).default(1),
  pinnedCodes: z.array(z.string()).max(10).optional(),
});
export type PetrolimexConfig = z.infer<typeof PetrolimexConfigSchema>;

// 4. Tính tiền điện EVN 5 bậc (01/11/2026)
export const EvnCalculatorConfigSchema = z.object({
  inputMode: z.enum(['total', 'meter']).default('total'),
  kwh: z.number().min(0).max(1_000_000).default(250),
  meterStart: z.number().min(0).max(10_000_000).default(0),
  meterEnd: z.number().min(0).max(10_000_000).default(250),
  vatRate: z.union([z.literal(8), z.literal(10)]).default(8),
});
export type EvnCalculatorConfig = z.infer<typeof EvnCalculatorConfigSchema>;

// 5. Chỉ số cá nhân
export const MetricHistoryPointSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  value: z.number().finite(),
});
export type MetricHistoryPoint = z.infer<typeof MetricHistoryPointSchema>;

export const PersonalMetricItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  value: z.number().finite(),
  target: z.number().positive().optional(),
  unit: z.string().max(20).default(''),
  step: z.number().positive().max(100_000).default(1),
  cupVolumeMl: z.number().positive().max(10_000).optional(),
  history: z.array(MetricHistoryPointSchema).max(30).default([]),
});
export type PersonalMetricItem = z.infer<typeof PersonalMetricItemSchema>;

export const DateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const DailyFocusSessionSchema = z.object({
  id: z.string().min(1),
  label: z.string().max(60),
  minutes: z.number().finite().positive().max(1440),
  completedAt: z.string().min(1).max(64),
});
export type DailyFocusSession = z.infer<typeof DailyFocusSessionSchema>;

export const DailyMetricsEntrySchema = z.object({
  deepWorkMinutes: z.number().finite().min(0).max(1440).default(0),
  waterMl: z.number().finite().min(0).max(50_000).default(0),
  habitsDone: z.number().int().min(0).max(20).default(0),
  habitsTotal: z.number().int().min(0).max(20).default(0),
  frozen: z.boolean().optional(),
  sessions: z.array(DailyFocusSessionSchema).max(40).optional(),
});
export type DailyMetricsEntry = z.infer<typeof DailyMetricsEntrySchema>;

export const DailyHabitItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(80),
  completedDate: DateKeySchema.nullable().default(null),
});
export type DailyHabitItem = z.infer<typeof DailyHabitItemSchema>;

export const LastTimeItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(60),
  intervalDays: z.number().int().min(1).max(3650),
  lastDoneAt: z.string().max(64).nullable().default(null),
});
export type LastTimeItem = z.infer<typeof LastTimeItemSchema>;

export function createDefaultDailyHabits(): DailyHabitItem[] {
  return [
    { id: 'habit-read', title: 'Đọc tài liệu / code 30p', completedDate: null },
    { id: 'habit-move', title: 'Vận động 15p', completedDate: null },
    { id: 'habit-sleep', title: 'Ngủ trước 0h', completedDate: null },
  ];
}

export function createDefaultLastTimeItems(): LastTimeItem[] {
  return [
    { id: 'lt-clean-pc', title: 'Vệ sinh PC', intervalDays: 30, lastDoneAt: null },
    { id: 'lt-backup', title: 'Backup dự án', intervalDays: 14, lastDoneAt: null },
    { id: 'lt-bedsheet', title: 'Thay ga giường', intervalDays: 14, lastDoneAt: null },
  ];
}

export const PersonalMetricsConfigSchema = z.object({
  metrics: z.array(PersonalMetricItemSchema).max(8),
  dailyHistory: z
    .record(DateKeySchema, DailyMetricsEntrySchema)
    .default(() => ({})),
  habits: z
    .array(DailyHabitItemSchema)
    .max(6)
    .default(() => createDefaultDailyHabits()),
  lastTimeItems: z
    .array(LastTimeItemSchema)
    .max(8)
    .default(() => createDefaultLastTimeItems()),
  activeSessionLabel: z.string().max(60).default(''),
});
export type PersonalMetricsConfig = z.input<typeof PersonalMetricsConfigSchema>;
export type ResolvedPersonalMetricsConfig = z.output<
  typeof PersonalMetricsConfigSchema
>;

// 6. Theo dõi giá linh kiện PC
export const PcPartQuoteSnapshotSchema = z.object({
  sourceId: PcSearchSourceIdSchema,
  sourceName: z.string().max(60),
  matchedTitle: z.string().max(240).nullable(),
  priceVnd: z.number().int().positive().nullable(),
  url: HttpsUrlSchema.nullable(),
  status: z.enum(['ok', 'not_found', 'error']),
});
export type PcPartQuoteSnapshot = z.infer<typeof PcPartQuoteSnapshotSchema>;

export const PcPartSearchSummarySchema = z.object({
  minPriceVnd: z.number().int().positive().nullable(),
  maxPriceVnd: z.number().int().positive().nullable(),
  spreadVnd: z.number().int().nonnegative().nullable(),
  bestSourceName: z.string().max(60).nullable(),
  matchedCount: z.number().int().min(0).max(3),
});
export type PcPartSearchSummary = z.infer<typeof PcPartSearchSummarySchema>;

export const PcPartItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  mode: z.enum(['model', 'url']).optional(),
  modelQuery: z.string().max(120).optional(),
  url: HttpsUrlSchema.optional(),
  shop: z.string().max(60).optional(),
  targetPrice: z.number().int().positive().optional(),
  manualPrice: z.number().int().positive().optional(),
  lastKnownPrice: z.number().int().positive().optional(),
  lastCheckedAt: z.string().datetime({ offset: true }).optional(),
  lastStatus: z.enum(['ok', 'blocked', 'error', 'manual']).optional(),
  lastStatusNote: z.string().max(200).optional(),
  quotes: z.array(PcPartQuoteSnapshotSchema).max(3).optional(),
  searchSummary: PcPartSearchSummarySchema.optional(),
});
export type PcPartItem = z.infer<typeof PcPartItemSchema>;

export const PcPriceTrackerConfigSchema = z.object({
  items: z.array(PcPartItemSchema).max(10),
});
export type PcPriceTrackerConfig = z.infer<typeof PcPriceTrackerConfigSchema>;

// 7. Giá vàng (XAU/USD & 3 thương hiệu VN)
export const GoldPriceConfigSchema = z.object({
  selectedBrand: z.enum(['all', 'btmh', 'btmc', 'sjc']).default('all'),
});
export type GoldPriceConfig = z.infer<typeof GoldPriceConfigSchema>;

// 8. Mã chứng khoán (tối đa 3 mã)
export const STOCK_PRESETS: readonly string[] = [
  '^VNINDEX',
  'FPT',
  'VCB',
  'HPG',
  'VNM',
  'MWG',
  'TCB',
];

export const StockWatchlistSymbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9^.=_-]{1,16}$/)
  .max(16);

export const StockWatchlistConfigSchema = z.object({
  symbols: z
    .array(StockWatchlistSymbolSchema)
    .min(1)
    .max(3)
    .default(['^VNINDEX', 'FPT', 'VCB']),
});
export type StockWatchlistConfig = z.infer<typeof StockWatchlistConfigSchema>;

// 9. Trình phát nhạc YouTube hàng đợi (kiểu Bot Discord)
export const MAX_MUSIC_QUEUE_TRACKS = 30;

export const MusicLoopModeSchema = z.enum(['off', 'all', 'one']);
export type MusicLoopMode = z.infer<typeof MusicLoopModeSchema>;

export const MusicTrackItemSchema = z.object({
  id: z.string().min(1).max(60),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  title: z.string().min(1).max(140),
  authorName: z.string().max(80).default('YouTube'),
  thumbnailUrl: HttpsUrlSchema,
  addedAt: z.string().datetime({ offset: true }).optional(),
  playable: z.boolean().optional(),
});
export type MusicTrackItem = z.infer<typeof MusicTrackItemSchema>;

export const YoutubeMusicQueueConfigSchema = z.object({
  queue: z.array(MusicTrackItemSchema).max(MAX_MUSIC_QUEUE_TRACKS).default([]),
  currentIndex: z.number().int().min(0).default(0),
  volume: z.number().int().min(0).max(100).default(70),
  loopMode: MusicLoopModeSchema.default('all'),
  shuffle: z.boolean().default(false),
});
export type YoutubeMusicQueueConfig = z.infer<typeof YoutubeMusicQueueConfigSchema>;
