'use client';

import { useState } from 'react';
import type { HudFrameId } from '@/lib/schemas/dashboard';

export type CatFrameVariant = Extract<
  HudFrameId,
  'cat-bsh' | 'cat-tabby' | 'cat-duo'
>;

interface CatFrameSpec {
  src: string;
  alt: string;
  widthClass: string;
  offsetClass: string;
  embedSizeClass: string;
  embedOffsetClass: string;
  accentStroke: string;
  pawFill: string;
  dualPaws?: boolean;
}

const CAT_FRAME_SPECS: Record<CatFrameVariant, CatFrameSpec> = {
  'cat-bsh': {
    src: '/frames/cat-bsh-top.png',
    alt: 'Khung trang trí Mèo Anh Lông Ngắn',
    widthClass: 'w-[185px]',
    offsetClass: 'left-1/2 -translate-x-1/2 translate-y-[calc(-100%+16px)]',
    embedSizeClass: 'h-[74px] w-auto',
    embedOffsetClass: 'top-[4px] left-1/2 -translate-x-1/2',
    accentStroke: 'rgba(212, 212, 216, 0.5)',
    pawFill: 'rgba(251, 191, 36, 0.45)',
  },
  'cat-tabby': {
    src: '/frames/cat-tabby-top.png',
    alt: 'Khung trang trí Mèo Ta mướp',
    widthClass: 'w-[185px]',
    offsetClass: 'left-1/2 -translate-x-1/2 translate-y-[calc(-100%+14px)]',
    embedSizeClass: 'h-[64px] w-auto',
    embedOffsetClass: 'top-[4px] left-1/2 -translate-x-1/2',
    accentStroke: 'rgba(251, 191, 36, 0.45)',
    pawFill: 'rgba(244, 244, 245, 0.4)',
  },
  'cat-duo': {
    src: '/frames/cat-duo-top.png',
    alt: 'Khung trang trí 2 bé mèo béo',
    widthClass: 'w-[215px]',
    offsetClass: 'left-1/2 -translate-x-1/2 translate-y-[calc(-100%+16px)]',
    embedSizeClass: 'h-[76px] w-auto',
    embedOffsetClass: 'top-[2px] left-1/2 -translate-x-1/2',
    accentStroke: 'rgba(251, 191, 36, 0.52)',
    pawFill: 'rgba(251, 191, 36, 0.48)',
    dualPaws: true,
  },
};

function PawMarkSvg({
  color,
  className,
}: {
  color: string;
  className: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="7" cy="8.5" r="1.7" fill={color} />
      <circle cx="10.6" cy="6.6" r="1.7" fill={color} />
      <circle cx="14.4" cy="6.6" r="1.7" fill={color} />
      <circle cx="17.8" cy="8.8" r="1.6" fill={color} />
      <path
        d="M8.4 13.6c.7-1.6 2-2.4 3.6-2.4s2.9.8 3.6 2.4c.6 1.5-.1 3.4-1.6 3.7-.9.2-1.4-.3-2-.3s-1.1.5-2 .3c-1.5-.3-2.2-2.2-1.6-3.7Z"
        fill={color}
      />
    </svg>
  );
}

function CatSvgFallback({
  variant,
  stroke,
}: {
  variant: CatFrameVariant;
  stroke: string;
}) {
  return (
    <svg
      data-testid="cat-frame-fallback"
      viewBox="0 0 180 42"
      fill="none"
      aria-hidden="true"
      className="h-auto w-[148px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)]"
    >
      <path
        d={
          variant === 'cat-duo'
            ? 'M22 36V18l11-11 10 9h14l10-9 11 11v18M102 36V19l10-10 9 8h13l9-8 10 10v17'
            : 'M48 38V17l13-12 12 10h34l12-10 13 12v21'
        }
        fill="rgba(24, 24, 27, 0.92)"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CatPhotoTopper({
  variant,
  spec,
  isEmbed,
}: {
  variant: CatFrameVariant;
  spec: CatFrameSpec;
  isEmbed: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`pointer-events-none absolute flex justify-center ${
        isEmbed ? spec.embedOffsetClass : `top-0 ${spec.offsetClass}`
      }`}
    >
      {imgFailed ? (
        <CatSvgFallback variant={variant} stroke={spec.accentStroke} />
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          data-testid={`cat-frame-image-${variant}`}
          src={spec.src}
          alt={spec.alt}
          draggable={false}
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`${
            isEmbed ? spec.embedSizeClass : `${spec.widthClass} h-auto`
          } select-none object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)]`}
        />
      )}
    </div>
  );
}

export function CatFrameOverlay({
  variant,
  isEmbed = false,
}: {
  variant: CatFrameVariant;
  isEmbed?: boolean;
}) {
  const spec = CAT_FRAME_SPECS[variant];
  const tlRadius = isEmbed ? 'rounded-none' : 'rounded-tl-2xl';
  const trRadius = isEmbed ? 'rounded-none' : 'rounded-tr-2xl';
  const blRadius = isEmbed ? 'rounded-none' : 'rounded-bl-2xl';
  const brRadius = isEmbed ? 'rounded-none' : 'rounded-br-2xl';

  return (
    <>
      <CatPhotoTopper
        key={variant}
        variant={variant}
        spec={spec}
        isEmbed={isEmbed}
      />

      {/* Crisp metallic/amber corner accents */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 h-5 w-5 ${tlRadius} border-t border-l`}
        style={{ borderColor: spec.accentStroke }}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 right-0 h-5 w-5 ${trRadius} border-t border-r`}
        style={{ borderColor: spec.accentStroke }}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 h-5 w-5 ${blRadius} border-b border-l`}
        style={{ borderColor: spec.accentStroke }}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-0 bottom-0 h-5 w-5 ${brRadius} border-r border-b`}
        style={{ borderColor: spec.accentStroke }}
      />

      {/* Bottom corner paw accents */}
      <PawMarkSvg
        color={spec.pawFill}
        className="pointer-events-none absolute bottom-1.5 left-2 h-4 w-4 -rotate-12"
      />
      {spec.dualPaws ? (
        <PawMarkSvg
          color={spec.pawFill}
          className="pointer-events-none absolute bottom-2.5 left-6 h-3.5 w-3.5 rotate-6 opacity-80"
        />
      ) : null}
      <PawMarkSvg
        color={spec.pawFill}
        className="pointer-events-none absolute right-2 bottom-1.5 h-4 w-4 rotate-12"
      />
      {spec.dualPaws ? (
        <PawMarkSvg
          color={spec.pawFill}
          className="pointer-events-none absolute right-6 bottom-2.5 h-3.5 w-3.5 -rotate-6 opacity-80"
        />
      ) : null}
    </>
  );
}
