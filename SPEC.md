# SPEC.md — Vietnam Real-World Widget Dashboard (Local MVP → Supabase/Vercel Ready)

> **Trạng thái:** Approved & Locked — Sẵn sàng cho Pre-Worktree Bootstrap và tách Worktree A / Worktree B.  
> **Ngôn ngữ hiển thị:** Tiếng Việt (UI & báo lỗi thân thiện); định danh code/types dùng tiếng Anh chuẩn.  
> **Stack mục tiêu:** Next.js App Router (React 19, TypeScript `strict: true`, `src/`), Tailwind CSS, `react-grid-layout` v2, `lucide-react`, `zod`, `cheerio`, `vitest`, `npm`.

---

## 0. Kiến trúc tổng thể & Quy tắc phối hợp Worktree

### 0.1 Phân tầng 3 lớp (Clean Separation)
1. **UI / Presentation (`src/app/`, `src/components/`, `src/widgets/`, `src/hooks/`)**: Chỉ xử lý hiển thị, kéo-thả layout, state cục bộ và gọi `/api/*` hoặc `DashboardRepository`. Tuyệt đối không fetch trực tiếp trang ngoài từ trình duyệt, không chứa logic scrape/tính toán nghiệp vụ phức tạp.
2. **Domain & Core Contracts (`src/lib/schemas/`, `src/lib/domain/`, `src/lib/registry/`, `src/lib/storage/`)**: Chứa Zod schemas (`schemaVersion: 1`), pure domain engines (tính điện EVN 5 bậc, đếm ngược `+07:00`, metrics, export/import, templates), `WidgetRegistry` và `DashboardRepository`.
3. **Server Proxy & Cache (`src/app/api/`, `src/lib/cache/`, `src/lib/http/`, `src/lib/scrapers/`)**: Đóng vai trò Backend-for-Frontend chống CORS, bảo vệ SSRF, timeout `8s`, In-Memory Bounded LRU + TTL Cache, và fallback `stale: true` / seed snapshot.

### 0.2 Pre-Worktree Bootstrap (Coordinator thực hiện trên nhánh `main` trước khi tách 2 Worktree)
Để Worktree A và Worktree B code song song không xung đột file dùng chung (`Shared-File Lock`) và đều chạy được `npx tsc --noEmit` độc lập:
1. Khởi tạo Next.js App Router (`npm`, TypeScript, Tailwind CSS, thư mục `src/`, `strict: true`) và cài sẵn toàn bộ dependencies: `react-grid-layout`, `lucide-react`, `zod`, `cheerio`, và devDependencies `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`.
2. Tạo và khóa các file **Shared Contracts** (được định nghĩa ở Mục 2) tại:
   - `src/lib/schemas/api.ts`
   - `src/lib/schemas/widgets.ts`
   - `src/lib/schemas/dashboard.ts`
   - `src/lib/registry/types.ts`
   - `src/lib/storage/repository.ts`
   - `src/lib/domain/contracts.ts`
   - `src/app/layout.tsx`, `package.json`, `vitest.config.ts`
3. Cấu hình sẵn `src/app/globals.css`:
   - Import CSS của `react-grid-layout/css/styles.css` và `react-resizable/css/styles.css`.
   - Khai báo tokens Light/Dark chuẩn `sharp-minimal-ui`, quy tắc `.theme-switching * { transition: none !important; }` (tắt transition khi đổi Light/Dark), và style tối giản sắc nét cho `.react-grid-placeholder` (để Worktree B không phải sửa `globals.css`).
4. Tạo sẵn **7 file stub đúng chữ ký export của mục 2.5** để Worktree B chạy `npx tsc --noEmit` và UI tests độc lập không bị lỗi thiếu module (Worktree A sẽ thay thế nội dung hoàn chỉnh ở Task A3–A4 mà giữ nguyên chữ ký export):
   - `src/lib/domain/evn.ts`
   - `src/lib/domain/exam.ts`
   - `src/lib/domain/metrics.ts`
   - `src/lib/domain/templates.ts`
   - `src/lib/domain/export-import.ts`
   - `src/lib/domain/weather-presets.ts`
   - `src/lib/storage/local-storage-adapter.ts`
