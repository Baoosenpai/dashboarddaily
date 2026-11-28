import type {
  MetricHistoryPoint,
  PersonalMetricItem,
} from '@/lib/schemas/widgets';

const MAX_HISTORY_POINTS = 30;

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
