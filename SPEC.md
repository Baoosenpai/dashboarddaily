# SPEC.md — Vietnam Real-World Widget Dashboard (Glassy Corner HUD 432px · Local MVP → Supabase/Vercel Ready)

> **Trạng thái:** Approved — Nâng cấp giao diện sang mô hình Glassy Corner HUD (`432px`), giữ nguyên 100% lớp Backend & Domain.
> **Ngôn ngữ hiển thị:** Tiếng Việt (UI & báo lỗi thân thiện); định danh code/types dùng tiếng Anh chuẩn.
> **Stack mục tiêu:** Next.js App Router (React 19, TypeScript `strict: true`, `src/`), Tailwind CSS, `lucide-react`, `zod`, `cheerio`, `vitest`, `npm`.
> **Định hướng thẩm mỹ (Brief Override):** Restrained Glass / Dark Acrylic (`backdrop-filter: blur(var(--glass-blur)) saturate(155%)`, viền `1px solid rgba(255,255,255,0.14)`, không gradient tím neon, không lồng card trong card, giữ `tabular-nums` và độ tương phản cao).

---

## 0. Kiến trúc tổng thể & Quy tắc phối hợp

### 0.1 Phân tầng 3 lớp (Clean Separation)
1. **UI / Presentation (`src/app/`, `src/components/`, `src/widgets/`, `src/hooks/`)**: Giao diện **Glassy Corner HUD (`432px`)** xếp dọc 1 cột (Mini Pill + Corner Panel + Accordion Widgets + Khay Tùy biến + Pomodoro Focus), gọi `/api/*` hoặc `DashboardRepository`. Tuyệt đối không fetch trực tiếp trang ngoài từ trình duyệt, không chứa logic scrape/tính toán nghiệp vụ phức tạp.
2. **Domain & Core Contracts (`src/lib/schemas/`, `src/lib/domain/`, `src/lib/registry/`, `src/lib/storage/`)**: Chứa Zod schemas (`schemaVersion: 1`, tương thích ngược với `appearance` optional), pure domain engines (tính điện EVN 5 bậc, đếm ngược `+07:00`, metrics, export/import, templates), `WidgetRegistry` và `DashboardRepository`.
3. **Server Proxy & Cache (`src/app/api/`, `src/lib/cache/`, `src/lib/http/`, `src/lib/scrapers/`)**: Đóng vai trò Backend-for-Frontend chống CORS, bảo vệ SSRF, timeout `8s`, In-Memory Bounded LRU + TTL Cache (singleton gắn `globalThis`), và fallback `stale: true` / seed snapshot.

### 0.2 Pre-Worktree Bootstrap & Shared Contracts
1. Khung Next.js App Router (`npm`, TypeScript `strict: true`, Tailwind CSS, `src/`).
2. Shared Contracts trong `src/lib/schemas/*`, `src/lib/registry/types.ts`, `src/lib/storage/repository.ts`, `src/lib/domain/contracts.ts`.
3. `src/app/globals.css`: biến CSS động (`--accent`, `--accent-soft`, `--accent-border`, `--glass-alpha`, `--glass-blur`), scrollbar mảnh (`.thin-scroll`), fix màu `<select option>` cho Windows Dark Mode, và `.tabular-nums`.

---

## 1. Goal & Acceptance Criteria

### 1.1 Mục tiêu sản phẩm
Xây dựng web dashboard dữ liệu đời thực dạng **Glassy Corner HUD (`432px`)** cho người Việt (làm nền tảng cho Chrome Extension và Windows Tray App ở giai đoạn tiếp theo). Giai đoạn Local MVP dùng `localStorage` (`schemaVersion: 1`) + Next.js Backend Proxy Route Handlers, sẵn sàng mở rộng lên Supabase + Vercel mà không phải viết lại domain/backend.

### 1.2 Tiêu chí nghiệm thu (Measurable Acceptance Criteria)
- **AC-1 (Glassy Corner HUD 432px, Mini Pill & Phím tắt):**
  - Toàn màn hình là nền sạch hỗ trợ 3 chế độ (`wallpaper`, `acrylic`, `midnight`), chỉ giữ duy nhất gợi ý phím tắt nhỏ ở góc dưới trái (`Alt + D đóng/mở nhanh`), không có khối chữ giới thiệu thừa.
  - Viên thuốc nổi **Mini Pill** luôn neo góc dưới phải, hiển thị 1 dòng dữ liệu sống thu gọn (`Nhiệt độ hiện tại · Xăng E10 · Vàng XAU (hoặc Lịch thi gần nhất)` + `Đồng hồ Focus` chỉ hiện khi timer đang chạy).
  - Bấm Mini Pill hoặc nhấn `Alt + D` trượt mở/đóng thanh **Corner Panel** (`w-[calc(100vw-24px)] sm:w-[432px]`) mượt mà (`cubic-bezier(0.23, 1, 0.32, 1)`, `220ms`). Phím tắt `Alt + D` tự động bỏ qua khi `event.target` là `INPUT`, `TEXTAREA`, `SELECT` hoặc `isContentEditable`.
  - Header Corner Panel hiển thị ngày giờ hiện tại (`tabular-nums`, khởi tạo `null` -> `--:--` trước khi mount để tránh Hydration Mismatch), số widget đang bật, nút **Tùy biến**, nút **Mở/Thu gọn tất cả thẻ**, và nút **Thu gọn về Mini Pill (`-`)**.
