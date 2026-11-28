'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Activity, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import { applyMetricStep } from '@/lib/domain/metrics';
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

export function PersonalMetricsWidget({
  instanceId,
  config,
  onConfigChange,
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

  const nameRef = useRef<HTMLInputElement | null>(null);
  const isFormOpen = showForm || settingsOpen || editingId !== null;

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

  const handleStep = (itemId: string, delta: number) => {
    const nextMetrics = config.metrics.map((item) =>
      item.id === itemId ? applyMetricStep(item, delta) : item,
    );
    onConfigChange({ metrics: nextMetrics });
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

    const parsedValue = Number(valueInput);
    const parsedStep = Number(stepInput);
    const parsedTarget = targetInput.trim() ? Number(targetInput) : undefined;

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

    const candidate: PersonalMetricItem = {
      id: editingId ?? createMetricId(),
      name: trimmedName,
      value: parsedValue,
      unit: unitInput.trim(),
      step: parsedStep,
      history: existing?.history ?? [],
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
    resetForm();
  };

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {isFormOpen ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-2 border-b border-[var(--border-subtle)] pb-3"
        >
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
            {config.metrics.map((item) => {
              const progressPct =
                item.target && item.target > 0
                  ? Math.max(0, Math.min(100, (item.value / item.target) * 100))
                  : null;
              const isGoalMet =
                item.target !== undefined && item.value >= item.target;
              const points = buildSparklinePoints(item.history, item.value);

              return (
                <div key={item.id} className="space-y-2 py-2.5 first:pt-1 last:pb-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </span>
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
                      className="hidden h-6 w-20 shrink-0 @xs:block"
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
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-[0.97]"
                      >
                        <Minus className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStep(item.id, item.step)}
                        aria-label={`Tăng ${item.name} thêm ${item.step}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-[0.97]"
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label={`Sửa ${item.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)]"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Xóa ${item.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>

                  {progressPct !== null ? (
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className={`h-full rounded-full ${
                            isGoalMet ? 'bg-emerald-600' : 'bg-[var(--accent-primary)]'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <span className="tabular-nums w-9 text-right text-[11px] text-[var(--text-secondary)]">
                        {Math.round(progressPct)}%
                      </span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
