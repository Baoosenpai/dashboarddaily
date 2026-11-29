import type { TemplateMetadata } from '@/lib/domain/contracts';
import { VN_EXAM_PRESETS } from '@/lib/domain/exam';
import { getTodayVnDate } from '@/lib/domain/metrics';
import type {
  DashboardDocument,
  ResponsiveLayouts,
  WidgetInstance,
} from '@/lib/schemas/dashboard';
import type {
  EvnCalculatorConfig,
  ExamCountdownConfig,
  GoldPriceConfig,
  PersonalMetricsConfig,
  PetrolimexConfig,
  StockWatchlistConfig,
  WeatherConfig,
} from '@/lib/schemas/widgets';
import type { TemplateId } from '@/lib/storage/repository';

function createStudentStudyDocument(): DashboardDocument {
  const todayVn = getTodayVnDate();
  const nowIso = new Date().toISOString();

  const weatherConfig: WeatherConfig = {
    cityId: 'hanoi',
    cityName: 'Hà Nội',
    lat: 21.0285,
    lon: 105.8542,
    unit: 'celsius',
    forecastDays: 3,
  };

  const examConfig: ExamCountdownConfig = {
    exams: VN_EXAM_PRESETS.map((item) => ({ ...item })),
  };

  const metricsConfig: PersonalMetricsConfig = {
    metrics: [
      {
        id: 'study-hours',
        name: 'Giờ tự học hôm nay',
        value: 2,
        target: 4,
        unit: 'giờ',
        step: 0.5,
        history: [{ date: todayVn, value: 2 }],
      },
      {
        id: 'vocab-words',
        name: 'Từ vựng tiếng Anh',
        value: 15,
        target: 30,
        unit: 'từ',
        step: 5,
        history: [{ date: todayVn, value: 15 }],
      },
    ],
  };

  const evnConfig: EvnCalculatorConfig = {
    inputMode: 'total',
    kwh: 180,
    meterStart: 1200,
    meterEnd: 1380,
    vatRate: 8,
  };

  const widgets: Record<string, WidgetInstance> = {
    'w-weather-1': {
      instanceId: 'w-weather-1',
      type: 'weather',
      title: 'Thời tiết',
      config: weatherConfig,
    },
    'w-exam-1': {
      instanceId: 'w-exam-1',
      type: 'exam-countdown',
      title: 'Đếm ngược lịch thi',
      config: examConfig,
    },
    'w-metrics-1': {
      instanceId: 'w-metrics-1',
      type: 'personal-metrics',
      title: 'Chỉ số học tập',
      config: metricsConfig,
    },
    'w-evn-1': {
      instanceId: 'w-evn-1',
      type: 'evn-calculator',
      title: 'Tiền điện EVN 5 bậc',
      config: evnConfig,
    },
  };

  const layouts: ResponsiveLayouts = {
    lg: [
      { i: 'w-weather-1', x: 0, y: 0, w: 4, h: 4 },
      { i: 'w-exam-1', x: 4, y: 0, w: 4, h: 4 },
      { i: 'w-metrics-1', x: 8, y: 0, w: 4, h: 4 },
      { i: 'w-evn-1', x: 0, y: 4, w: 6, h: 5 },
    ],
    md: [
      { i: 'w-weather-1', x: 0, y: 0, w: 5, h: 4 },
      { i: 'w-exam-1', x: 5, y: 0, w: 5, h: 4 },
      { i: 'w-metrics-1', x: 0, y: 4, w: 5, h: 4 },
      { i: 'w-evn-1', x: 5, y: 4, w: 5, h: 5 },
    ],
    sm: [
      { i: 'w-weather-1', x: 0, y: 0, w: 3, h: 4 },
      { i: 'w-exam-1', x: 3, y: 0, w: 3, h: 4 },
      { i: 'w-metrics-1', x: 0, y: 4, w: 6, h: 4 },
      { i: 'w-evn-1', x: 0, y: 8, w: 6, h: 5 },
    ],
    xs: [
      { i: 'w-weather-1', x: 0, y: 0, w: 4, h: 4 },
      { i: 'w-exam-1', x: 0, y: 4, w: 4, h: 4 },
      { i: 'w-metrics-1', x: 0, y: 8, w: 4, h: 4 },
      { i: 'w-evn-1', x: 0, y: 12, w: 4, h: 5 },
    ],
    xxs: [
      { i: 'w-weather-1', x: 0, y: 0, w: 2, h: 4 },
      { i: 'w-exam-1', x: 0, y: 4, w: 2, h: 4 },
      { i: 'w-metrics-1', x: 0, y: 8, w: 2, h: 4 },
      { i: 'w-evn-1', x: 0, y: 12, w: 2, h: 5 },
    ],
  };

  return {
    schemaVersion: 1,
    id: 'tpl-student-study',
    name: 'Sinh viên / Học tập',
    updatedAt: nowIso,
    layouts,
    widgets,
  };
}