- **AC-2 (Khay Tùy biến trực tiếp, Onboarding lần đầu & Lưu trữ an toàn):**
  - **Onboarding lần đầu (`hasCompletedOnboarding`):** Thêm `hasCompletedOnboarding?: boolean` vào `DashboardDocument` (mặc định `false` khi `localStorage` trống, tự coi là `true` nếu đã có dữ liệu cũ trong `localStorage`). Khi `hasCompletedOnboarding === false`, hiển thị màn hình chọn nhanh gọn ngay bên trong thanh 432px: mặc định bật sẵn (không tắt) **Đồng hồ + Thời tiết**, giữ nguyên thanh **Pomodoro Focus** ở đáy, cho phép tích chọn `gold-price`, `petrolimex`, `stock-watchlist`, `exam-countdown`, `evn-calculator`, `personal-metrics`.
  - **Tạm ẩn `pc-price-tracker`:** Không hiển thị trong Onboarding, ẩn khỏi danh sách mặc định (`it-life` template & `AddWidgetDrawer`), nhưng giữ nguyên mã nguồn & đăng ký trong `WidgetRegistry` để tương thích ngược và kích hoạt ở giai đoạn sau.
  - Khay Tùy biến trượt mở bên trong panel (không che nền): chọn nền (`Hoàng hôn`, `Dark Acrylic`, `Xanh đêm`), nút tải ảnh riêng (`<input type="file" accept="image/*">`), 2 slider trực tiếp (`Độ đặc kính` 45%–92%, `Độ mờ Blur` 8px–36px), 5 chấm chọn màu nhấn (`#38bdf8`, `#34d399`, `#fbbf24`, `#fb7185`, `#f4f4f5`) cập nhật `--accent`, `--accent-soft`, `--accent-border` realtime.
  - Sắp xếp & Ẩn/Hiện Widget: checkbox bật/tắt (`hiddenWidgetIds`) + nút `↑` / `↓` đổi thứ tự dọc (`widgetOrder`), kèm nút **Thêm widget**, **Mẫu nhanh (Templates)** và **Xuất / Nhập JSON**.
  - Lưu `appearance` vào `DashboardDocument` (`schemaVersion: 1`, tương thích ngược với dữ liệu cũ); `customWallpaperDataUrl` giới hạn dung lượng an toàn khi lưu `localStorage` (`<= 350.000` ký tự), nếu ảnh quá lớn chỉ giữ trong state phiên hiện tại kèm thông báo gọn.
- **AC-3 (Accordion Widgets, Pomodoro Focus & Error Isolation):**
  - Danh sách widget xếp dọc dạng Accordion cuộn mượt (`.thin-scroll`, `overscroll-behavior: contain`): mỗi thẻ hiển thị 1 dòng tóm tắt sắc nét (`Icon + Tên + 1 chỉ số quan trọng nhất` bằng `tabular-nums`); bấm tiêu đề bung nội dung tương tác đầy đủ của widget và bọc `WidgetErrorBoundary` riêng cho từng thẻ.
  - Thanh **Pomodoro Focus** ghim cố định ở đáy panel: nút `-` / `+` chỉnh thời gian (`5–60` phút, bước `5` phút), đồng hồ đếm ngược `MM:SS` (`tabular-nums`), nút **Đặt lại**, và nút **Focus / Tạm dừng**.
  - Giữ nguyên `WidgetRegistry` (đầy đủ 8 widget, trong đó `pc-price-tracker` gắn cờ ẩn khỏi catalog mặc định) và `DashboardRepository` + `LocalStorageAdapter` + `supabase/schema.sql`.
- **AC-4 (Backend Proxy, TTL Cache & Stale Fallback):**
  - Toàn bộ route `/api/weather`, `/api/petrolimex`, `/api/gold`, `/api/stocks`, `/api/pc-price` trả về chuẩn `{ data, updatedAt, source, stale? }` hoặc `{ error: { code, message } }`.
  - Outbound fetch có `AbortSignal.timeout(8000)`, In-Memory LRU + TTL Cache gắn `globalThis` (`weather`: 15m, `petrolimex`: 30m, `gold`: 15m, `stocks`: 10m, `pc-price`: 60m), SSRF guard chặn private/loopback/link-local/metadata IP, Petrolimex (`webgia.com` + `petrolimex.com.vn`) + seed fallback, Gold (`webgia.com` XAU/USD + Bảo Tín Mạnh Hải + Bảo Tín Minh Châu + SJC, dự phòng `baotinmanhhai.vn`) + stale/seed fallback, Stocks (Yahoo Finance Chart API v8, hỗ trợ `.VN` và quốc tế, tối đa 3 mã) + stale fallback, PC Price `422 BLOCKED_OR_DYNAMIC`.
- **AC-5 (8 Widget nghiệp vụ Việt Nam & Export/Import JSON + Templates):**
  - Bao gồm 6 widget ban đầu (`weather`, `exam-countdown`, `petrolimex` ưu tiên tóm tắt `E10 RON95`, `evn-calculator` 5 bậc từ `01/11/2026`, `personal-metrics`, `pc-price-tracker` tạm ẩn mặc định) và 2 widget mới: `gold-price` (tóm tắt XAU/USD + % thay đổi, bung 3 thương hiệu Bảo Tín Mạnh Hải / Bảo Tín Minh Châu / SJC) và `stock-watchlist` (tối đa 3 mã, preset `^VNINDEX`, `FPT`, `VCB`, `HPG`, `VNM`, `MWG`, `TCB`), 2 templates mẫu (`student-study`, `it-life`) và Export/Import JSON (`<= 512 KB`).
