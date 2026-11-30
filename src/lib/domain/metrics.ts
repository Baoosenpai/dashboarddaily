import type {
  MetricHistoryPoint,
  PersonalMetricItem,
} from '@/lib/schemas/widgets';

const MAX_HISTORY_POINTS = 30;
export const DEFAULT_WATER_TARGET_ML = 2000;
export const WATER_CUP_PRESETS_ML = [200, 250, 300, 500] as const;
export const MIN_CUP_VOLUME_ML = 1;
export const MAX_CUP_VOLUME_ML = 5000;

const HOUR_UNITS = new Set(['gio', 'h', 'hr', 'hrs', 'hour', 'hours', 'tieng']);
const MINUTE_UNITS = new Set(['phut', 'p', 'm', 'min', 'mins', 'minute', 'minutes']);

const DEEP_WORK_NAME_KEYWORDS = [
  'deep work',
  'deep-work',
  'deepwork',
  'gio hoc',
  'tu hoc',
  'hoc tap',
  'tap trung',
  'focus',
  'pomodoro',
] as const;

function normalizeMetricText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim()
    .toLowerCase();
}

function getPrimaryUnitToken(unit: string): string {
  return normalizeMetricText(unit).split(/[\s/]+/)[0] ?? '';
}

export function isWaterMetric(
  item: Pick<PersonalMetricItem, 'id' | 'name' | 'unit'>,
): boolean {
  if (item.id === 'water-ml') {
    return true;
  }
  return getPrimaryUnitToken(item.unit) === 'ml';
}

export function computeFocusDeltaForUnit(
  durationMinutes: number,
  unit: string,
): number {
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    return 0;
  }
  const token = getPrimaryUnitToken(unit);
  if (HOUR_UNITS.has(token)) {
    return Number((durationMinutes / 60).toFixed(2));
  }
  if (MINUTE_UNITS.has(token)) {
    return durationMinutes;
  }
  return durationMinutes;
}

export function findDeepWorkMetricIndex(
  metrics: readonly PersonalMetricItem[],
): number {
  const idMatch = metrics.findIndex(
    (item) => item.id === 'deep-work' || item.id === 'study-hours',
  );
  if (idMatch !== -1) {
    return idMatch;
  }

  const nameMatch = metrics.findIndex((item) => {
    if (isWaterMetric(item)) return false;
    const normalizedName = normalizeMetricText(item.name);
    return DEEP_WORK_NAME_KEYWORDS.some((kw) => normalizedName.includes(kw));
  });
  if (nameMatch !== -1) {
    return nameMatch;
  }

  return metrics.findIndex((item) => {
    const token = getPrimaryUnitToken(item.unit);
    return HOUR_UNITS.has(token) || MINUTE_UNITS.has(token);
  });
}

export function formatRemainingGoalText(
  item: Pick<PersonalMetricItem, 'id' | 'name' | 'value' | 'target' | 'unit'>,
): string | null {
  if (item.target === undefined || !Number.isFinite(item.target) || item.target <= 0) {
    return null;
  }
  const remaining = Math.max(0, item.target - item.value);
  if (remaining <= 0) {
    return null;
  }

  if (isWaterMetric(item)) {
    return `Còn thiếu ${Math.max(1, Math.round(remaining))} ml`;
  }

  const token = getPrimaryUnitToken(item.unit);
  if (HOUR_UNITS.has(token)) {
    const minsLeft = Math.max(1, Math.round(remaining * 60));
    return `Còn thiếu ${minsLeft} phút nữa để đủ mục tiêu hôm nay`;
  }
  if (MINUTE_UNITS.has(token)) {
    const minsLeft = Math.max(1, Math.round(remaining));
    return `Còn thiếu ${minsLeft} phút nữa để đủ mục tiêu hôm nay`;
  }

  const formattedRemaining = Number(remaining.toFixed(2));
  const unitPart = item.unit.trim() ? ` ${item.unit.trim()}` : '';
  return `Còn thiếu ${formattedRemaining}${unitPart} nữa để đủ mục tiêu hôm nay`;
}

export function applyPomodoroFocusToMetrics(
  metrics: readonly PersonalMetricItem[],
  durationMinutes: number,
  now: Date = new Date(),
): {
  updated: boolean;
  metrics: PersonalMetricItem[];
  matchedMetric: PersonalMetricItem | null;
  deltaAdded: number;
} {
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    return {
      updated: false,
      metrics: [...metrics],
      matchedMetric: null,
      deltaAdded: 0,
    };
  }

  const targetIndex = findDeepWorkMetricIndex(metrics);
  if (targetIndex === -1) {
    return {
      updated: false,
      metrics: [...metrics],
      matchedMetric: null,
      deltaAdded: 0,
    };
  }

  const targetItem = metrics[targetIndex]!;
  const deltaAdded = computeFocusDeltaForUnit(durationMinutes, targetItem.unit);
  if (deltaAdded <= 0) {
    return {
      updated: false,
      metrics: [...metrics],
      matchedMetric: null,
      deltaAdded: 0,
    };
  }

  const nextItem = applyMetricStep(targetItem, deltaAdded, now);
  const nextMetrics = metrics.map((item, idx) =>
    idx === targetIndex ? nextItem : item,
  );

  return {
    updated: true,
    metrics: nextMetrics,
    matchedMetric: nextItem,
    deltaAdded,
  };
}

export function applyWaterCupVolume(
  item: PersonalMetricItem,
  cupVolumeMl: number,
): PersonalMetricItem {
  const roundedMl = Math.round(cupVolumeMl);
  return {
    ...item,
    cupVolumeMl: roundedMl,
    step: roundedMl,
    ...(item.target === undefined && isWaterMetric(item)
      ? { target: DEFAULT_WATER_TARGET_ML }
      : {}),
  };
}

const vnDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getTodayVnDate(now: Date = new Date()): string {
  const parts = vnDateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (year && month && day) {
    return `${year}-${month}-${day}`;
  }
  return vnDateFormatter.format(now);
}

export function applyMetricStep(
  item: PersonalMetricItem,
  delta: number,
  now: Date = new Date(),
): PersonalMetricItem {
  const safeDelta = Number.isFinite(delta) ? delta : 0;
  const nextValue = Math.round((item.value + safeDelta) * 1000) / 1000;
  const today = getTodayVnDate(now);

  const mergedByDate = new Map<string, MetricHistoryPoint>();
  for (const point of item.history) {
    mergedByDate.set(point.date, { date: point.date, value: point.value });
  }
  mergedByDate.set(today, { date: today, value: nextValue });

  const nextHistory = Array.from(mergedByDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_HISTORY_POINTS);

  return {
    ...item,
    value: nextValue,
    history: nextHistory,
  };
}
