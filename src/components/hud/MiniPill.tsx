'use client';

import { memo } from 'react';
import { ChevronUp } from 'lucide-react';
import { useOptionalPomodoroTick } from '@/components/hud/PomodoroProvider';

export interface MiniPillProps {
  panelOpen: boolean;
  temperatureText: string;
  fuelText: string;
  tertiaryText: string;
  focusText?: string | null;
  isFocusRunning?: boolean;
  onTogglePanel: () => void;
}

function MiniPillFocusBadge({ fallbackText }: { fallbackText?: string | null }) {
  const tick = useOptionalPomodoroTick();
  const displayText = fallbackText ?? tick?.formattedTime;
  if (!displayText) return null;

  return (
    <>
      <span className="text-white/35" aria-hidden="true">
        ·
      </span>
      <span
        data-testid="mini-pill-focus"
        className="tabular-nums inline-flex shrink-0 items-center gap-1.5 font-semibold text-[var(--accent)]"
      >
        <span
          data-testid="mini-pill-focus-dot"
          aria-hidden="true"
          className="hud-focus-dot h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
        />
        <span>{displayText}</span>
      </span>
    </>
  );
}

export const MiniPill = memo(function MiniPill({
  panelOpen,
  temperatureText,
  fuelText,
  tertiaryText,
  focusText,
  isFocusRunning = false,
  onTogglePanel,
}: MiniPillProps) {
  const showFocus = Boolean(focusText) || isFocusRunning;

  return (
    <button
      type="button"
      data-testid="mini-pill"
      aria-expanded={panelOpen}
      aria-controls="corner-hud-panel"
      onClick={onTogglePanel}
      style={{ fontFamily: 'var(--hud-font)' }}
      className="glass-pill hud-motion fixed right-3 bottom-3 z-40 inline-flex max-w-[calc(100vw-24px)] items-center gap-2 rounded-full px-3.5 py-2 text-xs text-white transition-[transform,border-color] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] sm:right-5 sm:bottom-4 [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)]"
    >
      <span className="tabular-nums truncate font-medium">
        {temperatureText}
        <span className="mx-1.5 text-white/35" aria-hidden="true">
          ·
        </span>
        {fuelText}
        <span className="mx-1.5 text-white/35" aria-hidden="true">
          ·
        </span>
        {tertiaryText}
      </span>

      {showFocus ? <MiniPillFocusBadge fallbackText={focusText} /> : null}

      <ChevronUp
        className={`hud-motion h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform duration-[200ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          panelOpen ? 'rotate-180' : ''
        }`}
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </button>
  );
});