- **AC-6 (Restrained Glass UI & Kiểm thử chất lượng):**
  - Tuân thủ phong cách Restrained Glass / Dark Acrylic (không gradient tím neon, không lồng card trong card, `tabular-nums`, tương phản cao, `prefers-reduced-motion`, `<select option>` rõ nét trên Windows Dark Mode).
  - `npm run typecheck`, `npm run lint`, `npm test`, và `npm run build` chạy pass 100% không lỗi.

---

## 2. Data Models & Interfaces

Các file trong mục này thuộc **Shared Contracts**, do Coordinator khởi tạo trên `main` trước khi tách 2 worktree. Cả Worktree A và Worktree B dùng chung nguyên văn các kiểu dữ liệu và API contracts dưới đây.

### 2.1 Chuẩn phản hồi Backend Proxy (`src/lib/schemas/api.ts`)
```ts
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

export const WeatherDailyItemSchema = z.object({
  date: z.string(), // YYYY-MM-DD
  weatherCode: z.number().int(),
  tempMax: z.number(),
  tempMin: z.number(),
  precipitationProbabilityMax: z.number().nullable(),
});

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
  code: z.string(),       // e.g. 'RON95_V', 'RON95_III', 'E5_RON92', 'DO_0001S', 'DO_005S', 'KEROSENE'
  name: z.string(),       // Tên hiển thị tiếng Việt chuẩn
  zone1Price: z.number().int().nonnegative(), // VNĐ/lít
  zone2Price: z.number().int().nonnegative(), // VNĐ/lít
});

export const PetrolimexPayloadSchema = z.object({
  effectiveFrom: z.string(), // Mô tả hoặc ISO kỳ điều hành (VD: "15:00 26/11/2026" hoặc ngày lấy mẫu)
  currency: z.literal('VND'),
  unit: z.literal('lít'),
  items: z.array(FuelPriceItemSchema).min(1),
});
export type PetrolimexPayload = z.infer<typeof PetrolimexPayloadSchema>;

// --- 3. PC Price API (POST /api/pc-price) ---
export const PcPriceRequestSchema = z.object({
  url: z.string().url().max(2048),
});

export const PcPricePayloadSchema = z.object({
  url: z.string().url(),
  shop: z.string(),
  productTitle: z.string().nullable(),
  price: z.number().int().positive(), // VNĐ
  currency: z.literal('VND'),
  inStock: z.boolean().nullable(),
  extractionMethod: z.enum(['shop-adapter', 'json-ld', 'meta-tag']),
});
export type PcPricePayload = z.infer<typeof PcPricePayloadSchema>;

// --- 4. Gold API (/api/gold) ---
export const GoldBrandIdSchema = z.enum(['btmh', 'btmc', 'sjc']);
export type GoldBrandId = z.infer<typeof GoldBrandIdSchema>;

export const GoldPriceRowSchema = z.object({
  name: z.string().min(1),
  buyPrice: z.number().nonnegative().nullable(),
  sellPrice: z.number().nonnegative().nullable(),
  unit: z.string().default('VNĐ/lượng'),
});
export type GoldPriceRow = z.infer<typeof GoldPriceRowSchema>;

export const GoldBrandPricesSchema = z.object({
  brandId: GoldBrandIdSchema,
  brandName: z.string(),
  sourceUrl: z.string(),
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
export const StockSymbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9^.=_-]{1,16}$/)
  .max(16);

export const StocksQuerySchema = z.object({
  symbols: z.array(StockSymbolSchema).min(1).max(3),
});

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
```

### 2.2 Cấu hình 8 Widget (`src/lib/schemas/widgets.ts`)
```ts
import { z } from 'zod';

export const WidgetTypeSchema = z.enum([
  'weather',
  'gold-price',
  'petrolimex',
  'stock-watchlist',
  'exam-countdown',
  'evn-calculator',
  'personal-metrics',
  'pc-price-tracker',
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
  targetIso: z.string().datetime({ offset: true }), // ISO với +07:00
  note: z.string().max(160).optional(),
});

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
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // YYYY-MM-DD (+07:00)
  value: z.number().finite(),
});

export const PersonalMetricItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  value: z.number().finite(),
  target: z.number().positive().optional(),
  unit: z.string().max(20).default(''),
  step: z.number().positive().max(100_000).default(1),
  history: z.array(MetricHistoryPointSchema).max(30).default([]),
});

export const PersonalMetricsConfigSchema = z.object({
  metrics: z.array(PersonalMetricItemSchema).max(8),
});
export type PersonalMetricsConfig = z.infer<typeof PersonalMetricsConfigSchema>;

// 6. Theo dõi giá linh kiện PC
export const PcPartItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  url: z.string().url().max(2048).optional(),
  shop: z.string().max(60).optional(),
  targetPrice: z.number().int().positive().optional(),
  manualPrice: z.number().int().positive().optional(),
  lastKnownPrice: z.number().int().positive().optional(),
  lastCheckedAt: z.string().datetime({ offset: true }).optional(),
  lastStatus: z.enum(['ok', 'blocked', 'error', 'manual']).optional(),
  lastStatusNote: z.string().max(200).optional(),
});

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
export const StockWatchlistConfigSchema = z.object({
  symbols: z
    .array(
      z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9^.=_-]{1,16}$/)
        .max(16),
    )
    .min(1)
    .max(3)
    .default(['^VNINDEX', 'FPT', 'VCB']),
});
export type StockWatchlistConfig = z.infer<typeof StockWatchlistConfigSchema>;
```

