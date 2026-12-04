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
  - Vùng nền ngoài cùng giữ sạch sẽ tối giản (`#09090b`) + duy nhất gợi ý phím tắt nhỏ ở góc dưới trái (`Alt + D đóng/mở nhanh`) để tương thích 100% Chrome Side Panel; 3 chế độ nền (`wallpaper`, `acrylic`, `midnight`) và ảnh nền tùy chỉnh phủ trực tiếp bên trong thanh `432px` kèm lớp phủ tối Scrim (`20%–80%`).
  - Viên thuốc nổi **Mini Pill** luôn neo góc dưới phải, hiển thị 1 dòng dữ liệu sống thu gọn (`Nhiệt độ hiện tại · Xăng E10 · Vàng nội địa (hoặc Lịch thi gần nhất)` + `Đồng hồ Focus` chỉ hiện khi timer đang chạy).
  - Bấm Mini Pill hoặc nhấn `Alt + D` trượt mở/đóng thanh **Corner Panel** (`w-[calc(100vw-24px)] sm:w-[432px]`, vỏ ngoài `overflow-visible` để khung mèo/SVG vắt mép trên tự nhiên, lớp nền kính bên trong `overflow-hidden rounded-2xl`) mượt mà (`cubic-bezier(0.23, 1, 0.32, 1)`, `220ms`). Phím tắt `Alt + D` tự động bỏ qua khi `event.target` là `INPUT`, `TEXTAREA`, `SELECT` hoặc `isContentEditable`.
  - Header Corner Panel hiển thị lời chào/trạng thái tùy chỉnh (có công tắc ẩn/hiện), ngày giờ hiện tại (`tabular-nums`, khởi tạo `null` -> `--:--` trước khi mount để tránh Hydration Mismatch), số widget đang bật, nút **Tùy biến**, nút **Mở/Thu gọn tất cả thẻ**, và nút **Thu gọn về Mini Pill (`-`)**.
- **AC-2 (Khay Tùy biến, Hệ thống Khung Discord-style, Trình cắt nền, Onboarding & Lưu trữ an toàn):**
  - **Onboarding lần đầu (`hasCompletedOnboarding`):** Thêm `hasCompletedOnboarding?: boolean` vào `DashboardDocument` (mặc định `false` khi `localStorage` trống, tự coi là `true` nếu đã có dữ liệu cũ trong `localStorage`). Khi `hasCompletedOnboarding === false`, hiển thị màn hình chọn nhanh gọn ngay bên trong thanh 432px: mặc định bật sẵn (không tắt) **Đồng hồ + Thời tiết**, giữ nguyên thanh **Pomodoro Focus** ở đáy, cho phép tích chọn `gold-price`, `petrolimex`, `stock-watchlist`, `exam-countdown`, `evn-calculator`, `personal-metrics`.
  - **Tạm ẩn `pc-price-tracker`:** Không hiển thị trong Onboarding, ẩn khỏi danh sách mặc định (`it-life` template & `AddWidgetDrawer`), nhưng giữ nguyên mã nguồn & đăng ký trong `WidgetRegistry` để tương thích ngược và kích hoạt ở giai đoạn sau.
  - **Hệ thống 6 Mẫu Khung + Custom Frame (`src/components/hud/frames/`):**
    - 3 khung ảnh mèo cắt tách nền trong `public/frames/` (`cat-bsh`, `cat-tabby`, `cat-duo`) nằm vắt trên mép trên thanh (`185–215px`, rơi về SVG fallback nếu ảnh lỗi) kèm viền mảnh & dấu chân SVG góc dưới.
    - 3 khung SVG vector (`silver-rose`, `cyber-hud`, `sakura-dusk`, tách `topCap`/`bottomCap`, `< 6 KB`).
    - Chế độ `none` và `custom` (tải PNG/WebP nền trong suốt cho vị trí `topOverlay`/`bottomOverlay`/`fullOverlay`, kiểm tra 12-byte magic bytes, nén Canvas về chiều ngang `<= 460px`).
  - **Hiệu ứng bên trong siêu nhẹ (`AmbientEffectLayer.tsx`):** `none`, `starlight` (12 chấm sao), `petals` (7 cánh hoa SVG trôi dọc 2 cạnh), `shimmer` (ánh quét viền 8s) chỉ animate `transform`/`opacity` (`<= 14` DOM nodes), tự tạm dừng khi `visibilityState === 'hidden'`, thu gọn về Mini Pill, bật `batterySaver`, hoặc `prefers-reduced-motion: reduce`.
  - **4 tính năng cá nhân hóa & Trình cắt nền mini (`WallpaperCropperModal.tsx`):**
    - 4 Vibe Presets 1 chạm (`Liquid Glass`, `Win 11 Acrylic`, `Mèo Cozy`, `Dev Mono`).
    - Lời chào/tên riêng trên Header (`headerGreeting` + `showHeaderGreeting`).
    - 3 kiểu font (`sans`, `mono`, `rounded`), 2 mật độ (`compact`, `comfortable`), và `<input type="color">` tự do bên cạnh 5 màu nhấn mẫu.
    - Trình cắt & căn nền tỷ lệ dọc `432px` (kéo X/Y, Zoom `1x–2.5x`, Scrim `20%–80%`), xuất Canvas `480×860px` WebP/JPEG `< 150 KB` để lưu bền vững vào `localStorage`.
  - **Sửa lỗi UX xóa nhầm widget (`AccordionWidgetItem.tsx`):** Bỏ hẳn nút `✕` khỏi tiêu đề thẻ widget; khi mở cài đặt widget thanh đầu đổi sang nút `← Xong`, nút **"Ẩn widget này"** nằm ở đáy phần cài đặt kèm thông báo Hoàn tác (Undo) tự đóng sau 5 giây.
  - Sắp xếp & Ẩn/Hiện Widget, Thêm widget, Mẫu nhanh (Templates) và Xuất/Nhập JSON; slider cập nhật CSS trực tiếp mượt 60fps và debounce lưu `localStorage` `300ms`.
