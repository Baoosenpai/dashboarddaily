'use client';

import type { HudFrameId } from '@/lib/schemas/dashboard';

export type VectorFrameVariant = Extract<
  HudFrameId,
  'silver-rose' | 'cyber-hud' | 'sakura-dusk'
>;

export function VectorFrameOverlay({
  variant,
  isEmbed = false,
}: {
  variant: VectorFrameVariant;
  isEmbed?: boolean;
}) {
  const topOffset = isEmbed ? 'top-0' : '-top-2';
  const bottomOffset = isEmbed ? 'bottom-0' : '-bottom-1';
  const cyberTopOffset = isEmbed ? 'top-0' : '-top-1.5';
  const cyberBottomOffset = isEmbed ? 'bottom-0' : '-bottom-1.5';

  if (variant === 'silver-rose') {
    return (
      <>
        {/* TopCap: silver trailing vines + sculpted blossoms */}
        <svg
          data-testid="vector-frame-silver-rose-top"
          viewBox="0 0 432 52"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
          className={`pointer-events-none absolute ${topOffset} inset-x-0 h-[52px] w-full`}
        >
          <path
            d="M4 34C6 14 14 8 34 8h76M428 34c-2-20-10-26-30-26h-76"
            stroke="rgba(228,228,231,0.58)"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          <path
            d="M16 14c10 0 18 5 26 2M416 14c-10 0-18 5-26 2"
            stroke="rgba(212,212,216,0.42)"
            strokeWidth="1"
            strokeLinecap="round"
          />
          {/* Left silver rose cluster */}
          <g transform="translate(10 4)">
            <circle cx="10" cy="10" r="6.5" fill="rgba(244,244,245,0.18)" stroke="rgba(244,244,245,0.65)" strokeWidth="1" />
            <path d="M7 10a3 3 0 1 1 6 0c0 2-3 3.5-3 3.5S7 12 7 10Z" fill="rgba(255,255,255,0.45)" />
            <circle cx="21" cy="7" r="3.2" fill="rgba(228,228,231,0.3)" />
          </g>
          {/* Right silver rose cluster */}
          <g transform="translate(396 4)">
            <circle cx="16" cy="10" r="6.5" fill="rgba(244,244,245,0.18)" stroke="rgba(244,244,245,0.65)" strokeWidth="1" />
            <path d="M13 10a3 3 0 1 1 6 0c0 2-3 3.5-3 3.5S13 12 13 10Z" fill="rgba(255,255,255,0.45)" />
            <circle cx="5" cy="7" r="3.2" fill="rgba(228,228,231,0.3)" />
          </g>
        </svg>

        {/* BottomCap */}
        <svg
          viewBox="0 0 432 32"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
          className={`pointer-events-none absolute ${bottomOffset} inset-x-0 h-[32px] w-full`}
        >
          <path
            d="M6 10c0 12 8 18 24 18h64M426 10c0 12-8 18-24 18h-64"
            stroke="rgba(228,228,231,0.45)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <circle cx="22" cy="24" r="2.8" fill="rgba(244,244,245,0.4)" />
          <circle cx="410" cy="24" r="2.8" fill="rgba(244,244,245,0.4)" />
        </svg>
      </>
    );
  }

  if (variant === 'cyber-hud') {
    return (
      <>
        {/* TopCap: chamfered technical brackets + tick marks synced with --accent */}
        <svg
          data-testid="vector-frame-cyber-hud-top"
          viewBox="0 0 432 40"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
          className={`pointer-events-none absolute ${cyberTopOffset} inset-x-0 h-[40px] w-full text-[var(--accent)]`}
        >
          <path
            d="M3 28V12L13 3h58M429 28V12L419 3h-58"
            stroke="currentColor"
            strokeOpacity="0.82"
            strokeWidth="1.5"
            strokeLinecap="square"
          />
          <path
            d="M156 3h120"
            stroke="currentColor"
            strokeOpacity="0.32"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <path
            d="M18 8h10M24 8v4M414 8h-10M408 8v4"
            stroke="currentColor"
            strokeOpacity="0.6"
            strokeWidth="1"
          />
        </svg>

        {/* BottomCap */}
        <svg
          viewBox="0 0 432 34"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
          className={`pointer-events-none absolute ${cyberBottomOffset} inset-x-0 h-[34px] w-full text-[var(--accent)]`}
        >
          <path
            d="M3 6v14l10 9h48M429 6v14l-10 9h-48"
            stroke="currentColor"
            strokeOpacity="0.72"
            strokeWidth="1.4"
            strokeLinecap="square"
          />
          <path
            d="M196 29h40"
            stroke="currentColor"
            strokeOpacity="0.48"
            strokeWidth="1.5"
          />
        </svg>
      </>
    );
  }

  // sakura-dusk
  return (
    <>
      {/* TopCap: pastel sakura branch extending softly from top-right */}
      <svg
        data-testid="vector-frame-sakura-dusk-top"
        viewBox="0 0 432 56"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={`pointer-events-none absolute ${topOffset} inset-x-0 h-[56px] w-full`}
      >
        <path
          d="M428 24c-24-12-52-18-88-16-14 1-28 5-40 12"
          stroke="rgba(161, 136, 127, 0.68)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <g fill="rgba(251, 207, 232, 0.78)" stroke="rgba(244, 114, 182, 0.52)" strokeWidth="0.7">
          <circle cx="406" cy="14" r="5" />
          <circle cx="386" cy="11" r="4" />
          <circle cx="352" cy="10" r="4.5" />
          <circle cx="320" cy="15" r="3.3" />
        </g>
        <circle cx="406" cy="14" r="1.4" fill="rgba(251, 113, 133, 0.85)" />
        <circle cx="352" cy="10" r="1.2" fill="rgba(251, 113, 133, 0.85)" />
      </svg>

      {/* BottomCap: subtle matching spray on bottom-left */}
      <svg
        viewBox="0 0 432 42"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={`pointer-events-none absolute ${cyberBottomOffset} inset-x-0 h-[42px] w-full`}
      >
        <path
          d="M4 22c20 10 44 14 74 12"
          stroke="rgba(161, 136, 127, 0.58)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="24" cy="30" r="4.2" fill="rgba(251, 207, 232, 0.7)" />
        <circle cx="48" cy="34" r="3.4" fill="rgba(251, 207, 232, 0.6)" />
        <circle cx="24" cy="30" r="1.2" fill="rgba(251, 113, 133, 0.8)" />
      </svg>
    </>
  );
}