### 2.3 Tài liệu Dashboard & Export/Import (`src/lib/schemas/dashboard.ts`)
```ts
import { z } from 'zod';
import { WidgetTypeSchema } from './widgets';

export const BreakpointSchema = z.enum(['lg', 'md', 'sm', 'xs', 'xxs']);
export type Breakpoint = z.infer<typeof BreakpointSchema>;

export const GridLayoutItemSchema = z.object({
  i: z.string().min(1),
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1),
  h: z.number().int().min(1),
  minW: z.number().int().min(1).optional(),
  minH: z.number().int().min(1).optional(),
  maxW: z.number().int().min(1).optional(),
  maxH: z.number().int().min(1).optional(),
  static: z.boolean().optional(),
});
export type GridLayoutItem = z.infer<typeof GridLayoutItemSchema>;

export const ResponsiveLayoutsSchema = z.object({
  lg: z.array(GridLayoutItemSchema).default([]),
  md: z.array(GridLayoutItemSchema).default([]),
  sm: z.array(GridLayoutItemSchema).default([]),
  xs: z.array(GridLayoutItemSchema).default([]),
  xxs: z.array(GridLayoutItemSchema).default([]),
});
export type ResponsiveLayouts = z.infer<typeof ResponsiveLayoutsSchema>;

export const WidgetInstanceSchema = z.object({
  instanceId: z.string().min(1),
  type: WidgetTypeSchema,
  title: z.string().max(80).optional(),
  config: z.record(z.string(), z.unknown()),
});
export type WidgetInstance = z.infer<typeof WidgetInstanceSchema>;

export const DashboardAppearanceSchema = z.object({
  bgMode: z.enum(['wallpaper', 'acrylic', 'midnight']).default('wallpaper'),
  customWallpaperDataUrl: z.string().max(350_000).nullable().default(null),
  glassAlpha: z.number().min(0.45).max(0.92).default(0.72),
  glassBlur: z.number().min(8).max(36).default(26),
  accentColor: z
    .enum(['#38bdf8', '#34d399', '#fbbf24', '#fb7185', '#f4f4f5'])
    .default('#38bdf8'),
  widgetOrder: z.array(z.string().min(1)).default([]),
  hiddenWidgetIds: z.array(z.string().min(1)).default([]),
});
export type DashboardAppearance = z.infer<typeof DashboardAppearanceSchema>;

export const DashboardDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  updatedAt: z.string(), // ISO-8601
  hasCompletedOnboarding: z.boolean().optional(),
  layouts: ResponsiveLayoutsSchema,
  widgets: z.record(z.string(), WidgetInstanceSchema),
  appearance: DashboardAppearanceSchema.optional(),
});
export type DashboardDocument = z.infer<typeof DashboardDocumentSchema>;

export const DashboardExportEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  app: z.literal('vn-life-dashboard'),
  document: DashboardDocumentSchema,
});
export type DashboardExportEnvelope = z.infer<typeof DashboardExportEnvelopeSchema>;
```

### 2.4 Hợp đồng Registry, Storage & Domain Functions (`src/lib/registry/types.ts`, `src/lib/storage/repository.ts`, `src/lib/domain/contracts.ts`)
```ts
// src/lib/registry/types.ts
import type { ComponentType } from 'react';
import type { ZodType } from 'zod';
import type { WidgetType } from '@/lib/schemas/widgets';

export interface WidgetComponentProps<TConfig> {
  instanceId: string;
  config: TConfig;
  onConfigChange: (next: TConfig) => void;
}

export interface WidgetDefinition<TConfig = unknown> {
  type: WidgetType;
  title: string;
  description: string;
  iconName:
    | 'CloudSun'
    | 'CalendarClock'
    | 'Fuel'
    | 'Zap'
    | 'Activity'
    | 'Cpu'
    | 'Coins'
    | 'TrendingUp';
  hiddenFromCatalog?: boolean;
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  configSchema: ZodType<TConfig>;
  defaultConfig: () => TConfig;
  Component: ComponentType<WidgetComponentProps<TConfig>>;
}
```

```ts
// src/lib/storage/repository.ts
import type { DashboardDocument } from '@/lib/schemas/dashboard';

export type TemplateId = 'student-study' | 'it-life';

export interface LoadDashboardResult {
  document: DashboardDocument;
  recoveredFromCorruption?: boolean;
  notice?: string;
}

export interface DashboardRepository {
  loadDocument(): Promise<LoadDashboardResult>;
  saveDocument(doc: DashboardDocument): Promise<void>;
  resetToTemplate(templateId: TemplateId): Promise<DashboardDocument>;
  clearAll(): Promise<void>;
}
```

