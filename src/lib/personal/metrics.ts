import {
  DEFAULT_WATER_TARGET_ML,
  findDeepWorkMetricIndex,
  isWaterMetric,
} from '@/lib/domain/metrics';
import {
  PersonalMetricsConfigSchema,
  createDefaultDailyHabits,
  createDefaultLastTimeItems,
  type DailyFocusSession,
  type DailyHabitItem,
  type DailyMetricsEntry,
  type LastTimeItem,
  type PersonalMetricItem,
  type ResolvedPersonalMetricsConfig,
} from '@/lib/schemas/widgets';

export const MAX_DAILY_HISTORY_DAYS = 30;
export const MAX_FREEZES_PER_MONTH = 2;
export const HEATMAP_DAYS = 28;
export const POMODORO_CYCLE_SIZE = 4;
export const DEFAULT_DEEP_WORK_TARGET_MINUTES = 240;

const MS_PER_DAY = 86_400_000;

const HOUR_UNITS = new Set(['gio', 'h', 'hr', 'hrs', 'hour', 'hours', 'tieng']);
const MINUTE_UNITS = new Set(['phut', 'p', 'm', 'min', 'mins', 'minute', 'minutes']);

function normalizeUnit(unit: string): string {
  return unit
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim()
    .toLowerCase()
    .split(/[\s/]+/)[0] ?? '';
}

export function getLocalDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(
  dateKey: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function dateKeyToUtcDayIndex(dateKey: string): number | null {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return null;
  return Math.floor(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day) / MS_PER_DAY,
  );
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const dayIndex = dateKeyToUtcDayIndex(dateKey);
  if (dayIndex === null) {
    return dateKey;
  }
  const shifted = new Date((dayIndex + deltaDays) * MS_PER_DAY);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffDaysBetweenDateKeys(
  fromDateKey: string,
  toDateKey: string,
): number {
  const fromIdx = dateKeyToUtcDayIndex(fromDateKey);
  const toIdx = dateKeyToUtcDayIndex(toDateKey);
  if (fromIdx === null || toIdx === null) {
    return 0;
  }
  return toIdx - fromIdx;
}

export function formatDateKeyVi(dateKey: string): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return dateKey;
  return `${String(parsed.day).padStart(2, '0')}/${String(parsed.month).padStart(2, '0')}/${parsed.year}`;
}

export function pruneDailyHistory(
  dailyHistory: Record<string, DailyMetricsEntry>,
  maxDays: number = MAX_DAILY_HISTORY_DAYS,
): Record<string, DailyMetricsEntry> {
  const validKeys = Object.keys(dailyHistory)
    .filter((key) => parseDateKey(key) !== null)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, maxDays)
    .sort((a, b) => a.localeCompare(b));

  const next: Record<string, DailyMetricsEntry> = {};
  for (const key of validKeys) {
    const entry = dailyHistory[key];
    if (entry) {
      next[key] = entry;
    }
  }
  return next;
}

export function normalizePersonalMetricsConfig(
  config: unknown,
): ResolvedPersonalMetricsConfig {
  const parsed = PersonalMetricsConfigSchema.safeParse(config);
  if (parsed.success) {
    return {
      ...parsed.data,
      dailyHistory: pruneDailyHistory(parsed.data.dailyHistory),
    };
  }

  return {
    metrics: [],
    dailyHistory: {},
    habits: createDefaultDailyHabits(),
    lastTimeItems: createDefaultLastTimeItems(),
    activeSessionLabel: '',
  };
}

export function metricValueToMinutes(
  value: number,
  unit: string,
): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const token = normalizeUnit(unit);
  if (HOUR_UNITS.has(token)) {
    return Math.round(value * 60);
  }
  if (MINUTE_UNITS.has(token)) {
    return Math.round(value);
  }
  return Math.round(value);
}

export interface DailyScoreTargets {
  deepWorkTargetMinutes?: number;
  waterTargetMl?: number;
}

