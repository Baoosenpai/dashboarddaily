'use client';

import { ChevronUp } from 'lucide-react';

export interface MiniPillProps {
  panelOpen: boolean;
  temperatureText: string;
  fuelText: string;
  tertiaryText: string;
  focusText: string | null;
  onTogglePanel: () => void;
}

export function MiniPill({
  panelOpen,
  temperatureText,
  fuelText,
  tertiaryText,
  focusText,
  onTogglePanel,
}: MiniPillProps) {
  return (
    <button
      type="button"
      data-testid="mini-pill"
      aria-expanded={panelOpen}
      aria-controls="corner-hud-panel"
      onClick={onTogglePanel}
      className="glass-surface hud-motion fixed right-3 bottom-3 z-40 inline-flex max-w-[calc(100vw-24px)] items-center gap-2 rounded-full px-3.5 py-2 text-xs text-[#fafafa] shadow-sm transition-transform duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] sm:right-5 sm:bottom-4 [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)]"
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

      {focusText ? (
        <>
          <span className="text-white/35" aria-hidden="true">
            ·
          </span>
          <span
            data-testid="mini-pill-focus"
            className="tabular-nums shrink-0 font-semibold text-[var(--accent)]"
          >
            {focusText}
          </span>
        </>
      ) : null}

      <ChevronUp
        className={`h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-[200ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          panelOpen ? 'rotate-180' : ''
        }`}
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </button>
  );
}