```ts
// src/lib/domain/contracts.ts
import type { DashboardDocument, DashboardExportEnvelope } from '@/lib/schemas/dashboard';
import type { TemplateId } from '@/lib/storage/repository';

export interface EvnTierRate {
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  minKwh: number;
  maxKwh: number | null;
  limitKwh: number | null;
  unitPrice: number; // VNĐ/kWh chưa VAT
}

export interface VnCityPreset {
  cityId: string;
  cityName: string;
  lat: number;
  lon: number;
}

export type WeatherIconKey =
  | 'sun'
  | 'cloud-sun'
  | 'cloud'
  | 'fog'
  | 'rain'
  | 'storm';

export interface EvnTierBreakdown {
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  minKwh: number;
  maxKwh: number | null;
  kwhUsed: number;
  unitPrice: number; // VNĐ/kWh
  subtotal: number;  // VNĐ nguyên
}

export interface EvnCalculationResult {
  totalKwh: number;
  vatRate: 8 | 10;
  tiers: EvnTierBreakdown[];
  subtotalBeforeVat: number;
  vatAmount: number;
  totalWithVat: number;
  effectiveUnitPrice: number; // VNĐ/kWh sau thuế (làm tròn)
}

export interface ExamCountdownSnapshot {
  id: string;
  title: string;
  targetIso: string;
  note?: string;
  isPast: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMsRemaining: number;
}

export interface TemplateMetadata {
  id: TemplateId;
  name: string;
  description: string;
  createDocument: () => DashboardDocument;
}

export interface ImportValidationResult {
  ok: true;
  document: DashboardDocument;
  warnings: string[];
} | {
  ok: false;
  error: string;
}
```

### 2.5 Hợp đồng tên hàm export từ Worktree A cho Worktree B sử dụng
Để Worktree B gọi đúng ngay sau khi merge và chạy `npx tsc --noEmit` độc lập ngay từ đầu, Coordinator tạo stub cho 7 file dưới đây ở bước `0.2`, sau đó Worktree A thay thế hoàn chỉnh bằng implementation thật giữ nguyên chữ ký export:
- `src/lib/domain/evn.ts`: `export const EVN_5_TIER_RATES: readonly EvnTierRate[]`, `export function calculateEvn5Tier(kwh: number, vatRate: 8 | 10): EvnCalculationResult`
- `src/lib/domain/exam.ts`: `export const VN_EXAM_PRESETS: readonly ExamItem[]`, `export function computeExamCountdown(exam: ExamItem, nowMs?: number): ExamCountdownSnapshot`
- `src/lib/domain/metrics.ts`: `export function getTodayVnDate(now?: Date): string`, `export function applyMetricStep(item: PersonalMetricItem, delta: number, now?: Date): PersonalMetricItem`
- `src/lib/domain/templates.ts`: `export const DASHBOARD_TEMPLATES: TemplateMetadata[]`, `export function createDashboardFromTemplate(templateId: TemplateId): DashboardDocument`
- `src/lib/domain/export-import.ts`: `export function serializeDashboardExport(doc: DashboardDocument): string`, `export function parseDashboardImport(rawText: string, validateConfig: (type: WidgetType, config: unknown) => boolean): ImportValidationResult`
- `src/lib/domain/weather-presets.ts`: `export const VN_CITY_PRESETS: readonly VnCityPreset[]`, `export function describeWmoCodeVi(code: number): { label: string; iconKey: WeatherIconKey }`
- `src/lib/storage/local-storage-adapter.ts`: `export const localDashboardRepository: DashboardRepository`

---

## 3. Worktree A Tasks (Nhánh Backend / Core Logic)

> **Phạm vi sở hữu file (File Ownership):** Chỉ được tạo/sửa các file được liệt kê dưới đây (bao gồm thay thế implementation cho 7 file stub đã tạo ở bước `0.2`) và thư mục `tests/unit/`. TUYỆT ĐỐI KHÔNG sửa `package.json`, `SPEC.md`, `globals.css`, `layout.tsx`, `WidgetRegistry`, hay các file UI trong `src/components/`, `src/widgets/`.

- [ ] **Task A1: In-Memory Bounded TTL Cache & CacheStore Interface**
  - Files: `src/lib/cache/ttl-cache.ts`
  - Yêu cầu:
    - Thiết kế `CacheStore<T>` interface (`get`, `set`, `getEntry`, `delete`, `clear`) để sau này thay bằng Upstash Redis/Vercel KV.
    - Implement `MemoryTtlCache<T>` dùng `Map` có `maxEntries` (LRU eviction khi đầy), phân biệt `fresh` (`now < expiresAt`) và `stale` (`now >= expiresAt && now < staleUntil`).
    - Gắn các singleton cache lên `globalThis` (sử dụng helper kiểu `globalForDashboardCache.__weatherCache ??= ...`) để cache không bị reset khi Next.js dev hot-reload (HMR): `weatherCache` (`maxEntries: 200`, TTL `15m`, stale window `24h`), `petrolimexCache` (`maxEntries: 5`, TTL `30m`, stale window `7d`), `pcPriceCache` (`maxEntries: 100`, TTL `60m`, stale window `24h`).