export function extractDailyTargets(
  metrics: readonly PersonalMetricItem[],
): Required<DailyScoreTargets> {
  const deepIdx = findDeepWorkMetricIndex(metrics);
  const deepItem = deepIdx !== -1 ? metrics[deepIdx] : undefined;
  const waterItem = metrics.find((item) => isWaterMetric(item));

  const deepWorkTargetMinutes =
    deepItem?.target && deepItem.target > 0
      ? Math.max(1, metricValueToMinutes(deepItem.target, deepItem.unit))
      : DEFAULT_DEEP_WORK_TARGET_MINUTES;

  const waterTargetMl =
    waterItem?.target && waterItem.target > 0
      ? waterItem.target
      : DEFAULT_WATER_TARGET_ML;

  return {
    deepWorkTargetMinutes,
    waterTargetMl,
  };
}

export function countHabitsDoneOnDate(
  habits: readonly DailyHabitItem[],
  dateKey: string,
): number {
  let count = 0;
  for (const habit of habits) {
    if (habit.completedDate === dateKey) {
      count += 1;
    }
  }
  return count;
}

export function getLiveTodayDayEntry(
  resolved: ResolvedPersonalMetricsConfig,
  nowDateKey: string,
): DailyMetricsEntry {
  const stored = resolved.dailyHistory[nowDateKey];
  const deepIdx = findDeepWorkMetricIndex(resolved.metrics);
  const deepItem = deepIdx !== -1 ? resolved.metrics[deepIdx] : undefined;
  const waterItem = resolved.metrics.find((item) => isWaterMetric(item));

  const deepWorkMinutes =
    stored?.deepWorkMinutes !== undefined
      ? stored.deepWorkMinutes
      : deepItem
        ? metricValueToMinutes(deepItem.value, deepItem.unit)
        : 0;

  const waterMl =
    waterItem !== undefined
      ? Math.max(0, waterItem.value)
      : (stored?.waterMl ?? 0);

  const habitsTotal = resolved.habits.length;
  const habitsDone =
    habitsTotal > 0
      ? countHabitsDoneOnDate(resolved.habits, nowDateKey)
      : (stored?.habitsDone ?? 0);

  return {
    deepWorkMinutes,
    waterMl,
    habitsDone,
    habitsTotal,
    ...(stored?.frozen ? { frozen: true } : {}),
    ...(stored?.sessions ? { sessions: stored.sessions } : {}),
  };
}

function clampRatio01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(1, value);
}

export function computeDailyScorePct(
  dayEntry:
    | Pick<
        DailyMetricsEntry,
        'deepWorkMinutes' | 'waterMl' | 'habitsDone' | 'habitsTotal'
      >
    | null
    | undefined,
  targets: DailyScoreTargets = {},
): number {
  if (!dayEntry) return 0;

  const deepTarget = targets.deepWorkTargetMinutes ?? DEFAULT_DEEP_WORK_TARGET_MINUTES;
  const waterTarget = targets.waterTargetMl ?? DEFAULT_WATER_TARGET_ML;

  const ratios: number[] = [];

  if (deepTarget > 0) {
    ratios.push(clampRatio01((dayEntry.deepWorkMinutes ?? 0) / deepTarget));
  }
  if (waterTarget > 0) {
    ratios.push(clampRatio01((dayEntry.waterMl ?? 0) / waterTarget));
  }
  if ((dayEntry.habitsTotal ?? 0) > 0) {
    ratios.push(
      clampRatio01((dayEntry.habitsDone ?? 0) / dayEntry.habitsTotal),
    );
  }

  if (ratios.length === 0) return 0;

  const sum = ratios.reduce((acc, ratio) => acc + ratio, 0);
  const pct = Math.round((sum / ratios.length) * 100);
  return Math.max(0, Math.min(100, pct));
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  freezesUsedThisMonth: number;
  remainingFreezesThisMonth: number;
  todayFrozen: boolean;
}