- **AC-3 (Accordion Widgets, Pomodoro Focus & Tối ưu hiệu năng):**
  - Danh sách widget xếp dọc dạng Accordion cuộn mượt (`.thin-scroll`, `overscroll-behavior: contain`): bọc `AccordionWidgetItem` bằng `React.memo` với callbacks ổn định để nhịp đếm 1s của PomodoroBar không re-render các thẻ widget; `glassBlur` mặc định `18px` và chỉ áp `backdrop-filter` ở vỏ ngoài `CornerHudPanel` + `MiniPill`; `ExamCountdownWidget` chỉ chạy ticker `1000ms` khi `isExpanded && visibilityState === 'visible'`.
  - Thanh **Pomodoro Focus** ghim cố định ở đáy panel: nút `-` / `+` chỉnh thời gian (`5–60` phút, bước `5` phút), đồng hồ đếm ngược `MM:SS` (`tabular-nums`), nút **Đặt lại**, và nút **Focus / Tạm dừng**.
  - Giữ nguyên `WidgetRegistry` (đầy đủ 8 widget, trong đó `pc-price-tracker` gắn cờ ẩn khỏi catalog mặc định) và `DashboardRepository` + `LocalStorageAdapter` + `supabase/schema.sql`.
- **AC-4 (Backend Proxy, TTL Cache, Auto-Refresh & Edge CDN Cache):**
  - Toàn bộ route `/api/weather`, `/api/petrolimex`, `/api/gold`, `/api/stocks`, `/api/pc-price` trả về chuẩn `{ data, updatedAt, source, stale? }` hoặc `{ error: { code, message } }`.
  - Outbound fetch có `AbortSignal.timeout(8000)`, In-Memory LRU + TTL Cache gắn `globalThis` (`weather`: 15m, `petrolimex`: 2h, `gold`: 15m, `stocks`: 10m, `pc-price`: 60m), SSRF guard + DNS pinning, Rate Limiter, Vercel Edge `Cache-Control: public, s-maxage=..., stale-while-revalidate=...` khi không có `?refresh=1` (`/api/weather` 900, `/api/gold` 900, `/api/stocks` 600, `/api/petrolimex` 7200), và client `useWidgetQuery` tự làm mới ngầm theo chu kỳ khi `visibilityState === 'visible'`.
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
  'RATE_LIMITED',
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

export const HudFrameIdSchema = z.enum([
  'none',
  'cat-bsh',
  'cat-tabby',
  'cat-duo',
  'silver-rose',
  'cyber-hud',
  'sakura-dusk',
  'custom',
]);
export type HudFrameId = z.infer<typeof HudFrameIdSchema>;

export const CustomFramePlacementSchema = z.enum([
  'topOverlay',
  'bottomOverlay',
  'fullOverlay',
]);
export type CustomFramePlacement = z.infer<typeof CustomFramePlacementSchema>;

export const AmbientEffectIdSchema = z.enum([
  'none',
  'starlight',
  'petals',
  'shimmer',
]);
export type AmbientEffectId = z.infer<typeof AmbientEffectIdSchema>;

export const HudFontPresetSchema = z.enum(['sans', 'mono', 'rounded']);
export type HudFontPreset = z.infer<typeof HudFontPresetSchema>;

export const HudDensitySchema = z.enum(['compact', 'comfortable']);
export type HudDensity = z.infer<typeof HudDensitySchema>;

export const AppearanceAccentColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/);