- [ ] **Task A2: Safe HTTP Client & SSRF Guard**
  - Files: `src/lib/http/safe-fetch.ts`
  - Yêu cầu:
    - Implement `assertSafeExternalUrl(rawUrl: string): Promise<URL>`: chỉ cho phép `https:`, cấm credentials, cấm port khác mặc định (`443`), chặn IP literal private/loopback/link-local/CGNAT, dùng `dns/promises` `lookup(hostname, { all: true })` kiểm tra tất cả IP phân giải đều là public IPv4/IPv6.
    - Implement `safeFetchText(url: string, opts?: { timeoutMs?: number; maxBytes?: number; headers?: Record<string, string> })`: dùng `AbortSignal.timeout(8000)`, `redirect: 'manual'` (tự kiểm tra tối đa 3 hop redirect qua `assertSafeExternalUrl`), stream đọc tối đa `maxBytes` (mặc định `2 * 1024 * 1024` bytes) chống zip/payload bomb.

- [ ] **Task A3: Domain Engines (EVN 5 bậc, Exam, Metrics, Weather WMO)**
  - Files: `src/lib/domain/evn.ts`, `src/lib/domain/exam.ts`, `src/lib/domain/metrics.ts`, `src/lib/domain/weather-presets.ts`
  - Yêu cầu:
    - `evn.ts`: Biểu giá 5 bậc theo QĐ 2892/QĐ-BCT từ `01/11/2026` (`1901`, `2289`, `2894`, `3456`, `3844` đ/kWh), hỗ trợ `vatRate` 8% hoặc 10%, làm tròn nguyên VNĐ chuẩn tránh float drift.
    - `exam.ts`: Tính đếm ngược theo mili-giây sang `days/hours/minutes/seconds`, đánh dấu `isPast`, preset 2 kỳ thi phổ biến tại VN với offset `+07:00`.
    - `metrics.ts`: `getTodayVnDate` theo `Asia/Ho_Chi_Minh`, `applyMetricStep` cập nhật `value` và gộp/append mảng `history` tối đa 30 điểm.
    - `weather-presets.ts`: Danh sách 8 thành phố lớn VN (Hà Nội, TP.HCM, Đà Nẵng, Hải Phòng, Cần Thơ, Nha Trang, Đà Lạt, Huế) và mapping đầy đủ WMO weather codes sang tiếng Việt.

- [ ] **Task A4: Templates, Export/Import & LocalStorageAdapter + Supabase Reference SQL**
  - Files: `src/lib/domain/templates.ts`, `src/lib/domain/export-import.ts`, `src/lib/storage/local-storage-adapter.ts`, `supabase/schema.sql`
  - Yêu cầu:
    - `templates.ts`: 2 template `"student-study"` và `"it-life"` với layout `lg/md/sm/xs/xxs` chuẩn không chồng đè (overlapping), config hợp lệ 100% theo `WidgetConfigSchema`.
    - `export-import.ts`: Đóng gói `DashboardExportEnvelopeSchema`, giới hạn import `<= 512 KB`, kiểm tra schema + validator từng widget từ tham số truyền vào.
    - `local-storage-adapter.ts`: Key `vn_dashboard_doc_v1`; nếu dữ liệu trong `localStorage` bị lỗi JSON/sai schema → backup bản lỗi sang `vn_dashboard_corrupted_backup` và tự phục hồi về template mặc định kèm `recoveredFromCorruption: true`.
    - `supabase/schema.sql`: Script SQL tham khảo (bảng `dashboards` với `id`, `user_id`, `schema_version`, `document jsonb`, `updated_at`, RLS policy `auth.uid() = user_id`) cho giai đoạn 2.

- [ ] **Task A5: Route Handler `/api/health` & `/api/weather`**
  - Files: `src/app/api/health/route.ts`, `src/app/api/weather/route.ts`
  - Yêu cầu:
    - `/api/health`: Trả `{ ok: true, timestamp }`.
    - `/api/weather`: Validate query bằng `WeatherQuerySchema`, làm tròn `lat/lon` 2 chữ số thập phân cho cache key, gọi Open-Meteo `/v1/forecast` với `timezone=Asia/Ho_Chi_Minh` qua `safeFetchText` (8s timeout), parse & validate response, trả `{ data, updatedAt, source }` hoặc fallback `stale-cache` khi upstream lỗi.

- [ ] **Task A6: Petrolimex Scraper & Route Handler `/api/petrolimex`**
  - Files: `src/lib/scrapers/petrolimex.ts`, `src/app/api/petrolimex/route.ts`
  - Yêu cầu:
    - Dùng `cheerio` parse bảng giá xăng dầu trên `https://www.petrolimex.com.vn/` (Vùng 1 & Vùng 2, chuẩn hóa giá về số nguyên VNĐ).
    - Tích hợp `SEED_PETROLIMEX_SNAPSHOT` (dữ liệu tham chiếu kỳ điều hành gần nhất kèm ngày rõ ràng).
    - Chuỗi fallback: `cache (30m)` → `live scrape` → `stale-cache (stale: true)` → `seed-fallback (stale: true)` với warning tiếng Việt giải thích rõ.