5. Tách 2 Git Worktrees từ commit đã khóa contracts & stubs trên `main`:
   - **Worktree A (`feat/backend-core`)**: Backend Proxy APIs, Cache, SSRF Guard, Scrapers, hoàn thiện Domain Calculators & `LocalStorageAdapter` (thay thế 7 stub), `supabase/schema.sql`, Unit Tests.
   - **Worktree B (`feat/frontend-ui`)**: Grid Layout (`react-grid-layout` v2), Theme Light/Dark, Toolbar (Templates, Export/Import, Add Widget), `WidgetErrorBoundary`, `WidgetRegistry`, 6 Widgets UI, UI/Component Tests.

---

## 1. Goal & Acceptance Criteria

### 1.1 Mục tiêu sản phẩm
Xây dựng web dashboard dữ liệu đời thực dạng widget kéo-thả dành cho người dùng Việt Nam. Giai đoạn 1 chạy hoàn toàn ổn định dạng Local MVP (`localStorage` + Next.js Backend Proxy Route Handlers), đồng thời tách sẵn `DashboardRepository`, `CacheStore` và schema SQL để nâng cấp lên Supabase + Vercel ở giai đoạn 2 mà không phải viết lại UI hoặc domain logic.

### 1.2 Tiêu chí nghiệm thu (Measurable Acceptance Criteria)
- **AC-1 (Grid & Kéo-thả bền vững):**
  - Sử dụng `react-grid-layout` v2 (`useContainerWidth` + `ResponsiveGridLayout`, 5 breakpoints `lg/md/sm/xs/xxs`), không lỗi hydration mismatch trên Next.js App Router.
  - Kéo-thả, resize, thêm, xóa widget tự động lưu vào `localStorage` (`schemaVersion: 1`) với debounce `<= 300ms`; reload trang giữ nguyên 100% vị trí, kích thước và cấu hình từng widget.
  - Chỉ kéo được từ vùng `.widget-drag-handle`; tương tác với `<input>`, `<button>`, `<select>` bên trong widget không kích hoạt drag.
- **AC-2 (Kiến trúc mở rộng & Error Isolation):**
  - Toàn bộ 6 widget được đăng ký qua `WidgetRegistry` (gồm `type`, `title`, `description`, `icon`, `defaultSize`, `minSize`, `configSchema`, `defaultConfig`, `component`).
  - Mỗi widget được bọc bởi `WidgetErrorBoundary` độc lập; khi ép một widget throw runtime error, chỉ widget đó hiển thị fallback UI kèm nút **"Thử lại"** / **"Đặt lại cấu hình"**, 5 widget còn lại và thanh công cụ vẫn hoạt động bình thường.
  - Đủ interface `DashboardRepository` + `LocalStorageAdapter` chạy 100% ở MVP, kèm file tham khảo `supabase/schema.sql` (chưa cài SDK/Auth Supabase).
