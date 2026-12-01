import { VN_EXAM_PRESETS } from '@/lib/domain/exam';
import type { WidgetDefinition } from '@/lib/registry/types';
import {
  EvnCalculatorConfigSchema,
  ExamCountdownConfigSchema,
  GoldPriceConfigSchema,
  PcPriceTrackerConfigSchema,
  PersonalMetricsConfigSchema,
  PetrolimexConfigSchema,
  StockWatchlistConfigSchema,
  WeatherConfigSchema,
  YoutubeMusicQueueConfigSchema,
  createDefaultDailyHabits,
  createDefaultLastTimeItems,
  type EvnCalculatorConfig,
  type ExamCountdownConfig,
  type GoldPriceConfig,
  type PcPriceTrackerConfig,
  type PersonalMetricsConfig,
  type PetrolimexConfig,
  type StockWatchlistConfig,
  type WeatherConfig,
  type WidgetType,
  type YoutubeMusicQueueConfig,
} from '@/lib/schemas/widgets';
import { EvnCalculatorWidget } from '@/widgets/evn-calculator/EvnCalculatorWidget';
import { ExamCountdownWidget } from '@/widgets/exam-countdown/ExamCountdownWidget';
import { GoldPriceWidget } from '@/widgets/gold-price/GoldPriceWidget';
import { PcPriceTrackerWidget } from '@/widgets/pc-price-tracker/PcPriceTrackerWidget';
import { PersonalMetricsWidget } from '@/widgets/personal-metrics/PersonalMetricsWidget';
import { PetrolimexWidget } from '@/widgets/petrolimex/PetrolimexWidget';
import { StockWatchlistWidget } from '@/widgets/stock-watchlist/StockWatchlistWidget';
import { WeatherWidget } from '@/widgets/weather/WeatherWidget';
import { YoutubeMusicWidget } from '@/widgets/yt-music-queue/YoutubeMusicWidget';

function defineWidget<TConfig>(
  definition: WidgetDefinition<TConfig>,
): WidgetDefinition<unknown> {
  return definition as unknown as WidgetDefinition<unknown>;
}