function buildHonoredFreezeSet(
  dailyHistory: Record<string, DailyMetricsEntry>,
): Set<string> {
  const sortedDates = Object.keys(dailyHistory)
    .filter((key) => parseDateKey(key) !== null)
    .sort((a, b) => a.localeCompare(b));

  const monthFreezeCounts = new Map<string, number>();
  const honored = new Set<string>();

  for (const dateKey of sortedDates) {
    if (!dailyHistory[dateKey]?.frozen) continue;
    const monthKey = dateKey.slice(0, 7);
    const used = monthFreezeCounts.get(monthKey) ?? 0;
    if (used < MAX_FREEZES_PER_MONTH) {
      monthFreezeCounts.set(monthKey, used + 1);
      honored.add(dateKey);
    }
  }

  return honored;
}

export function computeStreakStats(
  dailyHistory: Record<string, DailyMetricsEntry>,
  todayKey: string,
  targets: DailyScoreTargets = {},
): StreakStats {
  const honoredFreezes = buildHonoredFreezeSet(dailyHistory);
  const currentMonthPrefix = todayKey.slice(0, 7);

  let rawMonthFreezes = 0;
  for (const [dateKey, entry] of Object.entries(dailyHistory)) {
    if (
      parseDateKey(dateKey) !== null &&
      dateKey.startsWith(currentMonthPrefix) &&
      entry.frozen
    ) {
      rawMonthFreezes += 1;
    }
  }

  const freezesUsedThisMonth = Math.min(MAX_FREEZES_PER_MONTH, rawMonthFreezes);
  const remainingFreezesThisMonth = Math.max(
    0,
    MAX_FREEZES_PER_MONTH - freezesUsedThisMonth,
  );
  const todayFrozen = Boolean(dailyHistory[todayKey]?.frozen);

  const validDateKeys = Object.keys(dailyHistory)
    .filter((key) => parseDateKey(key) !== null)
    .sort((a, b) => a.localeCompare(b));

  const isEarned = (dateKey: string): boolean => {
    const entry = dailyHistory[dateKey];
    if (!entry) return false;
    return computeDailyScorePct(entry, targets) > 0;
  };

  // Current streak: start from today if earned or frozen; otherwise keep streak alive from yesterday.
  let currentStreak = 0;
  if (validDateKeys.length > 0) {
    const earliestKey = validDateKeys[0]!;
    const todayEarned = isEarned(todayKey);
    const todayHonoredFreeze = honoredFreezes.has(todayKey);

    let cursorKey =
      todayEarned || todayHonoredFreeze
        ? todayKey
        : shiftDateKey(todayKey, -1);

    while (diffDaysBetweenDateKeys(earliestKey, cursorKey) >= 0) {
      if (isEarned(cursorKey)) {
        currentStreak += 1;
        cursorKey = shiftDateKey(cursorKey, -1);
      } else if (honoredFreezes.has(cursorKey)) {
        cursorKey = shiftDateKey(cursorKey, -1);
      } else {
        break;
      }
    }
  }

  // Longest streak across all contiguous date ranges bridged only by honored freezes.
  let longestStreak = currentStreak;
  if (validDateKeys.length > 0) {
    const earliestKey = validDateKeys[0]!;
    const latestKey =
      validDateKeys[validDateKeys.length - 1]!.localeCompare(todayKey) >= 0
        ? validDateKeys[validDateKeys.length - 1]!
        : todayKey;

    const totalSpanDays = Math.min(
      3660,
      Math.max(0, diffDaysBetweenDateKeys(earliestKey, latestKey)),
    );
    let running = 0;
    for (let offset = 0; offset <= totalSpanDays; offset += 1) {
      const dateKey = shiftDateKey(earliestKey, offset);
      if (isEarned(dateKey)) {
        running += 1;
        if (running > longestStreak) {
          longestStreak = running;
        }
      } else if (!honoredFreezes.has(dateKey)) {
        running = 0;
      }
    }
  }

  return {
    currentStreak,
    longestStreak,
    freezesUsedThisMonth,
    remainingFreezesThisMonth,
    todayFrozen,
  };
}

