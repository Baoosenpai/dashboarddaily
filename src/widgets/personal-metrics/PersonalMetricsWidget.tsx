'use client';

import { memo, useRef, useState, type FormEvent } from 'react';
import { Activity, Droplets, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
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
import type { WidgetComponentProps } from '@/lib/registry/types';
import {
  PersonalMetricItemSchema,
  type MetricHistoryPoint,
  type PersonalMetricItem,
  type PersonalMetricsConfig,
} from '@/lib/schemas/widgets';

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

function createMetricId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `metric-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `metric-${Date.now().toString(36)}`;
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

export const PersonalMetricsWidget = memo(function PersonalMetricsWidget({
  instanceId,
  config,
  onConfigChange,
  focusSync,
  onNotify,
}: WidgetComponentProps<PersonalMetricsConfig>) {
  const shell = useWidgetShell();
  const settingsOpen = shell?.settingsOpen ?? false;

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

  const nameRef = useRef<HTMLInputElement | null>(null);
  const isFormOpen = showForm || settingsOpen || editingId !== null;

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

    const nextMetrics = config.metrics.map((item) => {
      if (item.id !== itemId) return item;
      const updated = applyWaterCupVolume(item, rawMl);
      const parsed = PersonalMetricItemSchema.safeParse(updated);
      return parsed.success ? parsed.data : item;
    });

    onConfigChange({ metrics: nextMetrics });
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
    const prevItem = config.metrics.find((item) => item.id === itemId);
    let updatedItem: PersonalMetricItem | undefined;
    const nextMetrics = config.metrics.map((item) => {
      if (item.id !== itemId) return item;
      const stepped = applyMetricStep(item, delta);
      updatedItem = stepped;
      return stepped;
    });
    onConfigChange({ metrics: nextMetrics });
    if (updatedItem) {
      maybeCelebrateGoal(prevItem, updatedItem);
    }
  };

  const handleDelete = (itemId: string) => {
    onConfigChange({
      metrics: config.metrics.filter((item) => item.id !== itemId),
    });
    if (editingId === itemId) {
      resetForm();
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!editingId && config.metrics.length >= 8) {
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
    if (parsedTarget !== undefined && (!Number.isFinite(parsedTarget) || parsedTarget <= 0)) {
      setFormError('Mục tiêu phải lớn hơn 0.');
      return;
    }

    const existing = editingId
      ? config.metrics.find((m) => m.id === editingId)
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
      id: editingId ?? createMetricId(),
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
      ? config.metrics.map((m) => (m.id === editingId ? validated.data : m))
      : [...config.metrics, validated.data];

    onConfigChange({ metrics: nextMetrics });
    maybeCelebrateGoal(existing, validated.data);
    resetForm();
  };

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {isFormOpen ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-2 border-b border-[var(--border-subtle)] pb-3"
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

      {config.metrics.length === 0 ? (
        <div className="flex min-h-[160px] flex-col items-center justify-center gap-2.5 text-center">
          <Activity className="h-5 w-5 text-[var(--text-secondary)]" strokeWidth={1.5} />
          <p className="text-xs text-[var(--text-secondary)]">
            Chưa có chỉ số cá nhân nào được theo dõi.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Tạo chỉ số đầu tiên
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="tabular-nums text-xs text-[var(--text-secondary)]">
              {config.metrics.length}/8 chỉ số
            </span>
            {!isFormOpen ? (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
              >
                <Plus className="h-3 w-3" strokeWidth={2} />
                <span>Thêm</span>
              </button>
            ) : null}
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {(() => {
              const deepWorkIdx = findDeepWorkMetricIndex(config.metrics);
              const deepWorkMetricId =
                deepWorkIdx !== -1 ? config.metrics[deepWorkIdx]!.id : null;

              return config.metrics.map((item) => {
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
                  item.target !== undefined && item.target > 0 && item.value >= item.target;
                const remainingGoalText = isGoalMet
                  ? null
                  : formatRemainingGoalText(item);
                const points = buildSparklinePoints(item.history, item.value);

                return (
                  <div
                    key={item.id}
                    data-metric-id={item.id}
                    data-goal-met={isGoalMet ? 'true' : undefined}
                    className="space-y-2 py-2.5 first:pt-1 last:pb-1"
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
                                className="tabular-nums inline-flex min-h-[26px] shrink-0 items-center rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-primary)] transition-[transform,opacity] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-85"
                              >
                                +{item.cupVolumeMl}ml
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid={`water-cup-unset-${item.id}`}
                                onClick={() => openCupPrompt(item)}
                                aria-label="Chọn dung tích cốc uống nước"
                                className="inline-flex min-h-[26px] shrink-0 items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] transition-[transform,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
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
                                className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-white transition-[transform,opacity] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-90"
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
                              {item.unit}
                            </span>
                          ) : null}
                          {item.target !== undefined ? (
                            <span className="ml-1.5 text-xs font-normal text-[var(--text-secondary)]">
                              / {item.target}
                              {item.unit ? ` ${item.unit}` : ''}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <svg
                        viewBox="0 0 80 24"
                        className="hidden h-6 w-16 shrink-0 @xs:block"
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

                      <div className="flex shrink-0 items-center gap-1.5">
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
                          onClick={() => handleDelete(item.id)}
                          aria-label={`Xóa ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>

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
            });
            })()}
          </div>
        </>
      )}
    </div>
  );
});