- [ ] **Task A7: PC Price Scraper & Route Handler `/api/pc-price`**
  - Files: `src/lib/scrapers/pc-price.ts`, `src/app/api/pc-price/route.ts`
  - Yêu cầu:
    - Nhận `POST { url }`, validate bằng `PcPriceRequestSchema`, kiểm tra SSRF qua `assertSafeExternalUrl`.
    - Chiến lược parse `cheerio` theo thứ tự: (1) Shop adapters VN (`gearvn.com`, `phongvu.vn`, `memoryzone.com.vn`, `anphatpc.com.vn`, `hacom.vn`), (2) JSON-LD `Product`/`Offer`, (3) Meta tags (`product:price:amount`, `og:price:amount`).
    - Nếu gặp 403/429/Cloudflare challenge hoặc HTML không có giá (CSR) → kiểm tra `stale-cache` (trả `stale: true` + warning), hoặc trả HTTP `422` `{ error: { code: 'BLOCKED_OR_DYNAMIC', message: '...' } }` để UI bật nhập giá thủ công.

- [ ] **Task A8: Unit Tests cho toàn bộ Backend & Domain Logic**
  - Files: `tests/unit/evn.test.ts`, `tests/unit/cache.test.ts`, `tests/unit/ssrf.test.ts`, `tests/unit/scrapers.test.ts`, `tests/unit/export-import.test.ts`, `tests/unit/storage.test.ts`
  - Yêu cầu: Test đủ Happy Path & Edge Cases (EVN 0 / 100 / 101 / 400 / 700 / 701 kWh + VAT 8%/10%; SSRF block `127.0.0.1`, `169.254.169.254`, `http://`, private DNS; Petrolimex parse + seed fallback; PC price JSON-LD + blocked fallback; Import sai `schemaVersion` & corrupted `localStorage` recovery).

---

## 4. Worktree B Tasks (Nhánh Frontend / UI / Tests — Glassy Corner HUD 432px)

- [x] **Task B1: Hooks (`useDashboard`, `usePomodoro`, `useWidgetQuery`)**
  - Files: `src/hooks/useDashboard.ts`, `src/hooks/usePomodoro.ts`, `src/hooks/useWidgetQuery.ts`
  - Yêu cầu:
    - `useDashboard`: Nạp/lưu `DashboardDocument` (`schemaVersion: 1`) qua `localDashboardRepository`, tương thích ngược khi thiếu `appearance`, quản lý `bgMode`, `customWallpaperDataUrl` (nếu vượt `350.000` ký tự chỉ giữ trong state phiên hiện tại kèm notice), `glassAlpha`, `glassBlur`, `accentColor`, `widgetOrder` (`↑` / `↓`), `hiddenWidgetIds` (ẩn/hiện), add/remove/reset widget, templates & import/export.
    - `usePomodoro`: Đồng hồ Focus 5–60 phút (bước 5 phút), `MM:SS`, `toggleRun`, `reset`.
    - `useWidgetQuery`: Fetch `/api/*` có `AbortController`, chia sẻ cache theo URL giữa Mini Pill / Accordion tóm tắt / Widget mở rộng để tránh gọi trùng API.

- [x] **Task B2: Glassy Corner HUD Shell, Mini Pill, Customizer Tray, Accordion & Pomodoro**
  - Files: `src/components/hud/BackdropStage.tsx`, `src/components/hud/MiniPill.tsx`, `src/components/hud/CornerHudPanel.tsx`, `src/components/hud/CustomizerTray.tsx`, `src/components/hud/AccordionWidgetItem.tsx`, `src/components/hud/PomodoroBar.tsx`, `src/components/grid/WidgetErrorBoundary.tsx`, `src/components/grid/WidgetShell.tsx`
  - Yêu cầu:
    - Nền toàn màn hình sạch (3 chế độ `wallpaper` / `acrylic` / `midnight`) + duy nhất gợi ý `Alt + D đóng/mở nhanh` ở góc dưới trái.
    - Thanh Corner Panel (`w-[calc(100vw-24px)] sm:w-[432px]`) neo góc dưới phải phía trên Mini Pill, đóng/mở mượt (`cubic-bezier(0.23, 1, 0.32, 1)`, `220ms`), hỗ trợ phím tắt `Alt + D`.
    - Khay Tùy biến trượt mở bên trong panel (nền, tải ảnh riêng, slider Độ đặc kính/Blur, 5 chấm màu nhấn, sắp xếp `↑/↓` & checkbox ẩn/hiện widget, Thêm widget, Mẫu nhanh, Xuất/Nhập JSON).
    - Danh sách 6 widget xếp dọc dạng Accordion cuộn mượt (`.thin-scroll`, `overscroll-behavior: contain`), mỗi thẻ hiện 1 dòng tóm tắt `tabular-nums`, bấm để bung phần tương tác đầy đủ và bọc `WidgetErrorBoundary` độc lập.

- [x] **Task B3: Modals & Drawers đồng bộ Restrained Glass**
  - Files: `src/components/layout/AddWidgetDrawer.tsx`, `src/components/layout/TemplatePickerModal.tsx`, `src/components/layout/ExportImportModal.tsx`

- [x] **Task B4–B6: 6 Widgets, `WidgetRegistry` & `src/app/page.tsx`**
  - Files: `src/widgets/*`, `src/lib/registry/widget-registry.ts`, `src/app/page.tsx`

- [x] **Task B7: UI & Integration Component Tests**
  - Files: `tests/ui/corner-hud.test.tsx`, `tests/ui/error-boundary.test.tsx`, `tests/ui/registry.test.ts`, `tests/ui/evn-widget.test.tsx`
  - Yêu cầu: Kiểm thử mở/đóng Mini Pill & `Alt + D`, bật/tắt Khay Tùy biến, Pomodoro Focus, Accordion + `WidgetErrorBoundary`, 6 widget trong `WidgetRegistry`, và EVN 5 bậc `01/11/2026`.

