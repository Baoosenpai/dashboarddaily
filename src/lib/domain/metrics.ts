// Pre-worktree bootstrap stub — full implementation in Worktree A (Task A3)
import type { PersonalMetricItem } from '@/lib/schemas/widgets';

export function getTodayVnDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function applyMetricStep(
  item: PersonalMetricItem,
  delta: number,
  now: Date = new Date(),
): PersonalMetricItem {
  const nextValue = Math.round((item.value + delta) * 1000) / 1000;
  const date = getTodayVnDate(now);
  return {
    ...item,
    value: nextValue,
    history: [...item.history.slice(-29), { date, value: nextValue }],
  };
}