export const WIDGET_REGISTRY: Record<WidgetType, WidgetDefinition<unknown>> = {
  weather: defineWidget<WeatherConfig>({
    type: 'weather',
    title: 'Thời tiết Việt Nam',
    description:
      'Nhiệt độ hiện tại, cảm giác như, độ ẩm, gió và dự báo 3–5 ngày theo tỉnh/thành Việt Nam.',
    iconName: 'CloudSun',
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    configSchema: WeatherConfigSchema,
    defaultConfig: () => ({
      cityId: 'hanoi',
      cityName: 'Hà Nội',
      lat: 21.0285,
      lon: 105.8542,
      unit: 'celsius',
      forecastDays: 3,
    }),
    Component: WeatherWidget,
  }),

  'exam-countdown': defineWidget<ExamCountdownConfig>({
    type: 'exam-countdown',
    title: 'Đếm ngược lịch thi',
    description:
      'Theo dõi nhiều mốc thi và deadline quan trọng theo múi giờ Việt Nam (+07:00).',
    iconName: 'CalendarClock',
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    configSchema: ExamCountdownConfigSchema,
    defaultConfig: () => ({
      exams: [...VN_EXAM_PRESETS],
    }),
    Component: ExamCountdownWidget,
  }),

  petrolimex: defineWidget<PetrolimexConfig>({
    type: 'petrolimex',
    title: 'Xăng dầu',
    description:
      'Bảng giá bán lẻ xăng dầu Vùng 1 & Vùng 2 cập nhật từ Petrolimex, có fallback khi nguồn lỗi.',
    iconName: 'Fuel',
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    configSchema: PetrolimexConfigSchema,
    defaultConfig: () => ({
      region: 1,
    }),
    Component: PetrolimexWidget,
  }),

  'evn-calculator': defineWidget<EvnCalculatorConfig>({
    type: 'evn-calculator',
    title: 'Tiền điện EVN',
    description:
      'Tính tiền điện sinh hoạt theo biểu giá 5 bậc (QĐ 2892/QĐ-BCT từ 01/11/2026) với VAT 8% / 10%.',
    iconName: 'Zap',
    defaultSize: { w: 4, h: 5 },
    minSize: { w: 3, h: 4 },
    configSchema: EvnCalculatorConfigSchema,
    defaultConfig: () => ({
      inputMode: 'total',
      kwh: 250,
      meterStart: 0,
      meterEnd: 250,
      vatRate: 8,
    }),
    Component: EvnCalculatorWidget,
  }),

  'personal-metrics': defineWidget<PersonalMetricsConfig>({
    type: 'personal-metrics',
    title: 'Chỉ số cá nhân',
    description:
      'Theo dõi thói quen và mục tiêu hằng ngày với nút +/- tức thì, thanh tiến độ và biểu đồ sparkline.',
    iconName: 'Activity',
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    configSchema: PersonalMetricsConfigSchema,
    defaultConfig: () => ({
      metrics: [],
      dailyHistory: {},
      habits: createDefaultDailyHabits(),
      lastTimeItems: createDefaultLastTimeItems(),
      activeSessionLabel: '',
    }),
    Component: PersonalMetricsWidget,
  }),

  'pc-price-tracker': defineWidget<PcPriceTrackerConfig>({
    type: 'pc-price-tracker',
    title: 'RAM & Linh kiện',
    description:
      'Theo dõi giá RAM, SSD, GPU từ các shop Việt Nam, gợi ý nhanh cấu hình và đặt giá mục tiêu.',
    iconName: 'Cpu',
    defaultSize: { w: 4, h: 5 },
    minSize: { w: 3, h: 3 },
    configSchema: PcPriceTrackerConfigSchema,
    defaultConfig: () => ({
      items: [],
    }),
    Component: PcPriceTrackerWidget,
  }),

  'gold-price': defineWidget<GoldPriceConfig>({
    type: 'gold-price',
    title: 'Giá vàng',
    description:
      'Giá vàng thế giới XAU/USD và bảng giá Bảo Tín Mạnh Hải, Bảo Tín Minh Châu, SJC.',
    iconName: 'Coins',
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    configSchema: GoldPriceConfigSchema,
    defaultConfig: () => ({
      selectedBrand: 'all',
    }),
    Component: GoldPriceWidget,
  }),

  'stock-watchlist': defineWidget<StockWatchlistConfig>({
    type: 'stock-watchlist',
    title: 'Chứng khoán',
    description:
      'Theo dõi tối đa 3 mã chứng khoán Việt Nam (.VN) và quốc tế theo thời gian thực.',
    iconName: 'TrendingUp',
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
    configSchema: StockWatchlistConfigSchema,
    defaultConfig: () => ({
      symbols: ['^VNINDEX', 'FPT', 'VCB'],
    }),
    Component: StockWatchlistWidget,
  }),

  'yt-music-queue': defineWidget<YoutubeMusicQueueConfig>({
    type: 'yt-music-queue',
    title: 'Nhạc YouTube',
    description:
      'Trình phát nhạc YouTube hàng đợi kiểu Bot Discord, đồng bộ liên tục với Focus Mode.',
    iconName: 'Music2',
    defaultSize: { w: 4, h: 5 },
    minSize: { w: 3, h: 4 },
    configSchema: YoutubeMusicQueueConfigSchema,
    defaultConfig: () => ({
      queue: [],
      currentIndex: 0,
      volume: 70,
      loopMode: 'all',
      shuffle: false,
    }),
    Component: YoutubeMusicWidget,
  }),
};

export function getWidgetDefinition(type: WidgetType): WidgetDefinition<unknown> {
  return WIDGET_REGISTRY[type];
}

export function validateWidgetConfig(type: WidgetType, rawConfig: unknown): boolean {
  const def = WIDGET_REGISTRY[type];
  if (!def) return false;
  return def.configSchema.safeParse(rawConfig).success;
}