export const DashboardAppearanceSchema = z.object({
  bgMode: z.enum(['wallpaper', 'acrylic', 'midnight']).default('wallpaper'),
  customWallpaperDataUrl: z.string().max(350_000).nullable().default(null),
  wallpaperScrim: z.number().min(0.2).max(0.8).default(0.42),
  glassAlpha: z.number().min(0.45).max(0.92).default(0.72),
  glassBlur: z.number().min(8).max(36).default(18),
  accentColor: AppearanceAccentColorSchema.default('#38bdf8'),
  frameId: HudFrameIdSchema.default('none'),
  customFrameDataUrl: z.string().max(350_000).nullable().default(null),
  customFramePlacement: CustomFramePlacementSchema.default('topOverlay'),
  ambientEffect: AmbientEffectIdSchema.default('none'),
  batterySaver: z.boolean().default(false),
  headerGreeting: z.string().max(48).default(''),
  showHeaderGreeting: z.boolean().default(true),
  fontPreset: HudFontPresetSchema.default('sans'),
  density: HudDensitySchema.default('comfortable'),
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
  isExpanded?: boolean;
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

---

## 6. Upgrade v2 (Discord-style Frames, Ambient Effects, Panel Cropper, Personalization & Performance)

- **D1 (Schemas, Appearance & Edge CDN Cache):**
  - Mở rộng `DashboardAppearanceSchema` tương thích ngược hoàn toàn (`frameId`, `customFrameDataUrl`, `customFramePlacement`, `ambientEffect`, `batterySaver`, `wallpaperScrim`, `headerGreeting`, `showHeaderGreeting`, `fontPreset`, `density`, `accentColor` mở rộng `#rrggbb` + `glassBlur` mặc định `18px`).
  - Thêm header `Cache-Control: public, max-age=0, s-maxage=..., stale-while-revalidate=...` khi không có `?refresh=1` trên `/api/weather` (`900`), `/api/gold` (`900`), `/api/stocks` (`600`), `/api/petrolimex` (`7200`) và `no-store` khi có `?refresh=1` hoặc fallback lỗi; client `useWidgetQuery` truyền `cache: 'no-store'` tránh giữ cache trình duyệt.
- **D2 (6 Mẫu Khung + Custom PNG/WebP Frame & Hiệu ứng bên trong):**
  - Vỏ ngoài `CornerHudPanel` dùng `overflow-visible`, lớp nền kính bên trong dùng `overflow-hidden rounded-2xl`.
  - `src/components/hud/frames/`: 3 khung mèo ảnh cắt `public/frames/cat-{bsh,tabby,duo}-top.png` (SVG fallback khi `onError`) + 3 khung SVG `silver-rose`, `cyber-hud`, `sakura-dusk` + `custom` PNG/WebP (12-byte magic bytes, resize Canvas `<= 460px`).
  - `src/components/hud/effects/AmbientEffectLayer.tsx`: `none`, `starlight`, `petals`, `shimmer` (`<= 14` DOM nodes, thuần `transform`/`opacity`, tự tạm dừng khi ẩn tab / thu gọn Mini Pill / Tiết kiệm pin / `prefers-reduced-motion`).
- **D3 (Wallpaper trong thanh 432px + `WallpaperCropperModal.tsx` & Cá nhân hóa + Sửa UX xóa nhầm):**
  - Đưa nền + ảnh tùy chỉnh + Scrim vào trực tiếp trong thanh `432px`; hộp thoại `<dialog>` `WallpaperCropperModal` cắt tỷ lệ dọc `480×860px` (`< 150 KB` WebP/JPEG).
  - 4 Vibe Presets 1 chạm, lời chào Header, 3 font + 2 mật độ + color picker tự do trong `CustomizerTray.tsx`.
  - Bỏ nút `✕` khỏi thanh tiêu đề `AccordionWidgetItem.tsx`, đổi thanh đầu khi mở cài đặt sang `← Xong`, nút **"Ẩn widget này"** ở đáy phần cài đặt kèm Undo 5 giây.
- **D4 (Tối ưu RAM / GPU & Kiểm thử):**
  - Dừng ticker `1000ms` của `ExamCountdownWidget` khi đóng thẻ hoặc `visibilityState === 'hidden'`; bọc `React.memo` chặn re-render từ Pomodoro; debounce lưu `localStorage` `300ms`; test đầy đủ khung mèo, hiệu ứng, UX ẩn widget và `Cache-Control`.
- **D5 (Tự động hóa Pomodoro → Deep Work & Cỡ cốc Uống nước):**
  - `usePomodoro({ onComplete })`: khi Focus đếm về `00:00`, `CornerHudRoot.tsx` gọi `useDashboard().logPomodoroFocusSession(durationMinutes)` tự nhận diện chỉ số Deep Work / Giờ học trong `personal-metrics` (nếu `giờ` cộng `Number((durationMinutes / 60).toFixed(2))`, nếu `phút` cộng `durationMinutes`), cập nhật `history` ngày hôm nay (`Asia/Ho_Chi_Minh`) và hiển thị thông báo gọn.
  - `PersonalMetricItemSchema`: bổ sung trường optional `cupVolumeMl?: number` (tương thích ngược `localStorage` cũ); trong `PersonalMetricsWidget.tsx`, với chỉ số Uống nước (`ml`, mục tiêu mặc định `2000 ml`) chưa thiết lập `cupVolumeMl`, khi bấm `+` hoặc mở cài đặt sẽ hiện hộp chọn nhanh *"Cốc của bạn dung tích bao nhiêu ml?"* (`200 ml`, `250 ml`, `300 ml`, `500 ml` + ô tự nhập), gán `step = cupVolumeMl` và hiển thị nhãn `+...ml` cho phép đổi bất kỳ lúc nào.
- **D6 (Chế độ thanh phụ `/embed`, Chrome Side Panel Extension MV3 & CI):**
  - Route `src/app/embed/page.tsx` render `<CornerHudRoot mode="embed" />` dùng chung 100% logic & giao diện với trang chính: bỏ `BackdropStage` & `MiniPill`, mở cố định (`open = true`), lấp đầy Side Panel (`w-full h-[100dvh] rounded-none border-0`), ẩn nút thu gọn `-`, tự thêm `pt-[64px]` phía trên Header khi dùng khung mèo (`cat-bsh`, `cat-tabby`, `cat-duo`) để không cắt đầu ảnh mèo ở mép trên Side Panel.
  - Security headers (`next.config.ts` & `src/proxy.ts`): giữ `X-Frame-Options: DENY` và `frame-ancestors 'none'` cho `/` và `/api/*`; riêng `/embed` bỏ `X-Frame-Options: DENY` và đặt CSP `frame-ancestors 'self' chrome-extension://*`.
  - Chrome Extension Manifest V3 (`extension/`): quyền tối thiểu `["sidePanel", "storage"]`, `background.js` gọi `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`, `config.js` khai báo `DASHBOARD_EMBED_URL`, `sidepanel.html` + `sidepanel.js` không inline script kèm fallback tiếng Việt khi mất kết nối và bridge `chrome.storage.local` xác thực chặt `event.origin === new URL(DASHBOARD_EMBED_URL).origin` (`HUD_STORAGE_GET` / `HUD_STORAGE_SET` / `HUD_STORAGE_REMOVE`), phím tắt `_execute_action` `Alt+D`, kèm 3 PNG icons (`16`, `48`, `128`). Trong `src/lib/storage/extension-storage-adapter.ts`, `mode === 'embed'` dùng bridge này với timeout `1500ms` và tự fallback `localDashboardRepository` nếu mở ngoài Extension.
  - GitHub Actions CI (`.github/workflows/ci.yml`): chạy tự động `typecheck`, `lint`, `test`, `build` trên Node 22 khi `push` / `pull_request` vào `main`.
- **D7 (Final Polish v1.0 — Focus Mode #466 & Micro-interactions):**
  - `src/components/hud/PomodoroBar.tsx`: tích hợp vòng tròn tiến độ SVG `44×44px` (`r="19"`, nét nền `color-mix`, nét tiến độ `--accent` + hào quang thở 4s tự tạm dừng khi `visibilityState === 'hidden'`), hiệu ứng biến hình Mặt trăng ↔ Đồng hồ `MM:SS` (`tabular-nums`), công tắc lò xo co giãn (`role="switch"`, `aria-checked`, `:active` giãn thumb `22px → 27px`), thanh phụ chỉnh nhanh `5–60 phút` tự chuyển `"Đang tập trung · Tạm ẩn xao nhãng"` khi chạy, và live region `role="status"` `sr-only`.
  - `src/components/hud/CornerHudPanel.tsx` & `src/hooks/useDashboard.ts`: tự động làm dịu `opacity-55` cho widget ngoài luồng học tập (`gold-price`, `petrolimex`, `stock-watchlist`) khi Focus đang chạy (hiện rõ `100%` khi hover/focus-within); nâng cấp Toast thông báo dùng `@starting-style` trượt từ trên xuống kèm nút `Hoàn tác` nổi bật (bao gồm cả hoàn tác phiên Deep Work vừa cộng).
  - `src/components/hud/CustomizerTray.tsx`, `src/widgets/evn-calculator/EvnCalculatorWidget.tsx`, `src/components/layout/ExportImportModal.tsx`: thay checkbox Tab `Widget` bằng công tắc lò xo `36×20px` (`role="switch"`); bổ sung phản hồi nút xác nhận `1,2s` (`"Đã tính"` với icon `Check` cho EVN Calculator, `"Đã lưu"` cho tải xuống `.json`), tôn trọng toàn bộ `@media (prefers-reduced-motion: reduce)`.
- **D8 (Laws of UX & Tính năng mới v1.1):**
  - **Thanh trượt kính trong trẻo & Bảo vệ chữ (Law of Prägnanz):** `DashboardAppearanceSchema`, `CustomizerTray.tsx` và `WallpaperCropperModal.tsx` mở giới hạn tối thiểu `glassAlpha` `0–92%` (mặc định `0.45`), `glassBlur` `0–36px` (mặc định `8`), `wallpaperScrim` `0–80%` (mặc định `0.20`), giữ tương thích ngược `localStorage` cũ. `CornerHudPanel.tsx` tự động áp dụng `text-shadow: 0 1px 3px rgba(0, 0, 0, 0.78)` (`data-text-shadow="true"`) khi dùng ảnh nền riêng hoặc `glassAlpha < 0.55`.
  - **Bật lại & Nâng cấp `pc-price-tracker` (`RAM & Linh kiện`):** Gỡ `hiddenFromCatalog` trong `widget-registry.ts`, đưa trở lại `OnboardingPanel.tsx`, `AddWidgetDrawer.tsx` và `useDashboard.ts`; bổ sung `PC_PART_QUICK_PRESETS` (`RAM DDR5 16GB 5600MHz`, `RAM DDR5 32GB Kit`, `SSD NVMe Gen4 1TB`, `RTX 4060 / 5060`) khi trống hoặc trong form nhập kèm dán link shop VN & giá mục tiêu.
  - **Liên kết 2 chiều Deep Work ↔ Focus Mode & Đánh giá mục tiêu ngày (Goal-Gradient, Zeigarnik & Peak-End Rule):** `usePomodoro` bổ sung `startFocus`; truyền `focusSync` (`isRunning`, `formattedTime`, `durationMinutes`, `startFocus`) và `onNotify` xuống `PersonalMetricsWidget` (riêng widget này cập nhật mỗi giây, không ảnh hưởng memoization của các widget khác); hiển thị `▶ Học ngay` / `Đang học · MM:SS`, tóm tắt `MM:SS · x/y đơn vị`, dòng trạng thái *"Còn thiếu X phút nữa..."* / *"Còn thiếu X ml"*, badge `Đủ mục tiêu ngày ✓` kèm viền sáng dịu (tôn trọng `prefers-reduced-motion`) và toast chúc mừng khi đạt 100%.
  - **Laws of UX thực chiến:** Rút gọn tiêu đề tránh cắt cụt trên `432px` (`Chứng khoán`, `Xăng dầu`, `Tiền điện EVN`, `RAM & Linh kiện`); `StockWatchlistWidget.tsx` gom nút chọn nhanh & ô nhập khi đủ 3/3 mã vào nút **"Đổi mã (3/3)"** (Hick's Law); mở rộng nút tương tác thường xuyên lên `30×30px` / `32×32px` (Fitts's Law).
- **D9 (Widget Giá RAM & Linh kiện PC — Pool 9 nguồn 2 đợt, Cache 6h & Live Source Probe):**
  - **Pool 9 nguồn chia 2 đợt (`src/lib/scrapers/pc-search.ts`):** Truy vấn song song qua `Promise.allSettled` (`timeoutMs = 5500ms`, `maxBytes = 1.5MB`, gửi browser headers `User-Agent` / `Accept` / `Accept-Language: vi-VN,vi;q=0.9,en;q=0.8` trong `safeFetchText`, giữ nguyên SSRF allowlist `PC_SEARCH_ALLOWED_HOSTS`):
    - *Đợt 1 (Ưu tiên cao — 5 nguồn):* **An Phát PC** (`www.anphatpc.com.vn`), **Phúc Anh** (`www.phucanh.vn`), **Nguyễn Công PC** (`nguyencongpc.vn`), **HACOM** (`hacom.vn`), **TNC Store** (`tncstore.vn` / `www.tncstore.vn`).
    - *Đợt 2 (Dự phòng — 4 nguồn, gọi tự động khi đợt 1 trả về `< 3` báo giá `ok`):* **KCC Shop** (`kccshop.vn`), **Hoàng Hà PC** (`hoanghapc.vn`), **MemoryZone** (`memoryzone.com.vn`), **GearVN** (`gearvn.com`).
  - **Chọn 3 báo giá minh bạch & Parser linh hoạt HuraSoft/Haravan:** Ưu tiên tối đa `3` báo giá `status: 'ok'` có điểm khớp model cao nhất rồi sắp xếp theo giá tăng dần; chỉ hiện dòng lỗi nếu toàn pool có `< 3` nguồn `ok`. Bổ sung selector dùng chung + fallback `article`/`li`/container kèm lọc giá gạch ngang `<del>`/`<s>`/`.old-price`/`.price-old`/`.compare-price` và ghi nhận chi tiết `errorCode` (`cloudflare`, `timeout`, `http_error`, `parse_empty`, `no_match`, `network_error`), `httpStatus`, `latencyMs`, `candidatesCount`.
  - **Live Source Probe (`GET /api/pc-price/health?model=...`, UI "Test nguồn" & CLI `npm run test:pc-sources`):** Endpoint `no-store` kèm rate-limit riêng (`pc-price-health`) kiểm tra đồng thời cả 9 nguồn và trả trạng thái từng shop (`ok`, `no_match`, `blocked`, `timeout`, `parse_empty`, `http_error`) kèm `errorDetail` tiếng Việt; tích hợp ngăn **Test nguồn** trong `PcPriceTrackerWidget.tsx` và script CLI `scripts/probe-pc-sources.ts`.
  - **Cache 6h & URL Fallback:** Giữ nguyên `pcSearchCache` TTL `6 giờ` (`Cache-Control: public, max-age=0, s-maxage=21600, stale-while-revalidate=86400`), không polling `setInterval` ở client; chế độ `Dán link cụ thể` (`POST /api/pc-price`) hỗ trợ thêm `hoanghapc.vn` và `cellphones.com.vn`.
- **D10 (Focus Mode Sóng Biển 4 Mẫu Đồng Hồ & Trình Phát Nhạc YouTube Hàng Đợi Kiểu Bot Discord):**
  - **Focus Mode Sóng Biển & Đồng bộ YouTube (`src/components/hud/FocusOverlay.tsx`, `src/components/hud/PullCordLamp.tsx`, `src/components/hud/CornerHudPanel.tsx`, `src/components/hud/effects/AmbientEffectLayer.tsx`, `src/components/layout/AddWidgetDrawer.tsx`, `src/app/globals.css`):** Khi bật Focus Mode (`PomodoroBar` hoặc `▶ Học ngay`), ẩn mượt toàn bộ header, danh sách widget và thanh Pomodoro phía sau bằng `opacity-0 pointer-events-none select-none` (`transition-opacity duration-300`, `hud-toast-banner` dùng `absolute inset-x-2.5 top-2 z-30` chống xô lệch layout), tạm dừng & ẩn `AmbientEffectLayer` (`hiddenForFocus`) và tự pause mọi CSS/SVG/rAF animation khi `document.hidden === true` (`.hud-paused-animations`); giữ lại ảnh nền/cat phía sau scrim không dùng `backdrop-blur` toàn màn hình; `AddWidgetDrawer` dùng nền đặc `bg-[#0f131d]/95 backdrop-blur-xl` chống xuyên chữ. Nâng cấp **Focus Mode** lên đúng **3 hệ nguyên tố** qua `FocusClockStyleSchema` (`water`, `dark`, `fire`, mặc định `'water'`, kèm `z.preprocess` migrate tự động dữ liệu `localStorage`/JSON cũ: `'chill' | 'modern' | 'clean' → 'water'`, `'classic' → 'dark'`): chỉ mount hiệu ứng nền + đồng hồ của đúng hệ đang chọn:
    - **`💧 Water` (`water`):** Nền nước biển `linear-gradient(180deg, rgba(14,74,142,0.26) 0%, rgba(7,32,68,0.34) 100%)`, sóng bọt trắng dâng chậm `~2.9s` rồi unmount lớp sóng/bọt để giảm tải GPU, 2 tia sáng mặt nước (`linear-gradient`, không `blur`), 6 bong bóng nền, tàu Going Merry (`/focus/going-merry.png`, fallback SVG) và đồng hồ **cốc thủy tinh 130%** (`248×274px`, mực nước `cupY = 46 + (1 - pct / 100) * 186`, chữ `56px`).
    - **`🌙 Dark` (`dark`):** Nền radial tối sâu chuyển mượt theo công tắc đèn dây kéo **Lucian #465 (`PullCordLamp.tsx`)** có vật lý lò xo 4 sub-steps (`PX=150, PY=-40, AX=176, AY=126, RX=176, RY=206, PULL=26`, `role="switch"`) và **đồng hồ lật (Flip Clock)** tương phản cao (`118×126px`, chữ `66px`): khi bật đèn chuyển sang thẻ kem vàng ấm (`#FFF7E4 → #EAD4A4`), chữ `#1A140C`, bản lề `#B8873B`, dấu `:` `#FFD875`.
    - **`🔥 Fire` (`fire`):** Nền radial lửa cháy deadline, ngọn lửa SVG bập bùng dưới đáy kèm 6 tàn lửa, đồng hồ **Đùi thịt nướng anime (`FireMeatClock`)** `356×230px` kèm badge trạng thái (`🔥 CHÁY DEADLINE` / `⚡ SẮP XONG RỒI`) và thanh tiến độ lửa `240px`.
  - **Trình phát nhạc YouTube hàng đợi (`src/components/hud/MusicPlayerProvider.tsx`, `src/widgets/yt-music-queue/YoutubeMusicWidget.tsx`, `src/lib/music/*`):** Single-instance `YouTubePlayerHost` đặt ở `CornerHudRoot` bên ngoài danh sách widget và `FocusOverlay` (truyền `origin` cho IFrame API), mặc định `loopMode: 'all'`. Đồng bộ điều khiển `Next`/`Prev` tức thời từ ref/state, gọi `loadVideoById` ngay khi chuyển bài, disable `Prev`/`Next` ở hai đầu khi `loopMode === 'off'`, đánh dấu `playable: false` (huy hiệu `Chặn nhúng` + nút `Thử lại`) và bỏ qua đúng theo chiều di chuyển (`next`/`prev`) khi gặp lỗi `101`/`150`; khi bấm chọn phát thủ công hoặc bấm `Thử lại`/`Play`, tự động reset `playable: true` (`setTrackPlayable`) và thử tải lại video. Kéo âm lượng về `0` tự đồng bộ tắt tiếng và lưu `lastNonZeroVolumeRef` để khi bấm `toggleMute()` khôi phục âm lượng `>= 30` kèm `unMute()`/`setVolume()`. Mini Player trong Focus Mode bố cục 2 hàng gọn chuẩn `375px–432px`, tích hợp nút `+` dán thêm nhiều link ngay khi đang nghe (không ngắt bài hiện tại), thanh trượt âm lượng `0–100%` + tắt/bật tiếng, cụm `Prev/Play-Pause/Next`, và nút `×` (`pause()` khi có bài, ẩn giữ trạng thái phiên tại `CornerHudPanel` với nút `"♪ Mở nhạc"`). Hỗ trợ dán hàng loạt nhiều link (`parseMultipleYouTubeUrls`, khử trùng theo `videoId`, hiển thị `Bài X/Y`) ở cả widget và Focus Mini Player.
  - **Endpoint `GET /api/music/oembed?url=...` & CSP YouTube:** Validate chặt bằng Zod (`parseYouTubeUrl` / `parseYouTubeVideoId` chỉ cho phép HTTPS thuộc `youtube.com`, `www.youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be` với `videoId` 11 ký tự), rate-limit `music-oembed`, gửi `Accept-Language`, phân tách rõ `403` (tắt nhúng) / `404` (không tìm thấy), cache TTL `24 giờ` (`musicOembedCache`), và cập nhật CSP trong `src/proxy.ts` cho phép tối thiểu `script-src` (`youtube.com`, `s.ytimg.com`), `frame-src` (`youtube.com`, `youtube-nocookie.com`) và `img-src` (`i.ytimg.com`) mà không nới `unsafe-eval` production hay wildcard `*`.
- **D11 (Hệ thống Chỉ số cá nhân Nâng cấp — 3 Vòng Tiến Độ, Heatmap 28 Ngày, Streak Freeze, Session Label & Last-Time Tracker):**
  - **Schema & Tương thích ngược (`src/lib/schemas/widgets.ts`, `src/lib/personal/metrics.ts`):** Mở rộng `PersonalMetricsConfigSchema` với giá trị `.default(...)` hoàn toàn tương thích ngược `localStorage` cũ: `dailyHistory` (bản ghi theo ngày gồm `deepWorkMinutes`, `waterMl`, `habitsDone`, `habitsTotal`, `frozen?`, `sessions?`, tự động cắt tỉa tối đa 30 ngày gần nhất), `habits` (tối đa 6 thói quen ngày, mặc định 3 mục gợi ý), `lastTimeItems` (tối đa 8 mục "Lần cuối làm X", mặc định `Vệ sinh PC` 30 ngày, `Backup dự án` 14 ngày, `Thay ga giường` 14 ngày), và `activeSessionLabel` (tối đa 60 ký tự). Module thuần `src/lib/personal/metrics.ts` cung cấp `computeDailyScorePct` (`0–100%` clamp), `computeStreakStats` (`currentStreak`, `longestStreak`, `freezesUsedThisMonth` tối đa 2 lượt/tháng giữ chuỗi qua ngày đóng băng), `build28DayHeatmap` (28 ô với 4 mức `0–3` và `frozen`), và `computeLastTimeStatus` (`daysAgo`, `overdue`).
  - **Thanh tóm tắt HUD (`src/lib/hud/summaries.ts`, `src/widgets/personal-metrics/PersonalMetricsWidget.tsx`, `src/components/hud/AccordionWidgetItem.tsx`):** Khi thu gọn (và không chạy Focus), hiển thị 3 vòng SVG `17×17px` (`#F5C24E` Deep Work, `#38BDF8` Nước uống, `#4ADE80` Thói quen) cùng chuỗi **`XX% · 🔥 N ngày`** (`tabular-nums`).
  - **Nhãn phiên Focus & Chấm chu kỳ (`src/components/hud/FocusOverlay.tsx`, `src/hooks/useDashboard.ts`, `src/hooks/usePomodoro.ts`):** Đồng bộ ô nhập `"Đang làm gì? (vd: Ôn CSDL, Fix bug...)"` và 4 chấm chu kỳ Pomodoro (`● ● ○ ○` theo số phiên hoàn thành trong ngày hôm nay, tự reset khi sang ngày địa phương mới) giữa `FocusOverlay` và `PersonalMetricsWidget`; khi phiên kết thúc `00:00`, tự động ghi nhận phiên `{ id, label, minutes, completedAt }` vào `dailyHistory[todayKey].sessions` kèm `Undo`.
  - **Giao diện 3 thẻ `432px` (`src/widgets/personal-metrics/PersonalMetricsWidget.tsx`):** (1) **Hôm nay** (nhãn phiên + chấm chu kỳ, Deep Work, Nước uống `+250ml`/`+500ml`/cốc tùy chỉnh, check thói quen ngày) kèm thanh **`Hoàn tác`** 1 chạm trong `3.5 giây`; (2) **Chuỗi & Heatmap `4 × 7` (28 ngày)** kèm nút `❄️ Đóng băng hôm nay` (`2/2` lượt/tháng) và hộp chi tiết từng ngày khi bấm ô Heatmap; (3) **Thẻ thu gọn `"Lần cuối làm X"`** mặc định gập gọn 1 dòng, bấm mở xem trạng thái quá hạn và nút 1 chạm **`Vừa làm`**.
- **D12 (Big Update Màn Hình Cài Đặt Riêng Biệt Tối Giản `SettingsView.tsx`):**
  - **Kiến trúc màn hình toàn phần `432px` (`src/components/hud/SettingsView.tsx`, `src/components/hud/CornerHudPanel.tsx`, `src/components/hud/CornerHudRoot.tsx`):** Khi bấm **`Tùy biến`**, phủ màn hình `SettingsView` (`bg-[#121016]/90 backdrop-blur-xl`, điểm nhấn amber `#F5C24E`, viền `border-white/10`) lên khung `432px` (chừa `pt-[64px]` khi bật khung mèo ở `/embed`) và ẩn mượt header, danh sách widget và `PomodoroBar` phía sau (`opacity-0 pointer-events-none select-none inert`), hỗ trợ phím `Esc` để quay lại HUD. Tuyệt đối không dùng emoji trang trí trên cả 4 tab và chỉ sử dụng đúng 3 icon nét mảnh `lucide-react` thuần chức năng (`ArrowLeft`, `ChevronUp`, `ChevronDown`).
  - **Header cố định & 4 Tab cố định (`role="tablist"`, `role="tab"` chỉ chữ):** Header gồm nút **`← Quay lại`**, tiêu đề **`Cài đặt`**, trạng thái **`Đã lưu`** / **`Đang lưu`**; 4 tab gồm **`Giao diện`**, **`Khung & FX`**, **`Widget`**, **`Dữ liệu`** (hỗ trợ mũi tên `ArrowLeft`/`ArrowRight`/`Home`/`End`):
    1. **Tab `Giao diện`:** Thẻ **Xem trước trực tiếp** phản ánh tức thì ảnh nền/chế độ nền, Đặc kính (`0–92%`), Độ mờ Blur (`0–36px`), Phủ tối nền (`0–80%`), Kiểu chữ (`sans | mono | rounded`) và Tên hiển thị (`headerGreeting`); nhóm **Cá nhân hóa & Ảnh nền** (ô nhập tên + công tắc `Hiện lời chào`, `Đổi ảnh`/`Xóa ảnh`, nền `Hoàng hôn | Dark Acrylic | Xanh đêm`); nhóm **Kính mờ & Độ sáng** (3 thanh trượt chuẩn native với sắc amber `#F5C24E` và 5 chấm + color picker màu nhấn); nhóm **Chữ & Mật độ** bổ sung đủ 3 mức **`Gọn` (`compact`) · `Cân bằng` (`balanced`) · `Thoáng` (`comfortable`)** trong `HudDensitySchema` và `AccordionWidgetItem.tsx`.
    2. **Tab `Khung & FX`:** Lưới 3 cột chọn 6 mẫu khung + `Không khung` + `Tải lên` (3 khung mèo PNG hiển thị thumbnail ảnh thật không dùng emoji mèo, khung SVG dùng swatch viền tối giản); nhóm **Hệ Focus Mode mặc định** segmented chỉ chữ **`Water` · `Dark` · `Fire`**; nhóm **Hiệu ứng nền ngoài HUD** với **`Cánh hoa`** (`petals`), **`Đom đóm`** (`fireflies` — 12 chấm amber GPU `transform`/`opacity` mới trong `AmbientEffectLayer.tsx`, giữ tương thích schema với `'starlight'`/`'shimmer'`), **`Tắt`** (kèm mô tả *"Tắt để tiết kiệm pin/GPU"*) và công tắc Tiết kiệm pin.
    3. **Tab `Widget` (xóa hoàn toàn luồng modal `AddWidgetDrawer` & `CustomizerTray` cũ):** Hiển thị đầy đủ **tất cả 9 widget** trên 1 danh sách thẻ duy nhất (tên + mô tả 1 dòng, nút `↑`/`↓` sắp xếp thứ tự, công tắc `role="switch"` tự khởi tạo instance mới hoặc bật/tắt `hiddenWidgetIds` tức thì chỉ với 1 chạm).
    4. **Tab `Dữ liệu`:** **Xuất cấu hình JSON** (`Tải JSON`), **Nhập cấu hình JSON** (`Chọn file` <= 512 KB, validate Zod + prototype pollution), **Mở lại Onboarding**, và **Đặt lại mặc định** với xác nhận 2 bước ngay trên nút (`Đặt lại` → `"Bấm lại để xác nhận"`).
- **D13 (Bộ Khung Sticker Nhiều Mảnh — `meo-8-be`, `onepiece` & `spiderman`):**
  - **Schema, Catalog & Settings (`src/lib/schemas/dashboard.ts`, `src/lib/hud/appearance.ts`, `src/components/hud/frames/frame-catalog.ts`, `src/components/hud/SettingsView.tsx`):** Bổ sung `'meo-8-be'`, `'onepiece'` (`One Piece`) và `'spiderman'` (`Spider-Man`) vào `HudFrameIdSchema` (re-export `HudFrameSchema` ở `appearance.ts`), hiển thị đủ ô chọn kèm ảnh thumbnail thật (`/frames/meo-8-be/01_top_center_hero.png`, `/frames/onepiece/01_top_chopper_sleep.png`, `/frames/spiderman/01_top_center_spidey_headphones.png`) trong Tab `Khung & FX` (không emoji trang trí).
  - **Lớp phủ dùng chung `StickerPackFrameOverlay.tsx` + `HudFrameOverlay.tsx` / `CornerHudPanel.tsx` / `FocusOverlay.tsx`:**
    - Toàn bộ sticker PNG dùng `pointer-events-none select-none`, `loading="lazy"`, `decoding="async"` và phân tầng z-index quanh lớp vỏ kính `z-10`:
      - **`meo-8-be` (8 PNG):** 3 bé đỉnh (`z-20`), 3 bé cạnh bên (`z-0` sau thân thẻ, ẩn trên `/embed` và `< 560px`), 2 bé đáy (`z-0` desktop, `z-20` trong khoảng đệm đáy trên `/embed` & `< 560px`).
      - **`onepiece` (7 PNG + viền nhấn vàng `border-amber-300/40`):** 3 sticker đỉnh `01`–`03` (`z-20`), 2 sticker cạnh bên `04_right_asce.png` & `05_left_chopper_manga.png` (`z-0`, ẩn trên `/embed` & `< 560px`), 2 sticker đáy `06_bot_left_jolly_roger.png` & `07_bot_right_going_merry.png` (`z-20` neo ngoài góc đáy).
      - **`spiderman` (6 PNG + viền nhấn đỏ `border-red-400/40`):** 2 sticker đỉnh `01_top_center_spidey_headphones.png` & `02_top_left_black_cap.png` (`z-20`), 2 sticker cạnh bên `03_right_friendly_note.png` & `04_left_filmstrip.png` (`z-0`, ẩn trên `/embed` & `< 560px`), 2 sticker đáy `05_bot_right_cd_disc.png` & `06_bot_left_swing_comic.png` (`z-20` neo ngoài góc đáy).
    - Trên `/embed` và màn hình hẹp `< 560px`: ẩn toàn bộ sticker cạnh bên, giữ nhóm sticker trên/dưới trong padding an toàn (`pt-[74px] pb-[68px]` trên `/embed`, `max-[559px]:pb-[58px]` trên viewport hẹp) truyền xuống cả `corner-hud-surface`, `SettingsView` và `FocusOverlay` để tuyệt đối không che `← Quay lại` hay `Thoát Focus Mode` và không gây cuộn ngang.
- **D14 (Hardening Bảo mật & Chống Lạm dụng Upstream):**
  - **Rate-Limit, Log IP ẩn danh & Cooldown `/api/weather` (`src/lib/security/api-guards.ts`, `src/app/api/weather/route.ts`):** `extractClientIp` khi không chạy trên Vercel/Trusted Proxy dùng khóa bán ẩn danh ổn định theo subnet IPv4 `/24` hoặc IPv6 `/48` + 8 ký tự SHA-256 của `user-agent` (`subnet:.../24:ua_...` hoặc `local:ua_...`); `enforceApiRateLimit` ghi `console.warn('[rate-limit]', ...)` khi trả `429` và hỗ trợ `ENABLE_IP_AUDIT_LOG === 'true'` log subnet `/24` ẩn danh (không log cookie/token/full IP); `/api/weather?refresh=1` áp dụng `FORCE_REFRESH_COOLDOWN_MS` (`60s`).
  - **Stocks SSRF Allowlist & Upstream Circuit Breaker (`src/lib/scrapers/stocks.ts`, `src/lib/http/circuit-breaker.ts`):** Giới hạn mã chứng khoán bằng allowlist `^(?:\^?VNINDEX(?:\.VN)?|[A-Z]{2,5}(?:\.VN)?)$` (trả `400` trên `/api/stocks`); bổ sung `UpstreamCircuitBreaker` gắn `globalThis` (`5` lỗi liên tiếp trong `5 phút` → `OPEN` `10 phút` → `HALF_OPEN` thử 1 request) cho `stocks`, `gold`, `petrolimex` và `weather`, trả cache cũ hoặc seed fallback kèm `circuitOpen: true` mà không gọi `fetch`.
  - **XSS Sanitization, Ảnh Raster & Extension `<iframe>` Sandbox (`src/lib/security/validators.ts`, `src/lib/hud/image-processor.ts`, `extension/sidepanel.html`):** Chuẩn hóa mọi text scrape qua `sanitizeScrapedText` (strip `<[^>]*>` và ký tự điều khiển); thu hẹp nhận diện ảnh raster ở client/magic-bytes/Data URL chỉ còn **PNG, JPEG, WebP** (từ chối GIF/AVIF/SVG); thay `allow="clipboard-write"` trên `<iframe id="hud-frame">` trong `extension/sidepanel.html` bằng `sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"`.
