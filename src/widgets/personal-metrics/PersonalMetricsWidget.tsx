'use client';

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  Activity,
  ChevronDown,
  Droplets,
  Minus,
  Pencil,
  Plus,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useOptionalPomodoroTick } from '@/components/hud/PomodoroProvider';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import {
  DEFAULT_WATER_TARGET_ML,
  MAX_CUP_VOLUME_ML,
  MIN_CUP_VOLUME_ML,
  WATER_CUP_PRESETS_ML,
  applyMetricStep,
  applyWaterCupVolume,
  findDeepWorkMetricIndex,
  formatRemainingGoalText,
  isWaterMetric,
} from '@/lib/domain/metrics';
import type { PersonalMetricsHudSummary } from '@/lib/hud/summaries';
import {
  build28DayHeatmap,
  computeDailyScorePct,
  computeLastTimeStatus,
  computeStreakStats,
  countHabitsDoneOnDate,
  extractDailyTargets,
  formatDateKeyVi,
  freezeTodayInConfig,
  getLiveTodayDayEntry,
  getLocalDateKey,
  normalizePersonalMetricsConfig,
  parseDateKey,
  syncConfigTodayHistory,
} from '@/lib/personal/metrics';
import type { WidgetComponentProps } from '@/lib/registry/types';
import {
  PersonalMetricItemSchema,
  type DailyHabitItem,
  type LastTimeItem,
  type MetricHistoryPoint,
  type PersonalMetricItem,
  type PersonalMetricsConfig,
  type ResolvedPersonalMetricsConfig,
} from '@/lib/schemas/widgets';

const INLINE_UNDO_DURATION_MS = 4500;
const HUD_RING_RADIUS = 6.5;
const HUD_RING_CIRCUMFERENCE = 2 * Math.PI * HUD_RING_RADIUS;
const HEATMAP_WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const WEEKDAY_LONG_NAMES = [
  'Chủ nhật',
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
] as const;

function getDateKeyWeekdayInfo(dateKey: string): {
  mondayIndex: number;
  label: string;
} {
  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    return { mondayIndex: 0, label: '' };
  }
  const utcDay = new Date(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day),
  ).getUTCDay();
  return {
    mondayIndex: (utcDay + 6) % 7,
    label: WEEKDAY_LONG_NAMES[utcDay] ?? '',
  };
}

const RING_ITEMS = [
  { key: 'deepWorkPct', label: 'Deep Work', color: '#F5C24E', testId: 'hud-ring-deep-work' },
  { key: 'waterPct', label: 'Nước uống', color: '#38BDF8', testId: 'hud-ring-water' },
  { key: 'habitsPct', label: 'Thói quen', color: '#4ADE80', testId: 'hud-ring-habits' },
] as const;

export const PersonalMetricsRingsSummary = memo(
  function PersonalMetricsRingsSummary({
    summary,
  }: {
    summary: PersonalMetricsHudSummary;
  }) {
    return (
      <span
        data-testid="hud-metrics-rings"
        aria-label={`Deep Work ${summary.deepWorkPct}%, Nước uống ${summary.waterPct}%, Thói quen ${summary.habitsPct}%`}
        className="inline-flex shrink-0 items-center gap-1"
      >
        {RING_ITEMS.map((item) => {
          const pct = Math.max(0, Math.min(100, summary[item.key]));
          const dashOffset =
            HUD_RING_CIRCUMFERENCE * (1 - pct / 100);
          return (
            <svg
              key={item.key}
              data-testid={item.testId}
              data-pct={pct}
              width="17"
              height="17"
              viewBox="0 0 18 18"
              aria-hidden="true"
              className="shrink-0"
            >
              <title>
                {item.label}: {pct}%
              </title>
              <circle
                cx="9"
                cy="9"
                r={HUD_RING_RADIUS}
                fill="none"
                stroke="rgba(255, 255, 255, 0.18)"
                strokeWidth="2.4"
              />
              <circle
                cx="9"
                cy="9"
                r={HUD_RING_RADIUS}
                fill="none"
                stroke={item.color}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeDasharray={HUD_RING_CIRCUMFERENCE.toFixed(2)}
                strokeDashoffset={dashOffset.toFixed(2)}
                transform="rotate(-90 9 9)"
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
          );
        })}
      </span>
    );
  },
);

