'use client';

import { useDocumentVisible } from '@/hooks/useDocumentVisible';
import type { AmbientEffectId } from '@/lib/schemas/dashboard';

export interface AmbientEffectLayerProps {
  effect: AmbientEffectId;
  active: boolean;
  batterySaver: boolean;
  hiddenForFocus?: boolean;
}

const STARLIGHT_DOTS: ReadonlyArray<{
  left: string;
  top: string;
  sizeClass: string;
  delay: string;
  duration: string;
}> = [
  { left: '8%', top: '7%', sizeClass: 'h-1 w-1', delay: '0s', duration: '3.4s' },
  { left: '19%', top: '14%', sizeClass: 'h-0.5 w-0.5', delay: '0.7s', duration: '2.9s' },
  { left: '29%', top: '6%', sizeClass: 'h-1 w-1', delay: '1.4s', duration: '3.8s' },
  { left: '41%', top: '18%', sizeClass: 'h-0.5 w-0.5', delay: '0.3s', duration: '3.1s' },
  { left: '53%', top: '9%', sizeClass: 'h-1 w-1', delay: '2.1s', duration: '4.1s' },
  { left: '66%', top: '13%', sizeClass: 'h-0.5 w-0.5', delay: '1.1s', duration: '3.2s' },
  { left: '78%', top: '7%', sizeClass: 'h-1 w-1', delay: '0.5s', duration: '3.6s' },
  { left: '89%', top: '16%', sizeClass: 'h-0.5 w-0.5', delay: '1.8s', duration: '2.8s' },
  { left: '14%', top: '27%', sizeClass: 'h-0.5 w-0.5', delay: '2.4s', duration: '3.5s' },
  { left: '47%', top: '29%', sizeClass: 'h-0.5 w-0.5', delay: '0.9s', duration: '4.0s' },
  { left: '72%', top: '25%', sizeClass: 'h-1 w-1', delay: '1.6s', duration: '3.3s' },
  { left: '92%', top: '31%', sizeClass: 'h-0.5 w-0.5', delay: '2.7s', duration: '3.7s' },
];

const EDGE_PETALS: ReadonlyArray<{
  left: string;
  delay: string;
  duration: string;
}> = [
  { left: '3%', delay: '0s', duration: '9.5s' },
  { left: '7%', delay: '3.2s', duration: '11s' },
  { left: '11%', delay: '6.1s', duration: '10.2s' },
  { left: '86%', delay: '1.4s', duration: '9.8s' },
  { left: '90%', delay: '4.6s', duration: '11.4s' },
  { left: '94%', delay: '7.3s', duration: '10.5s' },
  { left: '5%', delay: '8.2s', duration: '12s' },
];

const FIREFLY_DOTS: ReadonlyArray<{
  left: string;
  top: string;
  sizeClass: string;
  delay: string;
  duration: string;
}> = [
  { left: '10%', top: '18%', sizeClass: 'h-1.5 w-1.5', delay: '0s', duration: '6.4s' },
  { left: '22%', top: '62%', sizeClass: 'h-1 w-1', delay: '1.1s', duration: '7.2s' },
  { left: '34%', top: '34%', sizeClass: 'h-1.5 w-1.5', delay: '2.3s', duration: '5.8s' },
  { left: '46%', top: '76%', sizeClass: 'h-1 w-1', delay: '0.6s', duration: '6.9s' },
  { left: '58%', top: '24%', sizeClass: 'h-1.5 w-1.5', delay: '1.8s', duration: '7.5s' },
  { left: '68%', top: '52%', sizeClass: 'h-1 w-1', delay: '3.0s', duration: '6.1s' },
  { left: '78%', top: '16%', sizeClass: 'h-1.5 w-1.5', delay: '0.9s', duration: '6.7s' },
  { left: '86%', top: '68%', sizeClass: 'h-1 w-1', delay: '2.6s', duration: '7.8s' },
  { left: '16%', top: '82%', sizeClass: 'h-1 w-1', delay: '1.4s', duration: '6.3s' },
  { left: '52%', top: '44%', sizeClass: 'h-1 w-1', delay: '3.5s', duration: '5.9s' },
  { left: '74%', top: '38%', sizeClass: 'h-1.5 w-1.5', delay: '2.1s', duration: '7.1s' },
  { left: '91%', top: '28%', sizeClass: 'h-1 w-1', delay: '0.4s', duration: '6.6s' },
];

export function AmbientEffectLayer({
  effect,
  active,
  batterySaver,
  hiddenForFocus = false,
}: AmbientEffectLayerProps) {
  const isTabVisible = useDocumentVisible();

  if (effect === 'none') {
    return null;
  }

  const isPaused = !active || batterySaver || !isTabVisible || hiddenForFocus;

  return (
    <div
      aria-hidden="true"
      data-testid="ambient-effect-layer"
      data-effect={effect}
      data-paused={isPaused ? 'true' : 'false'}
      data-hidden-focus={hiddenForFocus ? 'true' : 'false'}
      className={`pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-2xl select-none transition-opacity duration-300 ${
        hiddenForFocus ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {effect === 'starlight'
        ? STARLIGHT_DOTS.map((star, index) => (
            <span
              key={index}
              className={`hud-ambient-star absolute rounded-full bg-white/80 ${star.sizeClass}`}
              style={{
                left: star.left,
                top: star.top,
                animationDelay: star.delay,
                animationDuration: star.duration,
              }}
            />
          ))
        : null}

      {effect === 'petals'
        ? EDGE_PETALS.map((petal, index) => (
            <svg
              key={index}
              viewBox="0 0 12 12"
              fill="none"
              className="hud-ambient-petal absolute top-[-12px] h-2.5 w-2.5"
              style={{
                left: petal.left,
                animationDelay: petal.delay,
                animationDuration: petal.duration,
              }}
            >
              <path
                d="M6 1C8.8 2.6 10.2 5.4 8.8 8.4 7.7 10.6 4.7 11.2 3.1 9.4 1.6 7.7 2.2 4.1 6 1Z"
                fill="rgba(251, 207, 232, 0.62)"
              />
            </svg>
          ))
        : null}

      {effect === 'fireflies'
        ? FIREFLY_DOTS.map((fly, index) => (
            <span
              key={index}
              className={`hud-ambient-firefly absolute rounded-full bg-[#F5C24E]/80 ${fly.sizeClass}`}
              style={{
                left: fly.left,
                top: fly.top,
                animationDelay: fly.delay,
                animationDuration: fly.duration,
              }}
            />
          ))
        : null}

      {effect === 'shimmer' ? (
        <div className="hud-ambient-shimmer absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/[0.08] to-transparent" />
      ) : null}
    </div>
  );
}