function createItLifeDocument(): DashboardDocument {
  const todayVn = getTodayVnDate();
  const nowIso = new Date().toISOString();

  const weatherConfig: WeatherConfig = {
    cityId: 'hcm',
    cityName: 'TP. Hồ Chí Minh',
    lat: 10.8231,
    lon: 106.6297,
    unit: 'celsius',
    forecastDays: 5,
  };

  const petrolimexConfig: PetrolimexConfig = {
    region: 1,
    pinnedCodes: ['RON95_V', 'RON95_III', 'E5_RON92'],
  };

  const goldConfig: GoldPriceConfig = {
    selectedBrand: 'all',
  };

  const stocksConfig: StockWatchlistConfig = {
    symbols: ['^VNINDEX', 'FPT', 'VCB'],
  };

  const evnConfig: EvnCalculatorConfig = {
    inputMode: 'total',
    kwh: 320,
    meterStart: 2500,
    meterEnd: 2820,
    vatRate: 8,
  };

  const metricsConfig: PersonalMetricsConfig = {
    metrics: [
      {
        id: 'water-ml',
        name: 'Uống nước',
        value: 1500,
        target: 2000,
        unit: 'ml',
        step: 250,
        history: [{ date: todayVn, value: 1500 }],
      },
      {
        id: 'deep-work',
        name: 'Deep Work',
        value: 3,
        target: 6,
        unit: 'giờ',
        step: 1,
        history: [{ date: todayVn, value: 3 }],
      },
    ],
  };

  const widgets: Record<string, WidgetInstance> = {
    'w-weather-1': {
      instanceId: 'w-weather-1',
      type: 'weather',
      title: 'Thời tiết',
      config: weatherConfig,
    },
    'w-gold-1': {
      instanceId: 'w-gold-1',
      type: 'gold-price',
      title: 'Giá vàng',
      config: goldConfig,
    },
    'w-petrolimex-1': {
      instanceId: 'w-petrolimex-1',
      type: 'petrolimex',
      title: 'Giá xăng dầu Petrolimex',
      config: petrolimexConfig,
    },
    'w-stocks-1': {
      instanceId: 'w-stocks-1',
      type: 'stock-watchlist',
      title: 'Mã chứng khoán',
      config: stocksConfig,
    },
    'w-evn-1': {
      instanceId: 'w-evn-1',
      type: 'evn-calculator',
      title: 'Tiền điện EVN 5 bậc',
      config: evnConfig,
    },
    'w-metrics-1': {
      instanceId: 'w-metrics-1',
      type: 'personal-metrics',
      title: 'Chỉ số cá nhân',
      config: metricsConfig,
    },
  };

  const layouts: ResponsiveLayouts = {
    lg: [
      { i: 'w-weather-1', x: 0, y: 0, w: 4, h: 4 },
      { i: 'w-gold-1', x: 4, y: 0, w: 4, h: 4 },
      { i: 'w-petrolimex-1', x: 8, y: 0, w: 4, h: 4 },
      { i: 'w-stocks-1', x: 0, y: 4, w: 4, h: 4 },
      { i: 'w-evn-1', x: 4, y: 4, w: 4, h: 5 },
      { i: 'w-metrics-1', x: 8, y: 4, w: 4, h: 4 },
    ],
    md: [
      { i: 'w-weather-1', x: 0, y: 0, w: 5, h: 4 },
      { i: 'w-gold-1', x: 5, y: 0, w: 5, h: 4 },
      { i: 'w-petrolimex-1', x: 0, y: 4, w: 5, h: 4 },
      { i: 'w-stocks-1', x: 5, y: 4, w: 5, h: 4 },
      { i: 'w-evn-1', x: 0, y: 8, w: 5, h: 5 },
      { i: 'w-metrics-1', x: 5, y: 8, w: 5, h: 4 },
    ],
    sm: [
      { i: 'w-weather-1', x: 0, y: 0, w: 3, h: 4 },
      { i: 'w-gold-1', x: 3, y: 0, w: 3, h: 4 },
      { i: 'w-petrolimex-1', x: 0, y: 4, w: 3, h: 4 },
      { i: 'w-stocks-1', x: 3, y: 4, w: 3, h: 4 },
      { i: 'w-evn-1', x: 0, y: 8, w: 6, h: 5 },
      { i: 'w-metrics-1', x: 0, y: 13, w: 6, h: 4 },
    ],
    xs: [
      { i: 'w-weather-1', x: 0, y: 0, w: 4, h: 4 },
      { i: 'w-gold-1', x: 0, y: 4, w: 4, h: 4 },
      { i: 'w-petrolimex-1', x: 0, y: 8, w: 4, h: 4 },
      { i: 'w-stocks-1', x: 0, y: 12, w: 4, h: 4 },
      { i: 'w-evn-1', x: 0, y: 16, w: 4, h: 5 },
      { i: 'w-metrics-1', x: 0, y: 21, w: 4, h: 4 },
    ],
    xxs: [
      { i: 'w-weather-1', x: 0, y: 0, w: 2, h: 4 },
      { i: 'w-gold-1', x: 0, y: 4, w: 2, h: 4 },
      { i: 'w-petrolimex-1', x: 0, y: 8, w: 2, h: 4 },
      { i: 'w-stocks-1', x: 0, y: 12, w: 2, h: 4 },
      { i: 'w-evn-1', x: 0, y: 16, w: 2, h: 5 },
      { i: 'w-metrics-1', x: 0, y: 21, w: 2, h: 4 },
    ],
  };

  return {
    schemaVersion: 1,
    id: 'tpl-it-life',
    name: 'Dân IT / Đời sống',
    updatedAt: nowIso,
    layouts,
    widgets,
  };
}

export function createDashboardFromTemplate(
  templateId: TemplateId,
): DashboardDocument {
  if (templateId === 'student-study') {
    return createStudentStudyDocument();
  }
  return createItLifeDocument();
}

export const DASHBOARD_TEMPLATES: TemplateMetadata[] = [
  {
    id: 'student-study',
    name: 'Sinh viên / Học tập',
    description:
      'Thời tiết, Đếm ngược lịch thi, Chỉ số cá nhân và Tiền điện EVN 5 bậc.',
    createDocument: () => createDashboardFromTemplate('student-study'),
  },
  {
    id: 'it-life',
    name: 'Dân IT / Đời sống',
    description:
      'Thời tiết, Giá vàng, Giá xăng Petrolimex, Mã chứng khoán, Tiền điện EVN 5 bậc và Chỉ số cá nhân.',
    createDocument: () => createDashboardFromTemplate('it-life'),
  },
];
