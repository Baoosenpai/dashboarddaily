import { calculateEvn5Tier } from '@/lib/domain/evn';
import { computeExamCountdown, VN_EXAM_PRESETS } from '@/lib/domain/exam';
import type { PetrolimexPayload, WeatherPayload } from '@/lib/schemas/api';
import type { WidgetInstance } from '@/lib/schemas/dashboard';
import {
  EvnCalculatorConfigSchema,
  ExamCountdownConfigSchema,
  PcPriceTrackerConfigSchema,
  PersonalMetricsConfigSchema,
  PetrolimexConfigSchema,
  WeatherConfigSchema,
  type ExamItem,
} from '@/lib/schemas/widgets';

export interface LiveSummaryTelemetry {
  weather: WeatherPayload | null;
  petrolimex: PetrolimexPayload | null;
  nowMs: number;
}

function formatVndCompact(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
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
  nowMs: number,
): string {
  if (exams.length === 0) {
    return 'Chưa có mốc';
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
  if (!payload || payload.items.length === 0) return null;
  const preferred =
    payload.items.find((item) => item.code === 'RON95_V') ??
    payload.items.find((item) => item.code === 'RON95_III') ??
    payload.items.find((item) => item.name.toUpperCase().includes('RON 95')) ??
    payload.items[0];
  if (!preferred) return null;
  return region === 2 ? preferred.zone2Price : preferred.zone1Price;
}

export function getWidgetSummaryText(
  instance: WidgetInstance,
  telemetry: LiveSummaryTelemetry,
): string {
  switch (instance.type) {
    case 'weather': {
      const parsed = WeatherConfigSchema.safeParse(instance.config);
      const unit = parsed.success ? parsed.data.unit : 'celsius';
      if (!telemetry.weather) {
        return unit === 'fahrenheit' ? '--°F' : '--°C';
      }
      return formatTempSummary(telemetry.weather.current.temperature, unit);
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
      return price !== null ? formatVndCompact(price) : '-- đ';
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
      return formatVndCompact(res.totalWithVat);
    }

    case 'personal-metrics': {
      const parsed = PersonalMetricsConfigSchema.safeParse(instance.config);
      const first = parsed.success ? parsed.data.metrics[0] : undefined;
      if (!first) return 'Chưa có chỉ số';
      const unitSuffix = first.unit ? ` ${first.unit}` : '';
      if (first.target !== undefined) {
        return `${first.value} / ${first.target}${unitSuffix}`;
      }
      return `${first.value}${unitSuffix}`;
    }

    case 'pc-price-tracker': {
      const parsed = PcPriceTrackerConfigSchema.safeParse(instance.config);
      const items = parsed.success ? parsed.data.items : [];
      if (items.length === 0) return 'Chưa có linh kiện';
      const priced = items.find(
        (item) => (item.lastKnownPrice ?? item.manualPrice) !== undefined,
      );
      if (priced) {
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
  }
}
