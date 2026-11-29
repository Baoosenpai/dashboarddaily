'use client';

import type {
  CustomFramePlacement,
  HudFrameId,
} from '@/lib/schemas/dashboard';
import { isSafeRasterDataUrl } from '@/lib/security/validators';
import {
  CatFrameOverlay,
  type CatFrameVariant,
} from '@/components/hud/frames/CatFrameOverlay';
import {
  VectorFrameOverlay,
  type VectorFrameVariant,
} from '@/components/hud/frames/VectorFrameOverlay';

export interface HudFrameOverlayProps {
  frameId: HudFrameId;
  customFrameDataUrl: string | null;
  customFramePlacement: CustomFramePlacement;
}

const CAT_VARIANTS: ReadonlySet<HudFrameId> = new Set([
  'cat-bsh',
  'cat-tabby',
  'cat-duo',
]);

const VECTOR_VARIANTS: ReadonlySet<HudFrameId> = new Set([
  'silver-rose',
  'cyber-hud',
  'sakura-dusk',
]);

export function HudFrameOverlay({
  frameId,
  customFrameDataUrl,
  customFramePlacement,
}: HudFrameOverlayProps) {
  if (frameId === 'none') {
    return null;
  }

  const validCustomUrl =
    frameId === 'custom' &&
    customFrameDataUrl &&
    isSafeRasterDataUrl(customFrameDataUrl)
      ? customFrameDataUrl
      : null;

  if (frameId === 'custom' && !validCustomUrl) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="hud-frame-overlay"
      data-frame-id={frameId}
      className="pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
    >
      {CAT_VARIANTS.has(frameId) ? (
        <CatFrameOverlay variant={frameId as CatFrameVariant} />
      ) : null}

      {VECTOR_VARIANTS.has(frameId) ? (
        <VectorFrameOverlay variant={frameId as VectorFrameVariant} />
      ) : null}

      {validCustomUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          data-testid="custom-frame-image"
          data-placement={customFramePlacement}
          src={validCustomUrl}
          alt=""
          draggable={false}
          decoding="async"
          className={
            customFramePlacement === 'topOverlay'
              ? 'pointer-events-none absolute top-0 left-1/2 max-w-[240px] -translate-x-1/2 translate-y-[calc(-100%+16px)] object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]'
              : customFramePlacement === 'bottomOverlay'
                ? 'pointer-events-none absolute bottom-0 left-1/2 max-w-[240px] -translate-x-1/2 translate-y-[calc(100%-14px)] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]'
                : 'pointer-events-none absolute inset-0 h-full w-full rounded-2xl object-fill'
          }
        />
      ) : null}
    </div>
  );
}
