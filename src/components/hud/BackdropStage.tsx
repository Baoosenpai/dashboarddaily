'use client';

import { useState } from 'react';
import type { AppearanceBgMode } from '@/lib/schemas/dashboard';
import { isSafeRasterDataUrl } from '@/lib/security/validators';

export interface BackdropStageProps {
  bgMode: AppearanceBgMode;
  wallpaperUrl: string | null;
}

const DEFAULT_WALLPAPER_URL = '/wallpaper-sunset.svg';

export function BackdropStage({ bgMode, wallpaperUrl }: BackdropStageProps) {
  const [failedWallpaperUrl, setFailedWallpaperUrl] = useState<string | null>(
    null,
  );
  const safeCustomWallpaper =
    wallpaperUrl && isSafeRasterDataUrl(wallpaperUrl) ? wallpaperUrl : null;
  const resolvedWallpaper =
    safeCustomWallpaper && safeCustomWallpaper !== failedWallpaperUrl
      ? safeCustomWallpaper
      : DEFAULT_WALLPAPER_URL;

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="backdrop-stage"
        data-bg-mode={bgMode}
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        {bgMode === 'wallpaper' ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              data-testid="backdrop-wallpaper-image"
              src={resolvedWallpaper}
              alt=""
              draggable={false}
              decoding="async"
              onError={() => {
                if (wallpaperUrl && wallpaperUrl === resolvedWallpaper) {
                  setFailedWallpaperUrl(wallpaperUrl);
                }
              }}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0"
              style={{ backgroundColor: 'rgba(9, 9, 11, 0.28)' }}
            />
          </>
        ) : null}

        {bgMode === 'acrylic' ? (
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: '#09090b',
              backgroundImage:
                'radial-gradient(640px circle at 88% 92%, var(--accent-soft), transparent 72%)',
            }}
          />
        ) : null}

        {bgMode === 'midnight' ? (
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: '#050912',
              backgroundImage:
                'radial-gradient(620px circle at 85% 90%, rgba(56, 189, 248, 0.10), transparent 70%), linear-gradient(155deg, #050912 0%, #0a1426 55%, #070d19 100%)',
            }}
          />
        ) : null}
      </div>

      <div
        aria-label="Phím tắt"
        className="pointer-events-none fixed bottom-4 left-4 z-30 hidden items-center gap-1.5 text-xs text-white/65 sm:flex"
      >
        <kbd className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white/85">
          Alt + D
        </kbd>
        <span>đóng/mở nhanh</span>
      </div>
    </>
  );
}