export type HeatmapLevel = 0 | 1 | 2 | 3;

export interface HeatmapDayCell {
  dateKey: string;
  scorePct: number;
  level: HeatmapLevel;
  frozen: boolean;
  deepWorkMinutes: number;
  waterMl: number;
  habitsDone: number;
  habitsTotal: number;
  sessions: DailyFocusSession[];
}

export function classifyHeatmapLevel(scorePct: number): HeatmapLevel {
  if (scorePct <= 0) return 0;
  if (scorePct < 50) return 1;
  if (scorePct < 90) return 2;
  return 3;
}

export function build28DayHeatmap(
  dailyHistory: Record<string, DailyMetricsEntry>,
  todayKey: string,
  targets: DailyScoreTargets = {},
): HeatmapDayCell[] {
  const cells: HeatmapDayCell[] = [];
  for (let offset = HEATMAP_DAYS - 1; offset >= 0; offset -= 1) {
    const dateKey = shiftDateKey(todayKey, -offset);
    const entry = dailyHistory[dateKey];
    const scorePct = computeDailyScorePct(entry, targets);
    cells.push({
      dateKey,
      scorePct,
      level: classifyHeatmapLevel(scorePct),
      frozen: Boolean(entry?.frozen),
      deepWorkMinutes: entry?.deepWorkMinutes ?? 0,
      waterMl: entry?.waterMl ?? 0,
      habitsDone: entry?.habitsDone ?? 0,
      habitsTotal: entry?.habitsTotal ?? 0,
      sessions: entry?.sessions ? [...entry.sessions] : [],
    });
  }
  return cells;
}

export interface LastTimeStatus {
  daysAgo: number | null;
  overdue: boolean;
}

export function computeLastTimeStatus(
  item: Pick<LastTimeItem, 'intervalDays' | 'lastDoneAt'>,
  nowMs: number,
): LastTimeStatus {
  if (!item.lastDoneAt) {
    return { daysAgo: null, overdue: false };
  }

  if (parseDateKey(item.lastDoneAt) !== null) {
    const todayKey = getLocalDateKey(new Date(nowMs));
    const daysAgo = Math.max(0, diffDaysBetweenDateKeys(item.lastDoneAt, todayKey));
    return {
      daysAgo,
      overdue: daysAgo >= item.intervalDays,
    };
  }

  const doneMs = Date.parse(item.lastDoneAt);
  if (!Number.isFinite(doneMs)) {
    return { daysAgo: null, overdue: false };
  }

  const daysAgo = Math.max(0, Math.floor((nowMs - doneMs) / MS_PER_DAY));
  return {
    daysAgo,
    overdue: daysAgo >= item.intervalDays,
  };
}