---

## 5. Upgrade Tasks (Nguồn dữ liệu thật, Onboarding & Vá lỗi Hydration/Shortcut)

- [ ] **Task C1: Vá 2 lỗi tồn đọng từ commit `4d318d0`**
  - Files: `src/components/hud/CornerHudPanel.tsx`, `src/components/hud/CornerHudRoot.tsx`, `src/lib/hud/summaries.ts`
  - Yêu cầu: Đổi state clock sang `useState<number | null>(null)` + cập nhật sau khi mount (`--:--` trước mount); bỏ qua `Alt + D` khi `event.target` là `INPUT`, `TEXTAREA`, `SELECT` hoặc `isContentEditable`.
- [ ] **Task C2: Màn hình Onboarding lần đầu & Mặc định mới (`hasCompletedOnboarding`, ẩn `pc-price-tracker`)**
  - Files: `src/lib/schemas/dashboard.ts`, `src/lib/storage/local-storage-adapter.ts`, `src/lib/domain/templates.ts`, `src/hooks/useDashboard.ts`, `src/components/hud/OnboardingPanel.tsx`, `src/components/hud/CornerHudPanel.tsx`, `src/components/layout/AddWidgetDrawer.tsx`, `src/components/layout/TemplatePickerModal.tsx`
  - Yêu cầu: `hasCompletedOnboarding?: boolean` (`false` cho người dùng mới, tự coi `true` cho dữ liệu `localStorage` cũ); màn hình Onboarding chọn nhanh trong thanh 432px (Đồng hồ + Thời tiết khóa bật sẵn, Pomodoro ghim ở đáy, tích chọn `gold-price`, `petrolimex`, `stock-watchlist`, `exam-countdown`, `evn-calculator`, `personal-metrics`); ẩn `pc-price-tracker` khỏi Onboarding, template mặc định và catalog (giữ mã nguồn cho giai đoạn sau).
- [ ] **Task C3: Widget Giá vàng (`gold-price`) + `/api/gold` + Cache 15m**
  - Files: `src/lib/schemas/api.ts`, `src/lib/cache/ttl-cache.ts`, `src/lib/scrapers/gold.ts`, `src/app/api/gold/route.ts`, `src/widgets/gold-price/GoldPriceWidget.tsx`
  - Yêu cầu: Parse XAU/USD (`https://webgia.com/gia-vang/the-gioi/`) và 3 thương hiệu (`webgia.com/gia-vang/bao-tin-manh-hai/` fallback `baotinmanhhai.vn/bang-gia-vang`, `webgia.com/gia-vang/bao-tin-minh-chau/`, `webgia.com/gia-vang/sjc/`); fallback `cache (15m)` -> `live` -> `stale-cache` -> `seed-fallback`; tóm tắt XAU/USD + % thay đổi `tabular-nums`, bung xem 3 thương hiệu (Mua vào / Bán ra, đơn vị, badge stale).
- [ ] **Task C4: Widget Mã chứng khoán (`stock-watchlist`) + `/api/stocks` + Cache 10m**
  - Files: `src/lib/schemas/api.ts`, `src/lib/schemas/widgets.ts`, `src/lib/cache/ttl-cache.ts`, `src/lib/scrapers/stocks.ts`, `src/app/api/stocks/route.ts`, `src/widgets/stock-watchlist/StockWatchlistWidget.tsx`
  - Yêu cầu: Proxy Yahoo Finance Chart API v8 (`interval=1d&range=5d`), tự gắn `.VN` cho mã VN (`FPT.VN`, `VCB.VN`, `HPG.VN`, `VNM.VN`, `^VNINDEX.VN`) và giữ mã quốc tế (`AAPL`, `NVDA`); hard limit `max(3)` ở Zod schema, API và UI; preset `^VNINDEX`, `FPT`, `VCB`, `HPG`, `VNM`, `MWG`, `TCB`.
- [ ] **Task C5: Cập nhật Petrolimex (`webgia.com` + ưu tiên `E10 RON95`) & Mini Pill**
  - Files: `src/lib/scrapers/petrolimex.ts`, `src/lib/hud/summaries.ts`, `src/components/hud/CornerHudRoot.tsx`, `src/components/hud/AccordionWidgetItem.tsx`
  - Yêu cầu: Bổ sung `https://webgia.com/gia-xang-dau/petrolimex/` cho Vùng 1 & Vùng 2 (đọc chuẩn `Xăng E10 RON 95-V`, `Xăng E10 RON 95-III`, `Xăng E5 RON 92-II`, `DO 0,001S-V`, `DO 0,05S-II`, `Dầu hỏa 2-K`); dòng tóm tắt ưu tiên `E10 RON95 · ... đ`; Mini Pill hiển thị `Nhiệt độ · Xăng E10 · Vàng XAU (hoặc Lịch thi) · Focus timer`.
- [ ] **Task C6: Mở rộng Unit & UI Tests và nghiệm thu 4 lệnh kiểm tra**
  - Files: `tests/unit/scrapers.test.ts`, `tests/unit/storage.test.ts`, `tests/unit/export-import.test.ts`, `tests/ui/registry.test.ts`, `tests/ui/corner-hud.test.tsx`