function buildSparklinePoints(
  history: readonly MetricHistoryPoint[],
  fallbackValue: number,
): string {
  const values =
    history.length > 0 ? history.map((point) => point.value) : [fallbackValue];

  if (values.length === 1) {
    return '2,12 78,12';
  }

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal;

  return values
    .map((val, idx) => {
      const x = 2 + (idx / (values.length - 1)) * 76;
      const y = span === 0 ? 12 : 20 - ((val - minVal) / span) * 16;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function FocusRunningBadge({
  metricId,
  fallbackTime,
}: {
  metricId: string;
  fallbackTime?: string;
}) {
  const tick = useOptionalPomodoroTick();
  const displayTime = fallbackTime ?? tick?.formattedTime ?? '';

  return (
    <span
      data-testid={`focus-running-badge-${metricId}`}
      className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-white"
    >
      <span
        aria-hidden="true"
        className="hud-focus-dot h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
      />
      Đang học · {displayTime}
    </span>
  );
}

interface InlineUndoState {
  message: string;
  prevConfig: ResolvedPersonalMetricsConfig;
}

export const PersonalMetricsWidget = memo(function PersonalMetricsWidget({
  instanceId,
  config,
  onConfigChange,
  focusSync,
  onNotify,
}: WidgetComponentProps<PersonalMetricsConfig>) {
  const shell = useWidgetShell();
  const settingsOpen = shell?.settingsOpen ?? false;

  const resolved = useMemo(
    () => normalizePersonalMetricsConfig(config),
    [config],
  );

  const [clockMs, setClockMs] = useState<number>(() => Date.now());
  const todayKey = useMemo(() => getLocalDateKey(new Date(clockMs)), [clockMs]);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [valueInput, setValueInput] = useState('0');
  const [targetInput, setTargetInput] = useState('');
  const [unitInput, setUnitInput] = useState('');
  const [stepInput, setStepInput] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);
  const [activeCupPromptId, setActiveCupPromptId] = useState<string | null>(null);
  const [cupCustomInput, setCupCustomInput] = useState('250');
  const [cupPromptError, setCupPromptError] = useState<string | null>(null);

  const [habitInput, setHabitInput] = useState('');
  const [selectedHeatmapDate, setSelectedHeatmapDate] = useState<string | null>(null);
  const [lastTimeOpen, setLastTimeOpen] = useState(false);
  const [newLastTitle, setNewLastTitle] = useState('');
  const [newLastInterval, setNewLastInterval] = useState('14');
  const [undoBanner, setUndoBanner] = useState<InlineUndoState | null>(null);

  const nameRef = useRef<HTMLInputElement | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFormOpen = showForm || settingsOpen || editingId !== null;

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const clearUndo = () => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoBanner(null);
  };

  const triggerUndoBanner = (
    message: string,
    prevConfig: ResolvedPersonalMetricsConfig,
  ) => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
    }
    setUndoBanner({ message, prevConfig });
    undoTimerRef.current = setTimeout(() => {
      undoTimerRef.current = null;
      setUndoBanner(null);
    }, INLINE_UNDO_DURATION_MS);
  };

  const handleUndoInline = () => {
    if (!undoBanner) return;
    const prev = undoBanner.prevConfig;
    clearUndo();
    onConfigChange(prev);
  };

  const commitConfigWithSync = (
    nextPartial: ResolvedPersonalMetricsConfig,
    options?: {
      metrics?: PersonalMetricItem[];
      habits?: DailyHabitItem[];
      deepWorkMinutesOverride?: number;
    },
  ) => {
    const now = new Date();
    setClockMs(now.getTime());
    const dateKey = getLocalDateKey(now);
    const synced = syncConfigTodayHistory(nextPartial, dateKey, options);
    onConfigChange(synced);
    return synced;
  };

  const targets = useMemo(
    () => extractDailyTargets(resolved.metrics),
    [resolved.metrics],
  );
  const liveTodayEntry = useMemo(
    () => getLiveTodayDayEntry(resolved, todayKey),
    [resolved, todayKey],
  );
  const todayScorePct = useMemo(
    () => computeDailyScorePct(liveTodayEntry, targets),
    [liveTodayEntry, targets],
  );
  const effectiveHistory = useMemo(
    () =>
      todayScorePct > 0 || liveTodayEntry.frozen
        ? { ...resolved.dailyHistory, [todayKey]: liveTodayEntry }
        : resolved.dailyHistory,
    [resolved.dailyHistory, todayKey, liveTodayEntry, todayScorePct],
  );
  const streakStats = useMemo(
    () => computeStreakStats(effectiveHistory, todayKey, targets),
    [effectiveHistory, todayKey, targets],
  );
  const heatmapCells = useMemo(
    () => build28DayHeatmap(effectiveHistory, todayKey, targets),
    [effectiveHistory, todayKey, targets],
  );
  const leadingHeatmapSpacers = useMemo(
    () =>
      heatmapCells.length > 0
        ? getDateKeyWeekdayInfo(heatmapCells[0]!.dateKey).mondayIndex
        : 0,
    [heatmapCells],
  );
  const selectedHeatmapCell = useMemo(
    () =>
      selectedHeatmapDate
        ? (heatmapCells.find((cell) => cell.dateKey === selectedHeatmapDate) ??
          null)
        : null,
    [heatmapCells, selectedHeatmapDate],
  );

  const sessionsCompletedToday =
    focusSync?.sessionsCompletedToday ?? liveTodayEntry.sessions?.length ?? 0;
  const cycleFilledDots =
    sessionsCompletedToday === 0
      ? 0
      : sessionsCompletedToday % 4 === 0
        ? 4
        : sessionsCompletedToday % 4;

  const habitsDoneCount = useMemo(
    () => countHabitsDoneOnDate(resolved.habits, todayKey),
    [resolved.habits, todayKey],
  );

  const lastTimeStatuses = useMemo(
    () =>
      resolved.lastTimeItems.map((item) => ({
        item,
        status: computeLastTimeStatus(item, clockMs),
      })),
    [resolved.lastTimeItems, clockMs],
  );
  const overdueCount = useMemo(
    () => lastTimeStatuses.filter((entry) => entry.status.overdue).length,
    [lastTimeStatuses],
  );

  const openCupPrompt = (item: PersonalMetricItem) => {
    setActiveCupPromptId((prev) => (prev === item.id ? null : item.id));
    setCupCustomInput(String(item.cupVolumeMl ?? (item.step > 0 ? item.step : 250)));
    setCupPromptError(null);
  };

  const handleSaveCupVolume = (itemId: string, rawMl: number) => {
    if (
      !Number.isFinite(rawMl) ||
      rawMl < MIN_CUP_VOLUME_ML ||
      rawMl > MAX_CUP_VOLUME_ML
    ) {
      setCupPromptError(
        `Dung tích cốc phải từ ${MIN_CUP_VOLUME_ML} đến ${MAX_CUP_VOLUME_ML} ml.`,
      );
      return;
    }

    const nextMetrics = resolved.metrics.map((item) => {
      if (item.id !== itemId) return item;
      const updated = applyWaterCupVolume(item, rawMl);
      const parsed = PersonalMetricItemSchema.safeParse(updated);
      return parsed.success ? parsed.data : item;
    });

    commitConfigWithSync(resolved, { metrics: nextMetrics });
    setActiveCupPromptId(null);
    setCupPromptError(null);
  };

  const handleCustomCupSubmit = (event: FormEvent, itemId: string) => {
    event.preventDefault();
    const parsedMl = Number(cupCustomInput.trim());
    handleSaveCupVolume(itemId, parsedMl);
  };

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    shell?.setSettingsOpen(false);
    setNameInput('');
    setValueInput('0');
    setTargetInput('');
    setUnitInput('');
    setStepInput('1');
    setFormError(null);
  };

  const startEdit = (item: PersonalMetricItem) => {
    setEditingId(item.id);
    setShowForm(true);
    setNameInput(item.name);
    setValueInput(String(item.value));
    setTargetInput(item.target !== undefined ? String(item.target) : '');
    setUnitInput(item.unit);
    setStepInput(String(item.step));
    setFormError(null);
  };

  const maybeCelebrateGoal = (
    prevItem: PersonalMetricItem | undefined,
    nextItem: PersonalMetricItem,
  ) => {
    if (
      nextItem.target !== undefined &&
      nextItem.target > 0 &&
      nextItem.value >= nextItem.target &&
      (!prevItem || prevItem.value < nextItem.target)
    ) {
      onNotify?.(
        `Chúc mừng! Bạn đã đạt 100% mục tiêu "${nextItem.name}" hôm nay 🎉`,
      );
    }
  };

  const handleStep = (itemId: string, delta: number) => {
    const prevSnapshot = resolved;
    const prevItem = resolved.metrics.find((item) => item.id === itemId);
    let updatedItem: PersonalMetricItem | undefined;
    const now = new Date();
    const nextMetrics = resolved.metrics.map((item) => {
      if (item.id !== itemId) return item;
      const stepped = applyMetricStep(item, delta, now);
      updatedItem = stepped;
      return stepped;
    });
    commitConfigWithSync(resolved, { metrics: nextMetrics });
    if (updatedItem) {
      const signPrefix = delta >= 0 ? '+' : '';
      const unitPart = updatedItem.unit ? ` ${updatedItem.unit}` : '';
      triggerUndoBanner(
        `${updatedItem.name}: ${signPrefix}${delta}${unitPart}`,
        prevSnapshot,
      );
      maybeCelebrateGoal(prevItem, updatedItem);
    }
  };

  const handleDeleteMetric = (itemId: string) => {
    commitConfigWithSync(resolved, {
      metrics: resolved.metrics.filter((item) => item.id !== itemId),
    });
    if (editingId === itemId) {
      resetForm();
    }
  };

  const handleSubmitMetric = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!editingId && resolved.metrics.length >= 8) {
      setFormError('Tối đa 8 chỉ số cá nhân trong một widget.');
      return;
    }

    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setFormError('Vui lòng nhập tên chỉ số.');
      nameRef.current?.focus();
      return;
    }

    const trimmedUnit = unitInput.trim();
    const parsedValue = Number(valueInput);
    const parsedStep = Number(stepInput);
    const rawTarget = targetInput.trim();
    const parsedTarget = rawTarget
      ? Number(rawTarget)
      : !editingId && trimmedUnit.toLowerCase() === 'ml'
        ? DEFAULT_WATER_TARGET_ML
        : undefined;

    if (!Number.isFinite(parsedValue)) {
      setFormError('Giá trị hiện tại không hợp lệ.');
      return;
    }
    if (!Number.isFinite(parsedStep) || parsedStep <= 0) {
      setFormError('Bước nhảy phải lớn hơn 0.');
      return;
    }
    if (
      parsedTarget !== undefined &&
      (!Number.isFinite(parsedTarget) || parsedTarget <= 0)
    ) {
      setFormError('Mục tiêu phải lớn hơn 0.');
      return;
    }

    const existing = editingId
      ? resolved.metrics.find((m) => m.id === editingId)
      : undefined;

    const existingIsWater =
      existing &&
      isWaterMetric({
        id: existing.id,
        name: trimmedName,
        unit: trimmedUnit,
      });

    const preservedCupVolume =
      existingIsWater && existing.cupVolumeMl !== undefined
        ? parsedStep !== existing.step &&
          parsedStep >= MIN_CUP_VOLUME_ML &&
          parsedStep <= MAX_CUP_VOLUME_ML
          ? Math.round(parsedStep)
          : existing.cupVolumeMl
        : undefined;

    const candidate: PersonalMetricItem = {
      id: editingId ?? createId('metric'),
      name: trimmedName,
      value: parsedValue,
      unit: trimmedUnit,
      step: parsedStep,
      history: existing?.history ?? [],
      ...(preservedCupVolume !== undefined
        ? { cupVolumeMl: preservedCupVolume }
        : {}),
      ...(parsedTarget !== undefined ? { target: parsedTarget } : {}),
    };

    const validated = PersonalMetricItemSchema.safeParse(candidate);
    if (!validated.success) {
      setFormError('Dữ liệu chỉ số chưa hợp lệ, vui lòng kiểm tra lại.');
      return;
    }

    const nextMetrics = editingId
      ? resolved.metrics.map((m) => (m.id === editingId ? validated.data : m))
      : [...resolved.metrics, validated.data];

    commitConfigWithSync(resolved, { metrics: nextMetrics });
    maybeCelebrateGoal(existing, validated.data);
    resetForm();
  };

  const handleToggleHabit = (habitId: string) => {
    const prevSnapshot = resolved;
    const now = new Date();
    const dateKey = getLocalDateKey(now);
    const targetHabit = resolved.habits.find((h) => h.id === habitId);
    if (!targetHabit) return;

    const willCheck = targetHabit.completedDate !== dateKey;
    const nextHabits = resolved.habits.map((habit) =>
      habit.id === habitId
        ? { ...habit, completedDate: willCheck ? dateKey : null }
        : habit,
    );

    commitConfigWithSync(resolved, { habits: nextHabits });
    triggerUndoBanner(
      willCheck
        ? `Đã hoàn thành: ${targetHabit.title}`
        : `Đã bỏ chọn: ${targetHabit.title}`,
      prevSnapshot,
    );
  };

  const handleAddHabit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = habitInput.trim();
    if (!trimmed || resolved.habits.length >= 6) return;
    const nextHabit: DailyHabitItem = {
      id: createId('habit'),
      title: trimmed.slice(0, 80),
      completedDate: null,
    };
    commitConfigWithSync(resolved, { habits: [...resolved.habits, nextHabit] });
    setHabitInput('');
  };

  const handleDeleteHabit = (habitId: string) => {
    commitConfigWithSync(resolved, {
      habits: resolved.habits.filter((h) => h.id !== habitId),
    });
  };

  const handleFreezeToday = () => {
    const now = new Date();
    setClockMs(now.getTime());
    const dateKey = getLocalDateKey(now);
    const synced = syncConfigTodayHistory(resolved, dateKey);
    const res = freezeTodayInConfig(synced, dateKey);
    if (res.updated) {
      onConfigChange(res.config);
      onNotify?.('Đã đóng băng chuỗi streak hôm nay ❄️');
    }
  };

  const handleMarkLastTimeDone = (itemId: string) => {
    const prevSnapshot = resolved;
    const now = new Date();
    setClockMs(now.getTime());
    const nowIso = now.toISOString();
    const target = resolved.lastTimeItems.find((item) => item.id === itemId);
    if (!target) return;

    const nextItems = resolved.lastTimeItems.map((item) =>
      item.id === itemId ? { ...item, lastDoneAt: nowIso } : item,
    );
    onConfigChange({
      ...resolved,
      lastTimeItems: nextItems,
    });
    triggerUndoBanner(`Vừa làm: ${target.title}`, prevSnapshot);
  };

  const handleAddLastTimeItem = (event: FormEvent) => {
    event.preventDefault();
    const title = newLastTitle.trim();
    if (!title || resolved.lastTimeItems.length >= 8) return;
    const parsedDays = Math.max(
      1,
      Math.min(3650, Math.round(Number(newLastInterval) || 14)),
    );
    const nextItem: LastTimeItem = {
      id: createId('lt'),
      title: title.slice(0, 60),
      intervalDays: parsedDays,
      lastDoneAt: null,
    };
    onConfigChange({
      ...resolved,
      lastTimeItems: [...resolved.lastTimeItems, nextItem],
    });
    setNewLastTitle('');
    setNewLastInterval('14');
  };

  const handleDeleteLastTimeItem = (itemId: string) => {
    onConfigChange({
      ...resolved,
      lastTimeItems: resolved.lastTimeItems.filter((item) => item.id !== itemId),
    });
  };

  const deepWorkIdx = findDeepWorkMetricIndex(resolved.metrics);
  const deepWorkMetricId =
    deepWorkIdx !== -1 ? resolved.metrics[deepWorkIdx]!.id : null;

  return (
    <div className="relative flex min-w-0 flex-col gap-3">
      {/* Card 1: Hôm nay (Today Execution: Session Label, Metrics + Water Quick Chips, Daily Habits) */}
      <section
        data-testid="metrics-card-today"
        aria-label="Hôm nay"
        className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-white/[0.025] p-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Hôm nay · {todayScorePct}%
          </span>
          <div
            data-testid="metrics-cycle-dots"
            data-sessions-today={sessionsCompletedToday}
            aria-label={`Chu kỳ Focus hôm nay: ${cycleFilledDots}/4 (${sessionsCompletedToday} phiên)`}
            title={`Chu kỳ Focus hôm nay: ${cycleFilledDots}/4 (${sessionsCompletedToday} phiên)`}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[10px]"
          >
            {[0, 1, 2, 3].map((dotIdx) => {
              const filled = dotIdx < cycleFilledDots;
              return (
                <span
                  key={dotIdx}
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 rounded-full ${
                    filled
                      ? 'bg-[#F5C24E] shadow-[0_0_6px_rgba(245,194,78,0.85)]'
                      : 'border border-white/45 bg-white/10'
                  }`}
                />
              );
            })}
            <span className="tabular-nums ml-0.5 text-[10px] font-semibold text-zinc-200">
              {cycleFilledDots}/4 · {sessionsCompletedToday} phiên
            </span>
          </div>
        </div>

        {/* Active Focus Session Label Input */}
        <div className="flex items-center gap-1.5">
          <label
            htmlFor={`metrics-session-label-${instanceId}`}
            className="sr-only"
          >
            Nhãn phiên Focus (Đang làm gì)
          </label>
          <input
            id={`metrics-session-label-${instanceId}`}
            data-testid="metrics-session-label-input"
            type="text"
            maxLength={60}
            value={resolved.activeSessionLabel}
            onChange={(event) =>
              onConfigChange({
                ...resolved,
                activeSessionLabel: event.target.value.slice(0, 60),
              })
            }
            placeholder="Đang làm gì? (vd: Ôn CSDL, Fix bug...)"
            className="h-8 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
          />
        </div>

        {/* Metric Add / Edit Form */}
        {isFormOpen ? (
          <form
            onSubmit={handleSubmitMetric}
            className="space-y-2 border-y border-[var(--border-subtle)] py-2.5"
          >
            {!editingId ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Mẫu nhanh:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput('Uống nước');
                    setUnitInput('ml');
                    setValueInput('0');
                    setStepInput('250');
                    setTargetInput(String(DEFAULT_WATER_TARGET_ML));
                    setFormError(null);
                  }}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)]"
                >
                  Uống nước ({DEFAULT_WATER_TARGET_ML} ml)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput('Deep Work');
                    setUnitInput('giờ');
                    setValueInput('0');
                    setStepInput('0.5');
                    setTargetInput('4');
                    setFormError(null);
                  }}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)]"
                >
                  Deep Work (giờ)
                </button>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2 @xs:grid-cols-2">
              <div>
                <label
                  htmlFor={`metric-name-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Tên chỉ số
                </label>
                <input
                  ref={nameRef}
                  id={`metric-name-${instanceId}`}
                  type="text"
                  value={nameInput}
                  onChange={(event) => setNameInput(event.target.value)}
                  placeholder="VD: Nước uống, LeetCode..."
                  className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`metric-unit-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Đơn vị
                </label>
                <input
                  id={`metric-unit-${instanceId}`}
                  type="text"
                  value={unitInput}
                  onChange={(event) => setUnitInput(event.target.value)}
                  placeholder="ml, bài, phút..."
                  className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor={`metric-val-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Hiện tại
                </label>
                <input
                  id={`metric-val-${instanceId}`}
                  type="number"
                  step="any"
                  value={valueInput}
                  onChange={(event) => setValueInput(event.target.value)}
                  className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`metric-step-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Bước (+/-)
                </label>
                <input
                  id={`metric-step-${instanceId}`}
                  type="number"
                  min={0.01}
                  step="any"
                  value={stepInput}
                  onChange={(event) => setStepInput(event.target.value)}
                  className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`metric-target-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Mục tiêu
                </label>
                <input
                  id={`metric-target-${instanceId}`}
                  type="number"
                  min={0.01}
                  step="any"
                  value={targetInput}
                  onChange={(event) => setTargetInput(event.target.value)}
                  placeholder="Tuỳ chọn"
                  className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            {formError ? (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {formError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex h-7 items-center rounded-md border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="inline-flex h-7 items-center rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
              >
                {editingId ? 'Cập nhật' : 'Thêm chỉ số'}
              </button>
            </div>
          </form>
        ) : null}

        {/* Metrics List */}
        {resolved.metrics.length === 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-dashed border-[var(--border-subtle)] px-2.5 py-2">
            <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <Activity className="h-3.5 w-3.5" strokeWidth={1.5} />
              Chưa có chỉ số đo đếm
            </span>
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
            >
              <Plus className="h-3 w-3" strokeWidth={2} />
              <span>Thêm chỉ số</span>
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                {resolved.metrics.length}/8 chỉ số
              </span>
              {!isFormOpen ? (
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className="inline-flex h-6 items-center gap-1 rounded border border-[var(--border-subtle)] px-2 text-[11px] font-medium text-[var(--text-primary)] active:scale-[0.97]"
                >
                  <Plus className="h-3 w-3" strokeWidth={2} />
                  <span>Thêm</span>
                </button>
              ) : null}
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {resolved.metrics.map((item) => {
                const isWater = isWaterMetric(item);
                const isDeepWork = item.id === deepWorkMetricId;
                const showCupPrompt =
                  isWater &&
                  (activeCupPromptId === item.id ||
                    (settingsOpen && item.cupVolumeMl === undefined));
                const progressPct =
                  item.target && item.target > 0
                    ? Math.max(0, Math.min(100, (item.value / item.target) * 100))
                    : null;
                const isGoalMet =
                  item.target !== undefined &&
                  item.target > 0 &&
                  item.value >= item.target;
                const remainingGoalText = isGoalMet
                  ? null
                  : formatRemainingGoalText(item);
                const points = buildSparklinePoints(item.history, item.value);

                return (
                  <div
                    key={item.id}
                    data-metric-id={item.id}
                    data-goal-met={isGoalMet ? 'true' : undefined}
                    className="space-y-2 py-2 first:pt-1 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {item.name}
                          </span>
                          {isWater ? (
                            item.cupVolumeMl !== undefined ? (
                              <button
                                type="button"
                                data-testid={`water-cup-badge-${item.id}`}
                                onClick={() => openCupPrompt(item)}
                                aria-label={`Đổi dung tích cốc (${item.cupVolumeMl} ml)`}
                                title="Bấm để đổi dung tích cốc"
                                className="tabular-nums inline-flex min-h-[24px] shrink-0 items-center rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-primary)] transition-[transform,opacity] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-85"
                              >
                                +{item.cupVolumeMl}ml
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid={`water-cup-unset-${item.id}`}
                                onClick={() => openCupPrompt(item)}
                                aria-label="Chọn dung tích cốc uống nước"
                                className="inline-flex min-h-[24px] shrink-0 items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] transition-[transform,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
                              >
                                Chọn cỡ cốc
                              </button>
                            )
                          ) : null}
                          {isDeepWork && focusSync ? (
                            focusSync.isRunning ? (
                              <FocusRunningBadge
                                metricId={item.id}
                                fallbackTime={focusSync.formattedTime}
                              />
                            ) : (
                              <button
                                type="button"
                                data-testid={`focus-start-btn-${item.id}`}
                                onClick={focusSync.startFocus}
                                aria-label={`Học ngay (${focusSync.durationMinutes} phút)`}
                                className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-white transition-[transform,opacity] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-90"
                              >
                                ▶ Học ngay
                              </button>
                            )
                          ) : null}
                        </div>
                        <div className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                          {item.value}
                          {item.unit ? (
                            <span className="ml-1 text-xs font-normal text-[var(--text-secondary)]">
                              {' '}
                              {item.unit}
                            </span>
                          ) : null}
                          {item.target !== undefined ? (
                            <span className="ml-1.5 text-xs font-normal text-[var(--text-secondary)]">
                              {' '}
                              / {item.target}
                              {item.unit ? ` ${item.unit}` : ''}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <svg
                        viewBox="0 0 80 24"
                        className="hidden h-6 w-14 shrink-0 @xs:block"
                        aria-hidden="true"
                      >
                        <polyline
                          fill="none"
                          stroke={isGoalMet ? '#10b981' : 'var(--accent-primary)'}
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={points}
                        />
                      </svg>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStep(item.id, -item.step)}
                          aria-label={`Giảm ${item.name} đi ${item.step}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-[0.97]"
                        >
                          <Minus className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isWater && item.cupVolumeMl === undefined) {
                              setActiveCupPromptId(item.id);
                              setCupCustomInput(
                                String(item.step > 0 ? item.step : 250),
                              );
                              setCupPromptError(null);
                              return;
                            }
                            handleStep(item.id, item.step);
                          }}
                          aria-label={
                            isWater && item.cupVolumeMl === undefined
                              ? `Tăng ${item.name} (chọn dung tích cốc)`
                              : `Tăng ${item.name} thêm ${item.step}`
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-[0.97]"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Sửa ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)]"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMetric(item.id)}
                          aria-label={`Xóa ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>

                    {/* Water quick-add chips (+250ml / +500ml) */}
                    {isWater ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`water-quick-250-${item.id}`}
                          onClick={() => handleStep(item.id, 250)}
                          className="tabular-nums inline-flex h-6 items-center rounded border border-sky-400/35 bg-sky-500/12 px-2 text-[11px] font-medium text-sky-200 transition-colors hover:bg-sky-500/20 active:scale-[0.97]"
                        >
                          +250ml
                        </button>
                        <button
                          type="button"
                          data-testid={`water-quick-500-${item.id}`}
                          onClick={() => handleStep(item.id, 500)}
                          className="tabular-nums inline-flex h-6 items-center rounded border border-sky-400/35 bg-sky-500/12 px-2 text-[11px] font-medium text-sky-200 transition-colors hover:bg-sky-500/20 active:scale-[0.97]"
                        >
                          +500ml
                        </button>
                      </div>
                    ) : null}

                    {showCupPrompt ? (
                      <div
                        data-testid={`water-cup-prompt-${item.id}`}
                        className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] p-2.5"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Droplets
                              className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span className="text-xs font-medium text-[var(--text-primary)]">
                              Cốc của bạn dung tích bao nhiêu ml?
                            </span>
                          </div>
                          {activeCupPromptId === item.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveCupPromptId(null);
                                setCupPromptError(null);
                              }}
                              className="shrink-0 text-[11px] font-medium text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
                            >
                              Đóng
                            </button>
                          ) : null}
                        </div>

                        <div
                          role="group"
                          aria-label="Gợi ý dung tích cốc (ml)"
                          className="mb-2 grid grid-cols-4 gap-1.5"
                        >
                          {WATER_CUP_PRESETS_ML.map((presetMl) => {
                            const active = item.cupVolumeMl === presetMl;
                            return (
                              <button
                                key={presetMl}
                                type="button"
                                onClick={() =>
                                  handleSaveCupVolume(item.id, presetMl)
                                }
                                className={`tabular-nums h-7 rounded-md border px-1.5 text-[11px] font-medium transition-[transform,background-color,border-color] duration-[150ms] active:scale-[0.97] ${
                                  active
                                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)]'
                                }`}
                              >
                                {presetMl} ml
                              </button>
                            );
                          })}
                        </div>

                        <form
                          onSubmit={(event) => handleCustomCupSubmit(event, item.id)}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="number"
                            min={MIN_CUP_VOLUME_ML}
                            max={MAX_CUP_VOLUME_ML}
                            step={1}
                            value={cupCustomInput}
                            onChange={(event) => {
                              setCupCustomInput(event.target.value);
                              if (cupPromptError) setCupPromptError(null);
                            }}
                            aria-label="Tự nhập dung tích cốc (ml)"
                            placeholder="VD: 350"
                            className="tabular-nums h-7 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                          />
                          <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">
                            ml
                          </span>
                          <button
                            type="submit"
                            className="inline-flex h-7 shrink-0 items-center rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
                          >
                            Lưu
                          </button>
                        </form>

                        {cupPromptError ? (
                          <p
                            role="alert"
                            className="mt-1.5 text-[11px] text-red-500 dark:text-red-400"
                          >
                            {cupPromptError}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {progressPct !== null ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                            <div
                              className={`h-full rounded-full transition-[width] duration-200 ${
                                isGoalMet ? 'bg-emerald-500' : 'bg-[var(--accent-primary)]'
                              }`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <span className="tabular-nums w-9 text-right text-[11px] text-[var(--text-secondary)]">
                            {Math.round(progressPct)}%
                          </span>
                        </div>

                        {isGoalMet ? (
                          <div className="flex items-center">
                            <span
                              data-testid={`metric-goal-badge-${item.id}`}
                              className="hud-goal-met-badge inline-flex items-center gap-1 rounded-full border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300"
                            >
                              Đủ mục tiêu ngày ✓
                            </span>
                          </div>
                        ) : remainingGoalText ? (
                          <p
                            data-testid={`metric-goal-status-${item.id}`}
                            className="text-[11px] text-[var(--text-secondary)]"
                          >
                            {remainingGoalText}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Daily Habits Checkboxes (<= 6) */}
        <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Thói quen hôm nay
            </span>
            <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
              {habitsDoneCount}/{resolved.habits.length}
            </span>
          </div>

          <div data-testid="metrics-habits-list" className="space-y-1">
            {resolved.habits.map((habit) => {
              const checked = habit.completedDate === todayKey;
              return (
                <div
                  key={habit.id}
                  className="flex items-center justify-between gap-2 rounded-md px-1 py-0.5 hover:bg-white/[0.03]"
                >
                  <label className="flex min-h-[28px] min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleHabit(habit.id)}
                      className="h-4 w-4 shrink-0 cursor-pointer rounded accent-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    />
                    <span
                      className={`truncate text-xs transition-opacity ${
                        checked
                          ? 'text-zinc-400 line-through opacity-65'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {habit.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleDeleteHabit(habit.id)}
                    aria-label={`Xóa thói quen ${habit.title}`}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-400 hover:text-red-400"
                  >
                    <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                  </button>
                </div>
              );
            })}
          </div>

          {resolved.habits.length < 6 ? (
            <form onSubmit={handleAddHabit} className="flex items-center gap-1.5 pt-0.5">
              <input
                type="text"
                maxLength={80}
                value={habitInput}
                onChange={(event) => setHabitInput(event.target.value)}
                aria-label="Thêm thói quen ngày"
                placeholder="Thêm thói quen..."
                className="h-7 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                disabled={!habitInput.trim()}
                className="inline-flex h-7 shrink-0 items-center rounded-md border border-[var(--border-subtle)] bg-white/[0.05] px-2 text-[11px] font-medium text-[var(--text-primary)] disabled:opacity-40"
              >
                Thêm
              </button>
            </form>
          ) : null}
        </div>
      </section>

      {/* Card 2: Chuỗi & Heatmap 28 ngày */}
      <section
        data-testid="metrics-card-heatmap"
        aria-label="Chuỗi và Heatmap 28 ngày"
        className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-white/[0.025] p-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="tabular-nums flex items-center gap-2 text-xs">
            <span
              data-testid="metrics-streak-current"
              className="font-semibold text-[var(--text-primary)]"
            >
              🔥 Chuỗi: {streakStats.currentStreak} ngày
            </span>
            <span className="text-[var(--text-secondary)]">
              · Kỷ lục: {streakStats.longestStreak} ngày
            </span>
          </div>

          <button
            type="button"
            data-testid="metrics-freeze-btn"
            disabled={
              streakStats.todayFrozen || streakStats.remainingFreezesThisMonth <= 0
            }
            onClick={handleFreezeToday}
            className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-md border border-sky-400/35 bg-sky-500/12 px-2.5 text-[11px] font-medium text-sky-200 transition-colors hover:bg-sky-500/22 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {streakStats.todayFrozen
              ? `❄️ Đã đóng băng (${streakStats.remainingFreezesThisMonth}/2)`
              : `❄️ Đóng băng hôm nay (${streakStats.remainingFreezesThisMonth}/2)`}
          </button>
        </div>

        <div
          data-testid="metrics-heatmap-weekdays"
          aria-hidden="true"
          className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[var(--text-secondary)]"
        >
          {HEATMAP_WEEKDAY_HEADERS.map((weekday) => (
            <span key={weekday}>{weekday}</span>
          ))}
        </div>

        <div
          data-testid="metrics-heatmap-grid"
          role="group"
          aria-label="Heatmap tiến độ 28 ngày gần nhất"
          className="grid grid-cols-7 gap-1"
        >
          {Array.from({ length: leadingHeatmapSpacers }).map((_, padIdx) => (
            <span
              key={`heatmap-pad-${padIdx}`}
              aria-hidden="true"
              className="h-5 w-full"
            />
          ))}
          {heatmapCells.map((cell) => {
            const isSelected = selectedHeatmapDate === cell.dateKey;
            const weekdayLabel = getDateKeyWeekdayInfo(cell.dateKey).label;
            const dateVi = formatDateKeyVi(cell.dateKey);
            const fullDateLabel = weekdayLabel
              ? `${weekdayLabel}, ${dateVi}`
              : dateVi;
            const levelClass = cell.frozen
              ? 'border-sky-300/75 bg-sky-400/35'
              : cell.level === 3
                ? 'border-emerald-300/70 bg-emerald-400'
                : cell.level === 2
                  ? 'border-emerald-400/50 bg-emerald-500/60'
                  : cell.level === 1
                    ? 'border-emerald-500/35 bg-emerald-500/30'
                    : 'border-white/10 bg-white/[0.06]';

            return (
              <button
                key={cell.dateKey}
                type="button"
                data-testid={`heatmap-cell-${cell.dateKey}`}
                data-level={cell.level}
                data-frozen={cell.frozen ? 'true' : 'false'}
                aria-pressed={isSelected}
                aria-label={`${fullDateLabel}: ${cell.scorePct}% mục tiêu${cell.frozen ? ', đã đóng băng' : ''}`}
                title={`${fullDateLabel} · ${cell.scorePct}%${cell.frozen ? ' ❄️' : ''}`}
                onClick={() =>
                  setSelectedHeatmapDate((prev) =>
                    prev === cell.dateKey ? null : cell.dateKey,
                  )
                }
                className={`h-5 w-full rounded-[4px] border transition-[transform,box-shadow] active:scale-[0.94] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${levelClass} ${
                  isSelected ? 'ring-2 ring-white/90' : ''
                }`}
              />
            );
          })}
        </div>

        {selectedHeatmapCell ? (
          <div
            data-testid="metrics-heatmap-detail"
            className="space-y-1 rounded-md border border-[var(--border-subtle)] bg-black/25 p-2 text-[11px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text-primary)]">
                {getDateKeyWeekdayInfo(selectedHeatmapCell.dateKey).label},{' '}
                {formatDateKeyVi(selectedHeatmapCell.dateKey)} ·{' '}
                {selectedHeatmapCell.scorePct}% mục tiêu
              </span>
              {selectedHeatmapCell.frozen ? (
                <span className="text-sky-300">❄️ Đã đóng băng</span>
              ) : null}
            </div>
            <p className="tabular-nums text-[var(--text-secondary)]">
              Deep Work: {(selectedHeatmapCell.deepWorkMinutes / 60).toFixed(2)} giờ
              {' · '}Nước: {selectedHeatmapCell.waterMl} ml
              {' · '}Thói quen: {selectedHeatmapCell.habitsDone}/
              {selectedHeatmapCell.habitsTotal}
            </p>
            {selectedHeatmapCell.sessions.length > 0 ? (
              <ul className="space-y-0.5 border-t border-white/10 pt-1 text-zinc-200">
                {selectedHeatmapCell.sessions.map((sess) => (
                  <li key={sess.id} className="flex justify-between gap-2">
                    <span className="truncate">{sess.label}</span>
                    <span className="tabular-nums shrink-0 text-zinc-400">
                      {sess.minutes}p
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-zinc-400">Chưa có phiên Focus trong ngày này.</p>
            )}
          </div>
        ) : null}
      </section>

      {/* Card 3: Collapsible "Lần cuối làm X" */}
      <section
        data-testid="metrics-card-last-time"
        aria-label="Lần cuối làm X"
        className="rounded-lg border border-[var(--border-subtle)] bg-white/[0.025]"
      >
        <button
          type="button"
          data-testid="metrics-last-time-toggle"
          aria-expanded={lastTimeOpen}
          onClick={() => setLastTimeOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs"
        >
          <span className="min-w-0 truncate font-medium text-[var(--text-primary)]">
            Lần cuối làm X ·{' '}
            <span
              className={
                overdueCount > 0 ? 'text-amber-300' : 'text-[var(--text-secondary)]'
              }
            >
              {overdueCount > 0
                ? `${overdueCount} mục quá hạn`
                : `${resolved.lastTimeItems.length} mục`}
            </span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${
              lastTimeOpen ? 'rotate-180' : ''
            }`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>

        {lastTimeOpen ? (
          <div
            data-testid="metrics-last-time-list"
            className="space-y-2 border-t border-[var(--border-subtle)] p-2.5"
          >
            <div className="divide-y divide-[var(--border-subtle)]">
              {lastTimeStatuses.map(({ item, status }) => {
                const statusLabel =
                  status.daysAgo === null
                    ? 'Chưa ghi nhận'
                    : status.daysAgo === 0
                      ? 'Hôm nay'
                      : `${status.daysAgo} ngày trước`;
                return (
                  <div
                    key={item.id}
                    data-testid={`last-time-row-${item.id}`}
                    className="flex items-center justify-between gap-2 py-1.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <p
                        className={`tabular-nums text-[11px] ${
                          status.overdue
                            ? 'font-medium text-amber-300'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {statusLabel} · chu kỳ {item.intervalDays} ngày
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        data-testid={`last-time-done-${item.id}`}
                        onClick={() => handleMarkLastTimeDone(item.id)}
                        className="inline-flex h-7 items-center rounded-md border border-[var(--border-subtle)] bg-white/[0.06] px-2 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] active:scale-[0.97]"
                      >
                        Vừa làm
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa ${item.title}`}
                        onClick={() => handleDeleteLastTimeItem(item.id)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {resolved.lastTimeItems.length < 8 ? (
              <form
                onSubmit={handleAddLastTimeItem}
                className="flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2"
              >
                <input
                  type="text"
                  maxLength={60}
                  value={newLastTitle}
                  onChange={(event) => setNewLastTitle(event.target.value)}
                  aria-label="Tên việc định kỳ"
                  placeholder="Tên việc (vd: Thay lọc nước)"
                  className="h-7 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                />
                <div className="flex shrink-0 items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={newLastInterval}
                    onChange={(event) => setNewLastInterval(event.target.value)}
                    aria-label="Chu kỳ lặp (ngày)"
                    className="tabular-nums h-7 w-14 shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                  />
                  <span
                    data-testid="last-time-interval-unit"
                    className="shrink-0 text-[11px] text-[var(--text-secondary)]"
                  >
                    ngày
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={!newLastTitle.trim()}
                  className="inline-flex h-7 shrink-0 items-center rounded-md border border-[var(--border-subtle)] bg-white/[0.06] px-2 text-[11px] font-medium text-[var(--text-primary)] disabled:opacity-40"
                >
                  Thêm
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Non-shifting Sticky Floating Undo Toast (4.5s, 0px flow height) */}
      {undoBanner ? (
        <div
          aria-live="polite"
          className="pointer-events-none sticky bottom-2 z-30 h-0 overflow-visible"
        >
          <div
            data-testid="metrics-inline-undo"
            className="pointer-events-auto flex -translate-y-full items-center justify-between gap-2 rounded-lg border border-[var(--accent-border)] bg-[#0f131d]/95 px-2.5 py-1.5 text-xs text-white shadow-lg backdrop-blur-md"
          >
            <span className="min-w-0 truncate">{undoBanner.message}</span>
            <button
              type="button"
              data-testid="metrics-undo-btn"
              onClick={handleUndoInline}
              className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-white/15 px-2 text-[11px] font-semibold text-white transition-colors hover:bg-white/25 active:scale-[0.97]"
            >
              <Undo2 className="h-3 w-3" strokeWidth={2} />
              <span>Hoàn tác</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
});
