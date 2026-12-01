'use client';

import { memo } from 'react';
import { useOptionalMusicProgress } from '@/components/hud/MusicPlayerProvider';

function formatTrackTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface MusicProgressBarProps {
  variant: 'widget' | 'mini';
}

export const MusicProgressBar = memo(function MusicProgressBar({
  variant,
}: MusicProgressBarProps) {
  const progress = useOptionalMusicProgress();
  const currentTimeSec = progress?.currentTimeSec ?? 0;
  const durationSec = progress?.durationSec ?? 0;

  const progressPct =
    durationSec > 0
      ? Math.min(100, Math.max(0, Math.round((currentTimeSec / durationSec) * 100)))
      : 0;

  if (variant === 'mini') {
    return (
      <div
        data-testid="focus-mini-progress-bar"
        className="h-[3px] w-full overflow-hidden rounded-full bg-white/12"
      >
        <div
          data-testid="focus-mini-progress-fill"
          className="h-full bg-[var(--accent)] transition-[width] duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    );
  }

  return (
    <div data-testid="yt-progress-bar" className="space-y-1">
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          data-testid="yt-progress-fill"
          className="h-full bg-[var(--accent)] transition-[width] duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)] tabular-nums">
        <span>{formatTrackTime(currentTimeSec)}</span>
        <span>{durationSec > 0 ? formatTrackTime(durationSec) : '--:--'}</span>
      </div>
    </div>
  );
});