export function syncConfigTodayHistory(
  config: ResolvedPersonalMetricsConfig,
  nowDateKey: string,
  options?: {
    metrics?: PersonalMetricItem[];
    habits?: DailyHabitItem[];
    deepWorkMinutesOverride?: number;
  },
): ResolvedPersonalMetricsConfig {
  const nextMetrics = options?.metrics ?? config.metrics;
  const nextHabits = options?.habits ?? config.habits;
  const existingToday = config.dailyHistory[nowDateKey];

  const deepIdx = findDeepWorkMetricIndex(nextMetrics);
  const deepItem = deepIdx !== -1 ? nextMetrics[deepIdx] : undefined;
  const waterItem = nextMetrics.find((item) => isWaterMetric(item));

  const deepWorkMinutes =
    options?.deepWorkMinutesOverride !== undefined
      ? Math.max(0, Math.min(1440, options.deepWorkMinutesOverride))
      : deepItem
        ? Math.max(0, Math.min(1440, metricValueToMinutes(deepItem.value, deepItem.unit)))
        : (existingToday?.deepWorkMinutes ?? 0);

  const waterMl = waterItem
    ? Math.max(0, Math.min(50_000, waterItem.value))
    : (existingToday?.waterMl ?? 0);

  const habitsTotal = nextHabits.length;
  const habitsDone = countHabitsDoneOnDate(nextHabits, nowDateKey);

  const nextEntry: DailyMetricsEntry = {
    deepWorkMinutes,
    waterMl,
    habitsDone,
    habitsTotal,
    ...(existingToday?.frozen ? { frozen: true } : {}),
    ...(existingToday?.sessions ? { sessions: existingToday.sessions } : {}),
  };

  const nextHistory = pruneDailyHistory({
    ...config.dailyHistory,
    [nowDateKey]: nextEntry,
  });

  return {
    ...config,
    metrics: nextMetrics,
    habits: nextHabits,
    dailyHistory: nextHistory,
  };
}

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sess-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function recordCompletedFocusSessionInHistory(
  config: ResolvedPersonalMetricsConfig,
  params: {
    durationMinutes: number;
    completedAt: Date;
    metricsAfter?: PersonalMetricItem[];
    metricsBefore?: PersonalMetricItem[];
  },
): ResolvedPersonalMetricsConfig {
  const dateKey = getLocalDateKey(params.completedAt);
  const existingToday = config.dailyHistory[dateKey];

  const beforeSource = params.metricsBefore ?? config.metrics;
  const beforeDeepIdx = findDeepWorkMetricIndex(beforeSource);
  const beforeDeepItem =
    beforeDeepIdx !== -1 ? beforeSource[beforeDeepIdx] : undefined;

  const baseDeepMinutes =
    existingToday?.deepWorkMinutes !== undefined
      ? existingToday.deepWorkMinutes
      : beforeDeepItem
        ? metricValueToMinutes(beforeDeepItem.value, beforeDeepItem.unit)
        : 0;

  const nextDeepMinutes = Math.max(
    0,
    Math.min(1440, baseDeepMinutes + Math.round(params.durationMinutes)),
  );

  const session: DailyFocusSession = {
    id: createSessionId(),
    label: config.activeSessionLabel.trim() || 'Phiên tập trung',
    minutes: Math.round(params.durationMinutes),
    completedAt: params.completedAt.toISOString(),
  };

  const prevSessions = existingToday?.sessions ?? [];
  const nextSessions = [...prevSessions, session].slice(-40);

  const synced = syncConfigTodayHistory(config, dateKey, {
    metrics: params.metricsAfter ?? config.metrics,
    deepWorkMinutesOverride: nextDeepMinutes,
  });

  const currentToday = synced.dailyHistory[dateKey];
  const nextHistory = pruneDailyHistory({
    ...synced.dailyHistory,
    [dateKey]: {
      deepWorkMinutes: currentToday?.deepWorkMinutes ?? nextDeepMinutes,
      waterMl: currentToday?.waterMl ?? 0,
      habitsDone: currentToday?.habitsDone ?? 0,
      habitsTotal: currentToday?.habitsTotal ?? synced.habits.length,
      ...(currentToday?.frozen ? { frozen: true } : {}),
      sessions: nextSessions,
    },
  });

  return {
    ...synced,
    dailyHistory: nextHistory,
  };
}

export function freezeTodayInConfig(
  config: ResolvedPersonalMetricsConfig,
  nowDateKey: string,
): {
  updated: boolean;
  reason?: 'already-frozen' | 'limit-reached';
  config: ResolvedPersonalMetricsConfig;
} {
  const targets = extractDailyTargets(config.metrics);
  const stats = computeStreakStats(config.dailyHistory, nowDateKey, targets);

  if (stats.todayFrozen) {
    return { updated: false, reason: 'already-frozen', config };
  }
  if (stats.remainingFreezesThisMonth <= 0) {
    return { updated: false, reason: 'limit-reached', config };
  }

  const todayEntry = getLiveTodayDayEntry(config, nowDateKey);
  const nextHistory = pruneDailyHistory({
    ...config.dailyHistory,
    [nowDateKey]: {
      ...todayEntry,
      frozen: true,
    },
  });

  return {
    updated: true,
    config: {
      ...config,
      dailyHistory: nextHistory,
    },
  };
}
