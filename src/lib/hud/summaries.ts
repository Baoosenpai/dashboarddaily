import { calculateEvn5Tier } from '@/lib/domain/evn';
import { computeExamCountdown, VN_EXAM_PRESETS } from '@/lib/domain/exam';
import { findDeepWorkMetricIndex } from '@/lib/domain/metrics';
import {
  computeDailyScorePct,
  computeStreakStats,
  extractDailyTargets,
  getLiveTodayDayEntry,
  getLocalDateKey,
  normalizePersonalMetricsConfig,
} from '@/lib/personal/metrics';
import type {
  GoldPayload,
  PetrolimexPayload,
  StocksPayload,
  WeatherPayload,
} from '@/lib/schemas/api';
import type { WidgetInstance } from '@/lib/schemas/dashboard';
import {
  EvnCalculatorConfigSchema,
  ExamCountdownConfigSchema,
  GoldPriceConfigSchema,
  PcPriceTrackerConfigSchema,
  PetrolimexConfigSchema,
  StockWatchlistConfigSchema,
  WeatherConfigSchema,
  YoutubeMusicQueueConfigSchema,
  type ExamItem,
  type GoldPriceConfig,
} from '@/lib/schemas/widgets';

export interface PersonalMetricsHudSummary {
  deepWorkPct: number;
  waterPct: number;
  habitsPct: number;
  dailyScorePct: number;
  streakDays: number;
  summaryText: string;
}

export function getPersonalMetricsHudSummary(
  config: unknown,
  nowDate: Date = new Date(),
  overrideDateKey?: string,
): PersonalMetricsHudSummary {
  const resolved = normalizePersonalMetricsConfig(config);
  const todayKey = overrideDateKey ?? getLocalDateKey(nowDate);
  const targets = extractDailyTargets(resolved.metrics);
  const todayEntry = getLiveTodayDayEntry(resolved, todayKey);

  const deepWorkPct = Math.round(
    Math.max(
      0,
      Math.min(1, todayEntry.deepWorkMinutes / targets.deepWorkTargetMinutes),
    ) * 100,
  );
  const waterPct = Math.round(
    Math.max(0, Math.min(1, todayEntry.waterMl / targets.waterTargetMl)) * 100,
  );
  const habitsPct =
    todayEntry.habitsTotal > 0
      ? Math.round(
          Math.max(0, Math.min(1, todayEntry.habitsDone / todayEntry.habitsTotal)) *
            100,
        )
      : 0;

  const dailyScorePct = computeDailyScorePct(todayEntry, targets);
  const effectiveHistory =
    dailyScorePct > 0 || todayEntry.frozen
      ? {
          ...resolved.dailyHistory,
          [todayKey]: todayEntry,
        }
      : resolved.dailyHistory;

  const streak = computeStreakStats(effectiveHistory, todayKey, targets);
  const summaryText = `${dailyScorePct}% · 🔥 ${streak.currentStreak} ngày`;

  return {
    deepWorkPct,
    waterPct,
    habitsPct,
    dailyScorePct,
    streakDays: streak.currentStreak,
    summaryText,
  };
}

export interface LiveSummaryTelemetry {
  weather: WeatherPayload | null;
  petrolimex: PetrolimexPayload | null;
  gold?: GoldPayload | null;
  stocks?: StocksPayload | null;
  pomodoro?: {
    isRunning: boolean;
    formattedTime?: string;
  };
  nowMs: number | null;
}

