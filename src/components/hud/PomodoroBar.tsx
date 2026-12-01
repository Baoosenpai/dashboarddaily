'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { Minus, Moon, Plus, RotateCcw } from 'lucide-react';
import { useOptionalPomodoroTick } from '@/components/hud/PomodoroProvider';
import { useDocumentVisible } from '@/hooks/useDocumentVisible';

export interface PomodoroBarProps {
  formattedTime?: string;
  durationMinutes: number;
  isRunning: boolean;
  progressRatio?: number;
  showProgress: boolean;
  canDecrease: boolean;
  canIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
  onToggleRun: () => void;
  onReset: () => void;
}

const RING_RADIUS = 19;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const PomodoroBar = memo(function PomodoroBar({
  formattedTime: propFormattedTime,
  durationMinutes,
  isRunning,
  progressRatio: propProgressRatio,
  showProgress,
  canDecrease,
  canIncrease,
  onDecrease,
  onIncrease,
  onToggleRun,
  onReset,
}: PomodoroBarProps) {
  const tick = useOptionalPomodoroTick();
  const isDocVisible = useDocumentVisible();
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const announceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formattedTime =
    propFormattedTime ??
    tick?.formattedTime ??
    `${String(durationMinutes).padStart(2, '0')}:00`;
  const progressRatio = propProgressRatio ?? tick?.progressRatio ?? 0;

  useEffect(() => {
    return () => {
      if (announceTimerRef.current !== null) {
        clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  const announce = (message: string) => {
    if (announceTimerRef.current !== null) {
      clearTimeout(announceTimerRef.current);
    }
    setStatusAnnouncement(message);
    announceTimerRef.current = setTimeout(() => {
      setStatusAnnouncement('');
      announceTimerRef.current = null;
    }, 2500);
  };

  const handleToggle = () => {
    announce(
      isRunning
        ? 'Đã tạm dừng Focus Mode.'
        : `Đã bật Focus Mode ${durationMinutes} phút.`,
    );
    onToggleRun();
  };

  const handleReset = () => {
    announce(`Đã đặt lại Focus Mode về ${durationMinutes} phút.`);
    onReset();
  };

  const clampedRatio = Math.max(0, Math.min(1, progressRatio));
  const clampedPct = Math.round(clampedRatio * 10000) / 100;
  const activeStrokeLength = showProgress ? clampedRatio * RING_CIRCUMFERENCE : 0;

  return (
    <footer
      aria-label="Thanh Pomodoro Focus"
      data-testid="pomodoro-bar"
      data-paused={!isDocVisible ? 'true' : 'false'}
      className="relative flex shrink-0 items-center justify-between gap-2.5 border-t border-white/12 bg-black/30 px-3.5 py-2.5"
    >
      {showProgress ? (
        <div
          data-testid="pomodoro-progress-track"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-white/10"
        >
          <div
            data-testid="pomodoro-progress-fill"
            className="hud-motion h-full bg-[var(--accent)] transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
            style={{ width: `${clampedPct}%` }}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="relative flex h-[44px] w-[44px] shrink-0 items-center justify-center">
          {isRunning ? (
            <span
              aria-hidden="true"
              className="hud-focus-ring-halo pointer-events-none absolute -inset-1 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, color-mix(in srgb, var(--accent) 32%, transparent) 0%, transparent 72%)',
              }}
            />
          ) : null}

          <svg
            width="44"
            height="44"
            viewBox="0 0 44 44"
            aria-hidden="true"
            data-testid="pomodoro-progress-ring"
            className="pointer-events-none absolute inset-0"
          >
            <circle
              cx="22"
              cy="22"
              r={RING_RADIUS}
              fill="none"
              stroke="color-mix(in srgb, var(--accent) 16%, transparent)"
              strokeWidth="2.5"
            />
            <circle
              cx="22"
              cy="22"
              r={RING_RADIUS}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={`${activeStrokeLength.toFixed(2)} ${RING_CIRCUMFERENCE.toFixed(2)}`}
              strokeOpacity={activeStrokeLength > 0 ? 1 : 0}
              transform="rotate(-90 22 22)"
              data-testid="pomodoro-progress-arc"
              className="hud-svg-ring-progress"
            />
          </svg>

          <Moon
            data-testid="pomodoro-moon-icon"
            data-active={isRunning ? 'true' : 'false'}
            className="hud-pomodoro-moon pointer-events-none absolute h-4 w-4 text-[var(--accent)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />

          <span
            data-testid="pomodoro-clock"
            data-active={isRunning ? 'true' : 'false'}
            className="hud-pomodoro-clock relative text-[10.5px] leading-none font-bold tracking-tighter text-white tabular-nums"
          >
            {formattedTime}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-white">Focus Mode</span>
            {!isRunning && showProgress ? (
              <span className="text-[11px] text-zinc-300 tabular-nums">
                · {formattedTime}
              </span>
            ) : null}
          </div>

          {isRunning ? (
            <div className="flex min-h-[24px] items-center justify-between gap-2 transition-opacity duration-200">
              <span className="truncate text-[11px] text-zinc-300">
                Đang tập trung · Tạm ẩn xao nhãng
              </span>
              <button
                type="button"
                onClick={handleReset}
                aria-label="Đặt lại đồng hồ Focus"
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2 text-[11px] font-medium text-zinc-300 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Đặt lại</span>
              </button>
            </div>
          ) : (
            <div className="flex min-h-[32px] items-center gap-1.5 transition-opacity duration-200">
              <button
                type="button"
                disabled={!canDecrease}
                onClick={onDecrease}
                aria-label="Giảm 5 phút Focus"
                title={`Giảm 5 phút (${durationMinutes} phút)`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/[0.05] text-white transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-35 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10"
              >
                <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              <span className="min-w-[44px] text-center text-[11px] font-medium text-zinc-300 tabular-nums">
                {durationMinutes} phút
              </span>
              <button
                type="button"
                disabled={!canIncrease}
                onClick={onIncrease}
                aria-label="Tăng 5 phút Focus"
                title={`Tăng 5 phút (${durationMinutes} phút)`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/[0.05] text-white transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-35 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              {showProgress ? (
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Đặt lại đồng hồ Focus"
                  className="ml-0.5 inline-flex h-8 items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2 text-[11px] font-medium text-zinc-300 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Đặt lại</span>
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={isRunning}
        aria-label="Focus Mode"
        onClick={handleToggle}
        className="hud-switch hud-switch-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
      >
        <span className="hud-switch-thumb" aria-hidden="true" />
      </button>

      <span
        aria-live="polite"
        aria-atomic="true"
        role={statusAnnouncement ? 'status' : undefined}
        className="sr-only"
      >
        {statusAnnouncement}
      </span>
    </footer>
  );
});
