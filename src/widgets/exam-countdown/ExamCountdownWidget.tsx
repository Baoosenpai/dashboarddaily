'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import { computeExamCountdown, VN_EXAM_PRESETS } from '@/lib/domain/exam';
import type { WidgetComponentProps } from '@/lib/registry/types';
import {
  ExamItemSchema,
  type ExamCountdownConfig,
  type ExamItem,
} from '@/lib/schemas/widgets';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatVnDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

function createExamId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `exam-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `exam-${Date.now().toString(36)}`;
}

export function ExamCountdownWidget({
  instanceId,
  config,
  isExpanded = true,
  onConfigChange,
}: WidgetComponentProps<ExamCountdownConfig>) {
  const shell = useWidgetShell();
  const settingsOpen = shell?.settingsOpen ?? false;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document === 'undefined'
      ? true
      : document.visibilityState === 'visible',
  );
  const [showAddForm, setShowAddForm] = useState(false);

  const [titleInput, setTitleInput] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [timeInput, setTimeInput] = useState('07:30');
  const [noteInput, setNoteInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const titleRef = useRef<HTMLInputElement | null>(null);
  const dateRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      const visible = document.visibilityState === 'visible';
      setIsTabVisible(visible);
      if (visible && isExpanded) {
        setNowMs(Date.now());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isExpanded]);

  useEffect(() => {
    if (!isExpanded || !isTabVisible) {
      return;
    }
    const initTimer = setTimeout(() => {
      setNowMs(Date.now());
    }, 0);
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, [isExpanded, isTabVisible]);

  const { upcoming, past } = useMemo(() => {
    const snaps = config.exams.map((exam) => computeExamCountdown(exam, nowMs));
    const up = snaps
      .filter((s) => !s.isPast)
      .sort((a, b) => a.totalMsRemaining - b.totalMsRemaining);
    const done = snaps
      .filter((s) => s.isPast)
      .sort((a, b) => b.totalMsRemaining - a.totalMsRemaining);
    return { upcoming: up, past: done };
  }, [config.exams, nowMs]);

  const featured = upcoming[0] ?? null;
  const remainingUpcoming = upcoming.slice(1);
  const isAddOpen = showAddForm || settingsOpen;

  const availablePresets = useMemo(
    () =>
      VN_EXAM_PRESETS.filter(
        (preset) => !config.exams.some((existing) => existing.id === preset.id),
      ),
    [config.exams],
  );

  const handleAddPreset = (preset: ExamItem) => {
    if (config.exams.length >= 12) return;
    onConfigChange({
      exams: [...config.exams, preset],
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (config.exams.length >= 12) {
      setFormError('Tối đa 12 mốc lịch thi trong một widget.');
      return;
    }

    const trimmedTitle = titleInput.trim();
    if (!trimmedTitle) {
      setFormError('Vui lòng nhập tên kỳ thi hoặc sự kiện.');
      titleRef.current?.focus();
      return;
    }

    if (!dateInput) {
      setFormError('Vui lòng chọn ngày thi.');
      dateRef.current?.focus();
      return;
    }

    const safeTime = /^\d{2}:\d{2}$/.test(timeInput) ? timeInput : '07:30';
    const targetIso = `${dateInput}T${safeTime}:00+07:00`;

    const candidate: ExamItem = {
      id: createExamId(),
      title: trimmedTitle,
      targetIso,
      ...(noteInput.trim() ? { note: noteInput.trim() } : {}),
    };

    const parsed = ExamItemSchema.safeParse(candidate);
    if (!parsed.success) {
      setFormError('Ngày giờ chưa đúng định dạng (+07:00).');
      dateRef.current?.focus();
      return;
    }

    onConfigChange({
      exams: [...config.exams, parsed.data],
    });
    setTitleInput('');
    setDateInput('');
    setTimeInput('07:30');
    setNoteInput('');
    setShowAddForm(false);
    shell?.setSettingsOpen(false);
  };

  const handleRemoveExam = (examId: string) => {
    onConfigChange({
      exams: config.exams.filter((item) => item.id !== examId),
    });
  };

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {isAddOpen ? (
        <div className="space-y-3 border-b border-[var(--border-subtle)] pb-3">
          {availablePresets.length > 0 ? (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Thêm nhanh mốc phổ biến tại Việt Nam
              </span>
              <div className="flex flex-wrap gap-1.5">
                {availablePresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleAddPreset(preset)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
                  >
                    <Plus className="h-3 w-3" strokeWidth={2} />
                    <span>{preset.title}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-2">
            <div>
              <label
                htmlFor={`exam-title-${instanceId}`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Tên kỳ thi / deadline (giờ VN +07:00)
              </label>
              <input
                ref={titleRef}
                id={`exam-title-${instanceId}`}
                type="text"
                value={titleInput}
                onChange={(event) => setTitleInput(event.target.value)}
                placeholder="VD: Bảo vệ đồ án tốt nghiệp"
                className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor={`exam-date-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Ngày
                </label>
                <input
                  ref={dateRef}
                  id={`exam-date-${instanceId}`}
                  type="date"
                  value={dateInput}
                  onChange={(event) => setDateInput(event.target.value)}
                  className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`exam-time-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Giờ (+07:00)
                </label>
                <input
                  id={`exam-time-${instanceId}`}
                  type="time"
                  value={timeInput}
                  onChange={(event) => setTimeInput(event.target.value)}
                  className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={`exam-note-${instanceId}`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Ghi chú (không bắt buộc)
              </label>
              <input
                id={`exam-note-${instanceId}`}
                type="text"
                value={noteInput}
                onChange={(event) => setNoteInput(event.target.value)}
                placeholder="Phòng thi, địa điểm..."
                className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
              />
            </div>

            {formError ? (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {formError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  shell?.setSettingsOpen(false);
                  setFormError(null);
                }}
                className="inline-flex h-7 items-center rounded-md border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="inline-flex h-7 items-center rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
              >
                Thêm mốc
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {config.exams.length === 0 ? (
        <div className="flex min-h-[160px] flex-col items-center justify-center gap-2.5 text-center">
          <CalendarClock className="h-5 w-5 text-[var(--text-secondary)]" strokeWidth={1.5} />
          <p className="text-xs text-[var(--text-secondary)]">
            Chưa có mốc lịch thi nào được lưu.
          </p>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Thêm lịch thi
          </button>
        </div>
      ) : (
        <>
          {featured ? (
            <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {featured.title}
                  </p>
                  <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                    {formatVnDateTime(featured.targetIso)} (GMT+7)
                  </p>
                  {featured.note ? (
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {featured.note}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveExam(featured.id)}
                  aria-label={`Xóa ${featured.title}`}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                {[
                  { label: 'Ngày', val: String(featured.days) },
                  { label: 'Giờ', val: pad2(featured.hours) },
                  { label: 'Phút', val: pad2(featured.minutes) },
                  { label: 'Giây', val: pad2(featured.seconds) },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-md bg-[var(--bg-subtle)] px-2 py-1.5"
                  >
                    <div className="tabular-nums text-lg font-semibold leading-tight text-[var(--text-primary)]">
                      {unit.val}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {unit.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-between">
            <span className="tabular-nums text-xs text-[var(--text-secondary)]">
              {upcoming.length} sắp tới · {past.length} đã qua
            </span>
            {!isAddOpen ? (
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
              >
                <Plus className="h-3 w-3" strokeWidth={2} />
                <span>Thêm</span>
              </button>
            ) : null}
          </div>

          {remainingUpcoming.length > 0 || past.length > 0 ? (
            <div className="divide-y divide-[var(--border-subtle)]">
              {remainingUpcoming.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      {formatVnDateTime(item.targetIso)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                      {item.days}n {pad2(item.hours)}:{pad2(item.minutes)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExam(item.id)}
                      aria-label={`Xóa ${item.title}`}
                      className="text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              ))}

              {past.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-2 text-xs opacity-65"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      {formatVnDateTime(item.targetIso)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                      Đã qua {item.days}n
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExam(item.id)}
                      aria-label={`Xóa ${item.title}`}
                      className="text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