function formatVndCompact(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

function formatFuelPerLitre(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ/lít`;
}

function formatTempSummary(
  celsius: number,
  unit: 'celsius' | 'fahrenheit',
): string {
  const val =
    unit === 'fahrenheit' ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
  return `${val}°${unit === 'fahrenheit' ? 'F' : 'C'}`;
}

export function formatExamCountdownShort(
  exams: readonly ExamItem[],
  nowMs: number | null,
): string {
  if (exams.length === 0) {
    return 'Chưa có mốc';
  }
  if (nowMs === null) {
    return '--';
  }
  const snapshots = exams.map((exam) => computeExamCountdown(exam, nowMs));
  const upcoming = snapshots
    .filter((snap) => !snap.isPast)
    .sort((a, b) => a.totalMsRemaining - b.totalMsRemaining);

  const nearest = upcoming[0];
  if (!nearest) {
    return 'Đã qua';
  }
  if (nearest.days > 0) {
    return `Còn ${nearest.days} ngày`;
  }
  if (nearest.hours > 0) {
    return `Còn ${nearest.hours}g ${nearest.minutes}p`;
  }
  return `Còn ${nearest.minutes}p`;
}

export function extractRon95Price(
  payload: PetrolimexPayload | null,
  region: 1 | 2,
): number | null {
  if (!payload || !Array.isArray(payload.items) || payload.items.length === 0) {
    return null;
  }
  const preferred =
    payload.items.find(
      (item) =>
        item.name.toUpperCase().includes('E10') &&
        item.name.toUpperCase().includes('95'),
    ) ??
    payload.items.find((item) => item.code === 'RON95_V') ??
    payload.items.find((item) => item.code === 'RON95_III') ??
    payload.items.find((item) => item.name.toUpperCase().includes('RON 95')) ??
    payload.items[0];
  if (!preferred) return null;
  return region === 2 ? preferred.zone2Price : preferred.zone1Price;
}

export function formatMillionPerChi(amount: number): string {
  const millions = amount / 1_000_000;
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(millions);
}

const GOLD_BRAND_SHORT_LABEL: Record<'btmh' | 'btmc' | 'sjc', string> = {
  btmh: 'BTMH',
  btmc: 'BTMC',
  sjc: 'SJC',
};

export function formatGoldDomesticSummary(
  gold: GoldPayload | null | undefined,
  selectedBrand: GoldPriceConfig['selectedBrand'] = 'all',
): string {
  if (!gold || !Array.isArray(gold.brands) || gold.brands.length === 0) {
    return 'Vàng -- tr/chỉ';
  }

  const preferredOrder =
    selectedBrand === 'all' ? (['sjc', 'btmc', 'btmh'] as const) : [selectedBrand, 'sjc', 'btmc', 'btmh'] as const;

  for (const brandId of preferredOrder) {
    const brand = gold.brands.find((b) => b.brandId === brandId);
    const items = Array.isArray(brand?.items) ? brand.items : [];
    const primaryRow = items.find(
      (item) => (item.sellPrice ?? item.buyPrice) !== null,
    );
    const price = primaryRow?.sellPrice ?? primaryRow?.buyPrice ?? null;
    if (brand && price !== null) {
      return `${GOLD_BRAND_SHORT_LABEL[brand.brandId]} ${formatMillionPerChi(price)} tr/chỉ`;
    }
  }

  return 'Vàng -- tr/chỉ';
}

export function formatGoldWorldSummary(
  gold: GoldPayload | null | undefined,
  compact = false,
): string {
  if (!gold?.world || typeof gold.world.priceUsd !== 'number') return 'XAU --';
  const usd = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(gold.world.priceUsd);

  if (compact || gold.world.changePercent === null) {
    return `XAU $${usd}`;
  }

  const pct = gold.world.changePercent;
  const sign = pct > 0 ? '+' : '';
  return `XAU $${usd} (${sign}${pct.toFixed(1)}%)`;
}

export function formatStockWatchlistSummary(
  stocks: StocksPayload | null | undefined,
  configuredSymbols: readonly string[],
): string {
  const firstSym = configuredSymbols[0] ?? '^VNINDEX';
  if (!stocks || !Array.isArray(stocks.items) || stocks.items.length === 0) {
    return firstSym;
  }
  const matched =
    stocks.items.find((item) => item.symbol === firstSym) ?? stocks.items[0]!;
  const sign = matched.changePercent > 0 ? '+' : '';
  return `${matched.symbol} ${sign}${matched.changePercent.toFixed(2)}%`;
}

export function getWidgetSummaryText(
  instance: WidgetInstance,
  telemetry: LiveSummaryTelemetry,
): string {
  switch (instance.type) {
    case 'weather': {
      const parsed = WeatherConfigSchema.safeParse(instance.config);
      const unit = parsed.success ? parsed.data.unit : 'celsius';
      const temp = telemetry.weather?.current?.temperature;
      if (typeof temp !== 'number' || Number.isNaN(temp)) {
        return unit === 'fahrenheit' ? '--°F' : '--°C';
      }
      return formatTempSummary(temp, unit);
    }

    case 'exam-countdown': {
      const parsed = ExamCountdownConfigSchema.safeParse(instance.config);
      const exams = parsed.success ? parsed.data.exams : VN_EXAM_PRESETS;
      return formatExamCountdownShort(exams, telemetry.nowMs);
    }

    case 'petrolimex': {
      const parsed = PetrolimexConfigSchema.safeParse(instance.config);
      const region = parsed.success ? parsed.data.region : 1;
      const price = extractRon95Price(telemetry.petrolimex, region);
      return price !== null ? `E10 · ${formatFuelPerLitre(price)}` : 'E10 · -- đ/lít';
    }

    case 'gold-price': {
      const parsed = GoldPriceConfigSchema.safeParse(instance.config);
      const selectedBrand = parsed.success ? parsed.data.selectedBrand : 'all';
      return formatGoldDomesticSummary(telemetry.gold, selectedBrand);
    }

    case 'stock-watchlist': {
      const parsed = StockWatchlistConfigSchema.safeParse(instance.config);
      const symbols = parsed.success
        ? parsed.data.symbols
        : ['^VNINDEX', 'FPT', 'VCB'];
      return formatStockWatchlistSummary(telemetry.stocks, symbols);
    }

    case 'evn-calculator': {
      const parsed = EvnCalculatorConfigSchema.safeParse(instance.config);
      if (!parsed.success) return '-- đ';
      const cfg = parsed.data;
      const kwh =
        cfg.inputMode === 'meter'
          ? cfg.meterEnd >= cfg.meterStart
            ? cfg.meterEnd - cfg.meterStart
            : 0
          : cfg.kwh;
      const res = calculateEvn5Tier(kwh, cfg.vatRate);
      return `${formatVndCompact(res.totalWithVat)} · ${new Intl.NumberFormat('vi-VN').format(res.totalKwh)} số`;
    }

    case 'personal-metrics': {
      const resolved = normalizePersonalMetricsConfig(instance.config);

      if (telemetry.pomodoro?.isRunning) {
        const deepIdx = findDeepWorkMetricIndex(resolved.metrics);
        const targetMetric =
          deepIdx !== -1 ? resolved.metrics[deepIdx] : resolved.metrics[0];
        const timePrefix = telemetry.pomodoro.formattedTime
          ? `${telemetry.pomodoro.formattedTime} · `
          : '';
        if (!targetMetric) {
          return telemetry.pomodoro.formattedTime
            ? `Đang học · ${telemetry.pomodoro.formattedTime}`
            : 'Đang học';
        }
        const unitSuffix = targetMetric.unit ? ` ${targetMetric.unit}` : '';
        if (targetMetric.target !== undefined) {
          return `${timePrefix}${targetMetric.value}/${targetMetric.target}${unitSuffix}`;
        }
        return `${timePrefix}${targetMetric.value}${unitSuffix}`;
      }

      const nowDate =
        telemetry.nowMs !== null ? new Date(telemetry.nowMs) : new Date();
      return getPersonalMetricsHudSummary(resolved, nowDate).summaryText;
    }

    case 'pc-price-tracker': {
      const parsed = PcPriceTrackerConfigSchema.safeParse(instance.config);
      const items = parsed.success ? parsed.data.items : [];
      if (items.length === 0) return 'Chưa có linh kiện';
      const priced = items.find(
        (item) =>
          (item.lastKnownPrice ?? item.manualPrice) !== undefined ||
          (item.searchSummary?.minPriceVnd ?? null) !== null,
      );
      if (priced) {
        if (
          priced.lastStatus !== 'manual' &&
          priced.searchSummary?.minPriceVnd &&
          priced.searchSummary.matchedCount > 0
        ) {
          return `Từ ${formatVndCompact(priced.searchSummary.minPriceVnd)} · ${priced.searchSummary.matchedCount} nguồn`;
        }
        const price =
          priced.lastStatus === 'manual'
            ? (priced.manualPrice ?? priced.lastKnownPrice)
            : (priced.lastKnownPrice ?? priced.manualPrice);
        if (price !== undefined) {
          return formatVndCompact(price);
        }
      }
      return `${items.length} linh kiện`;
    }

    case 'yt-music-queue': {
      const parsed = YoutubeMusicQueueConfigSchema.safeParse(instance.config);
      const data = parsed.success
        ? parsed.data
        : { queue: [], currentIndex: 0 };
      if (data.queue.length === 0) return 'Chưa có bài';
      const current = data.queue[data.currentIndex] ?? data.queue[0];
      if (!current) return `${data.queue.length} bài`;
      return `${current.title} · ${data.queue.length} bài`;
    }
  }
}
