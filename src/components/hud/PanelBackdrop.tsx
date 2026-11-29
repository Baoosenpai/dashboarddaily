'use client';

import { useState } from 'react';
import type { AppearanceBgMode } from '@/lib/schemas/dashboard';
import { isSafeRasterDataUrl } from '@/lib/security/validators';

export interface PanelBackdropProps {
  bgMode: AppearanceBgMode;
  wallpaperUrl: string | null;
  isEmbed?: boolean;
}

const DEFAULT_WALLPAPER_URL = '/wallpaper-sunset.svg';

function WallpaperImageLayer({ resolvedUrl }: { resolvedUrl: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const src =
    resolvedUrl !== DEFAULT_WALLPAPER_URL && failedUrl === resolvedUrl
      ? DEFAULT_WALLPAPER_URL
      : resolvedUrl;

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      data-testid="backdrop-wallpaper-image"
      src={src}
      alt=""
      draggable={false}
      decoding="async"
      onError={() => {
        if (src !== DEFAULT_WALLPAPER_URL) {
          setFailedUrl(src);
        }
      }}
      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
    />
  );
}

export function PanelBackdrop({
  bgMode,
  wallpaperUrl,
  isEmbed = false,
}: PanelBackdropProps) {
  const safeCustomUrl =
    wallpaperUrl && isSafeRasterDataUrl(wallpaperUrl) ? wallpaperUrl : null;
  const resolvedWallpaper = safeCustomUrl ?? DEFAULT_WALLPAPER_URL;

  return (
    <div
      aria-hidden="true"
      data-testid="backdrop-stage"
      data-bg-mode={bgMode}
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden select-none ${
        isEmbed ? 'rounded-none' : 'rounded-2xl'
      }`}
    >
      {bgMode === 'wallpaper' ? (
        <>
          <WallpaperImageLayer
            key={resolvedWallpaper}
            resolvedUrl={resolvedWallpaper}
          />
          <div
            data-testid="wallpaper-scrim-layer"
            className="absolute inset-0"
            style={{
              backgroundColor: 'rgba(9, 9, 11, var(--wallpaper-scrim, 0.42))',
            }}
          />
        </>
      ) : null}

      {bgMode === 'acrylic' ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: '#0c0d11',
            backgroundImage:
              'radial-gradient(320px circle at 88% 92%, var(--accent-soft), transparent 72%)',
          }}
        />
      ) : null}

      {bgMode === 'midnight' ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: '#050912',
            backgroundImage:
              'radial-gradient(300px circle at 85% 90%, rgba(56, 189, 248, 0.12), transparent 70%), linear-gradient(155deg, #050912 0%, #0a1426 55%, #070d19 100%)',
          }}
        />
      ) : null}
    </div>
  );
}
