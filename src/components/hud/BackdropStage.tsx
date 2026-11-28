'use client';

import type { AppearanceBgMode } from '@/lib/schemas/dashboard';

export interface BackdropStageProps {
  bgMode: AppearanceBgMode;
  wallpaperUrl: string | null;
}

export function BackdropStage({ bgMode, wallpaperUrl }: BackdropStageProps) {
  const resolvedWallpaper = wallpaperUrl ?? '/wallpaper-sunset.svg';

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="backdrop-stage"
        data-bg-mode={bgMode}
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      >
        {bgMode === 'wallpaper' ? (
          <>
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{ backgroundImage: `url("${resolvedWallpaper}")` }}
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
              background:
                'linear-gradient(155deg, #050912 0%, #0a1426 55%, #070d19 100%)',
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