- **AC-3 (Backend Proxy, TTL Cache & Stale Fallback):**
  - Toàn bộ route `/api/weather`, `/api/petrolimex`, `/api/pc-price` trả về đúng format chuẩn `{ data, updatedAt, source, stale? }` hoặc `{ error: { code, message } }`.
  - Mọi outbound fetch đều có `AbortSignal.timeout(8000)`, kiểm tra bounded In-Memory LRU + TTL Cache (`weather`: 15 phút, `petrolimex`: 30 phút, `pc-price`: 60 phút).
  - `/api/petrolimex`: Khi trang nguồn lỗi/timeout/đổi DOM, trả về `stale cache` gần nhất (nếu có) hoặc `seed snapshot` kèm `stale: true` (HTTP 200), không trả 500 làm trắng widget.
  - `/api/pc-price`: Chặn 100% URL không phải `https://`, có credentials, port khác 443 hoặc trỏ về IP private/loopback/link-local/metadata (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`). Khi site đích chặn (403/429/Cloudflare) hoặc CSR không có giá, trả về mã `BLOCKED_OR_DYNAMIC` rõ ràng để widget giữ giá cũ và cho phép nhập giá thủ công.
- **AC-4 (6 Widget đúng nghiệp vụ Việt Nam):**
  1. **Thời tiết (`weather`):** Lấy từ Open-Meteo qua `/api/weather`, chọn từ preset tỉnh/TP Việt Nam (Hà Nội, TP.HCM, Đà Nẵng, Hải Phòng, Cần Thơ, Đà Lạt, Nha Trang) hoặc tọa độ, hiển thị nhiệt độ hiện tại, cảm giác như, độ ẩm, tốc độ gió, mô tả WMO tiếng Việt và dự báo 3–5 ngày.
  2. **Đếm ngược lịch thi (`exam-countdown`):** Hỗ trợ nhiều mốc thi theo múi giờ `+07:00` (`Asia/Ho_Chi_Minh`), có preset mẫu (Tốt nghiệp THPT, Đánh giá năng lực), thêm/sửa/xóa mốc, tự phân loại mốc sắp tới vs đã qua.
  3. **Giá xăng dầu Petrolimex (`petrolimex`):** Chuyển đổi nhanh Vùng 1 / Vùng 2, hiển thị đầy đủ các mặt hàng xăng/dầu (E10 RON 95-V, E10 RON 95-III, E5 RON 92-II, DO 0,001S-V, DO 0,05S-II, Dầu hỏa 2-K) bằng `tabular-nums`, badge rõ khi `stale: true` / `seed-fallback`.
  4. **Tính tiền điện sinh hoạt EVN 5 bậc (`evn-calculator`):** Áp dụng chính xác biểu giá Quyết định 2892/QĐ-BCT (từ `01/11/2026`): Bậc 1 (`0–100`: 1.901 đ), Bậc 2 (`101–200`: 2.289 đ), Bậc 3 (`201–400`: 2.894 đ), Bậc 4 (`401–700`: 3.456 đ), Bậc 5 (`701+`: 3.844 đ/kWh). Hỗ trợ nhập tổng kWh HOẶC chỉ số công tơ đầu–cuối, toggle VAT **8% / 10%** (mặc định 8%), tính số nguyên VNĐ không float drift, hiển thị bảng phân rã 5 bậc + trước thuế + VAT + tổng thanh toán.
  5. **Chỉ số cá nhân (`personal-metrics`):** Cho phép tạo/sửa/xóa nhiều metric tùy chỉnh (tên, giá trị, mục tiêu, đơn vị, bước nhảy `step`), bấm `+`/`-` cập nhật tức thì + lưu history theo ngày `+07:00`, hiển thị thanh tiến độ và SVG sparkline thuần.
  6. **Theo dõi giá linh kiện PC (`pc-price-tracker`):** Thêm linh kiện kèm URL shop VN (adapter GearVN, Phong Vũ, MemoryZone, An Phát, HACOM + fallback JSON-LD/meta tags), đặt giá mục tiêu (highlight đạt ngưỡng mục tiêu), làm mới giá từ `/api/pc-price`, và hỗ trợ nhập/cập nhật giá thủ công khi site đích chặn/CSR.
- **AC-5 (Export/Import JSON & 2 Templates mẫu):**
  - Có sẵn 2 template hoàn chỉnh: **"Sinh viên / Học tập"** và **"Dân IT / Đời sống"**, áp dụng tức thì không reload trang.
  - Export xuất file `.json` hợp lệ có `schemaVersion: 1`. Import kiểm tra file `<= 512 KB`, validate qua `DashboardDocumentSchema` và từng `configSchema` trong `WidgetRegistry`; nếu sai schema sẽ từ chối và báo lỗi rõ ràng, giữ nguyên dữ liệu cũ.
- **AC-6 (Sharp Minimal UI & Kiểm thử chất lượng):**
  - Tuân thủ 100% `sharp-minimal-ui`: Light (`#FAFAFA`/`#FFFFFF`/`#E4E4E7`/`#09090B`) & Dark (`#09090B`/`#111113`/`#27272A`/`#FAFAFA` + `color-scheme: dark`), tối đa 1 màu nhấn `< 5%`, `tabular-nums` cho mọi số liệu, `@container` trong widget, không gradient/glassmorphism/nested card/emoji UI/`animate-pulse` dots, không transition nhòe khi đổi theme.
  - `npx tsc --noEmit`, `npm run lint`, `npm run build` và `npm test` (Vitest) chạy pass 100% không lỗi.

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
```

### 2.2 Cấu hình 6 Widget (`src/lib/schemas/widgets.ts`)
```ts
import { z } from 'zod';

export const WidgetTypeSchema = z.enum([
  'weather',
  'exam-countdown',
  'petrolimex',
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

export const DashboardDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  updatedAt: z.string(), // ISO-8601
  layouts: ResponsiveLayoutsSchema,
  widgets: z.record(z.string(), WidgetInstanceSchema),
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
    | 'Cpu';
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

## 4. Worktree B Tasks (Nhánh Frontend / UI / Tests)

> **Phạm vi sở hữu file (File Ownership):** Chỉ được tạo/sửa các file được liệt kê dưới đây và thư mục `tests/ui/`. TUYỆT ĐỐI KHÔNG sửa các file của Worktree A, `package.json`, `SPEC.md`, `src/app/layout.tsx`, `src/app/globals.css` (CSS của `react-grid-layout`, `.react-grid-placeholder`, và `.theme-switching` đã được cấu hình sẵn ở bước `0.2`).

- [ ] **Task B1: Theme Hook, Dashboard State Hook & Widget Query Hook**
  - Files: `src/hooks/useTheme.ts`, `src/hooks/useDashboard.ts`, `src/hooks/useWidgetQuery.ts`
  - Yêu cầu:
    - `useTheme`: Đồng bộ Light/Dark/System, gán class `dark` và `document.documentElement.style.colorScheme = 'dark' | 'light'`, tạm thêm class `.theme-switching` (đã có trong `globals.css`) trong `1 frame` khi chuyển theme để tắt toàn bộ CSS transitions tránh nhòe màu.
    - `useDashboard`: Nạp từ `localDashboardRepository`, quản lý add/remove widget, update layout (debounce `250ms` ghi `localStorage`), update config từng widget, apply template, import/export, và Undo/Reset notice.
    - `useWidgetQuery`: Fetch `/api/*` có `AbortController`, giữ lại `data` cũ khi revalidate lỗi để hỗ trợ trạng thái `Error/Stale`, chỉ bật indicator loading sau `200ms` tránh chớp.

- [ ] **Task B2: Widget Error Boundary & Widget Shell + Grid (`react-grid-layout` v2)**
  - Files: `src/components/grid/WidgetErrorBoundary.tsx`, `src/components/grid/WidgetShell.tsx`, `src/components/grid/DashboardGrid.tsx`
  - Yêu cầu:
    - `WidgetErrorBoundary`: Class component cô lập lỗi từng widget, hiển thị thông báo ngắn gọn kèm nút **"Thử lại"** và **"Đặt lại mặc định"**.
    - `WidgetShell`: Tuân thủ `sharp-minimal-ui` (viền `1px` `#E4E4E7` / `#27272A`, `rounded-lg`, `@container` query wrapper, header gọn với vùng `.widget-drag-handle`, nút cài đặt/làm mới/xóa dùng `lucide-react` `strokeWidth={1.5}`, `min-w-0` chống tràn text).
    - `DashboardGrid`: Dùng `useContainerWidth()` + `ResponsiveGridLayout` của `react-grid-layout` v2, render skeleton/placeholder trước khi `mounted === true` để chặn hydration mismatch, đặt `draggableHandle=".widget-drag-handle"` và `draggableCancel="button,input,select,textarea,a,[data-no-drag]"`.

- [ ] **Task B3: TopBar, Template Picker, Add Widget Drawer & Export/Import Modal**
  - Files: `src/components/layout/TopBar.tsx`, `src/components/layout/AddWidgetDrawer.tsx`, `src/components/layout/TemplatePickerModal.tsx`, `src/components/layout/ExportImportModal.tsx`
  - Yêu cầu:
    - Giao diện chế độ Operate sắc nét (Light `#FAFAFA`/`#FFFFFF`, Dark `#09090B`/`#111113`, 1 màu nhấn duy nhất `< 5%`, `overscroll-behavior: contain` trên modal/drawer, animation đóng/mở `< 200ms` dùng `cubic-bezier(0.23, 1, 0.32, 1)`).
    - Cho phép chọn 2 template ("Sinh viên / Học tập", "Dân IT / Đời sống"), thêm bất kỳ widget nào từ `WidgetRegistry`, xuất file JSON và kéo-thả/chọn file hoặc dán JSON để Import kèm hiển thị lỗi chi tiết nếu sai schema.

- [ ] **Task B4: 3 Widget Dữ liệu Ngoài (`weather`, `petrolimex`, `pc-price-tracker`)**
  - Files: `src/widgets/weather/WeatherWidget.tsx`, `src/widgets/petrolimex/PetrolimexWidget.tsx`, `src/widgets/pc-price-tracker/PcPriceTrackerWidget.tsx`
  - Yêu cầu:
    - Đủ 4 trạng thái (`Loading` skeleton, `Empty` có nút hành động, `Error/Stale` giữ dữ liệu cũ + badge + nút thử lại, `Populated`).
    - `WeatherWidget`: Chọn tỉnh/TP VN từ `<select>` (style rõ nền/chữ cho Windows Dark Mode) hoặc đổi `°C/°F` & `3/5` ngày; toàn bộ nhiệt độ dùng `tabular-nums`.
    - `PetrolimexWidget`: Toggle Vùng 1 / Vùng 2, bảng giá 6 mặt hàng căn phải `tabular-nums`, badge rõ khi `stale: true` / `seed-fallback`.
    - `PcPriceTrackerWidget`: Thêm sản phẩm (Tên, URL shop VN, giá mục tiêu), nút làm mới từng item hoặc tất cả, tự động chuyển sang nhập giá thủ công inline khi API báo `BLOCKED_OR_DYNAMIC` (không mất dữ liệu cũ), highlight trạng thái đạt giá mục tiêu.

- [ ] **Task B5: 3 Widget Dữ liệu Nghiệp vụ & Cá nhân (`evn-calculator`, `exam-countdown`, `personal-metrics`)**
  - Files: `src/widgets/evn-calculator/EvnCalculatorWidget.tsx`, `src/widgets/exam-countdown/ExamCountdownWidget.tsx`, `src/widgets/personal-metrics/PersonalMetricsWidget.tsx`
  - Yêu cầu:
    - `EvnCalculatorWidget`: Chọn chế độ Tổng kWh / Công tơ đầu–cuối, toggle VAT 8% / 10%, báo lỗi inline nếu `meterEnd < meterStart`, bảng 5 bậc lũy tiến gọn gàng với `tabular-nums`, nhấn mạnh tổng tiền sau thuế.
    - `ExamCountdownWidget`: Đếm ngược theo giây (`setInterval` 1000ms sạch sẽ có cleanup), hiển thị mốc gần nhất + danh sách mốc kế tiếp, thêm từ preset hoặc nhập mốc mới theo giờ VN (`+07:00`).
    - `PersonalMetricsWidget`: Danh sách metric với nút `-` / `+` tức thì, thanh tiến độ phần trăm, mini SVG sparkline thuần (dùng `polyline` nhẹ, không lib ngoài), form thêm/sửa metric gọn nhẹ.

- [ ] **Task B6: WidgetRegistry & Entry Page (`src/app/page.tsx`)**
  - Files: `src/lib/registry/widget-registry.ts`, `src/app/page.tsx`
  - Yêu cầu:
    - Đăng ký đầy đủ 6 widget vào `WIDGET_REGISTRY` kèm helper `validateWidgetConfig(type, rawConfig)` và `getWidgetDefinition(type)`.
    - `src/app/page.tsx` render shell hoàn chỉnh kết nối `useDashboard`, `TopBar`, `DashboardGrid`, modals/drawers và thông báo trạng thái khôi phục nếu `localStorage` từng bị hỏng.

- [ ] **Task B7: UI & Integration Component Tests**
  - Files: `tests/ui/error-boundary.test.tsx`, `tests/ui/registry.test.ts`, `tests/ui/evn-widget.test.tsx`
  - Yêu cầu:
    - Kiểm thử `WidgetErrorBoundary` cô lập lỗi widget bị crash mà các widget anh em vẫn render bình thường.
    - Kiểm thử toàn bộ 6 widget trong `WIDGET_REGISTRY` đều pass `defaultConfig()` qua `configSchema.safeParse()`.
    - Kiểm thử `EvnCalculatorWidget` đổi input kWh / công tơ và chuyển VAT 8% <-> 10% hiển thị đúng số tiền theo biểu giá 01/11/2026.
