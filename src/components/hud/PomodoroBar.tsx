'use client';

import { Minus, Pause, Play, Plus, RotateCcw, Timer } from 'lucide-react';

export interface PomodoroBarProps {
  formattedTime: string;
  durationMinutes: number;
  isRunning: boolean;
  progressRatio: number;
  showProgress: boolean;
  canDecrease: boolean;
  canIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
  onToggleRun: () => void;
  onReset: () => void;
}

export function PomodoroBar({
  formattedTime,
  durationMinutes,
  isRunning,
  progressRatio,
  showProgress,
  canDecrease,
  canIncrease,
  onDecrease,
  onIncrease,
  onToggleRun,
  onReset,
}: PomodoroBarProps) {
  const clampedPct = Math.max(0, Math.min(100, Math.round(progressRatio * 10000) / 100));

  return (
    <footer
      aria-label="Thanh Pomodoro Focus"
      data-testid="pomodoro-bar"
      className="relative flex shrink-0 items-center justify-between gap-2 border-t border-white/12 bg-black/30 px-3.5 py-2.5"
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

      <div className="flex min-w-0 items-center gap-2">
        <Timer
          className="h-4 w-4 shrink-0 text-[var(--accent)]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span
          data-testid="pomodoro-clock"
          className="tabular-nums text-base font-semibold tracking-tight text-white"
        >
          {formattedTime}
        </span>

        <div className="flex items-center gap-1 pl-1">
          <button
            type="button"
            disabled={!canDecrease}
            onClick={onDecrease}
            aria-label="Giảm 5 phút Focus"
            title={`Giảm 5 phút (${durationMinutes} phút)`}
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/15 bg-white/[0.05] text-white transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-35 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10"
          >
            <Minus className="h-3 w-3" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            disabled={!canIncrease}
            onClick={onIncrease}
            aria-label="Tăng 5 phút Focus"
            title={`Tăng 5 phút (${durationMinutes} phút)`}
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/15 bg-white/[0.05] text-white transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-35 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10"
          >
            <Plus className="h-3 w-3" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onReset}
          aria-label="Đặt lại đồng hồ Focus"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2 text-xs font-medium text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
          <span>Đặt lại</span>
        </button>

        <button
          type="button"
          onClick={onToggleRun}
          className="inline-flex h-7 items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] transition-[transform,opacity] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-90"
        >
          {isRunning ? (
            <>
              <Pause className="h-3 w-3" strokeWidth={2} />
              <span>Tạm dừng</span>
            </>
          ) : (
            <>
              <Play className="h-3 w-3" strokeWidth={2} />
              <span>Focus</span>
            </>
          )}
        </button>
      </div>
    </footer>
  );
}
