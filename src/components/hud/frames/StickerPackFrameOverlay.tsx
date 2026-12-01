'use client';

import { useState } from 'react';
import type { HudFrameId } from '@/lib/schemas/dashboard';

export type StickerPackVariant = Extract<
  HudFrameId,
  'meo-8-be' | 'onepiece' | 'spiderman'
>;

interface StickerSpec {
  id: string;
  src: string;
  width: number;
  height: number;
  sideOnly?: boolean;
  desktopClassName: string;
  embedClassName: string;
}

interface StickerPackConfig {
  borderAccentClass?: string;
  stickers: readonly StickerSpec[];
}

const STICKER_PACK_CONFIGS: Record<StickerPackVariant, StickerPackConfig> = {
  'meo-8-be': {
    stickers: [
      {
        id: '01',
        src: '/frames/meo-8-be/01_top_center_hero.png',
        width: 460,
        height: 214,
        desktopClassName:
          'z-20 top-0 left-1/2 -translate-x-1/2 -translate-y-[calc(100%-6px)] w-[176px] min-[560px]:w-[222px] h-auto',
        embedClassName:
          'z-20 top-[2px] left-1/2 -translate-x-1/2 h-[68px] w-auto',
      },
      {
        id: '02',
        src: '/frames/meo-8-be/02_top_left_paw_dangle.png',
        width: 240,
        height: 260,
        desktopClassName:
          'z-20 top-0 left-[-8px] min-[560px]:left-[-16px] -translate-y-[calc(100%-16px)] w-[72px] min-[560px]:w-[96px] h-auto -rotate-[6deg]',
        embedClassName: 'z-20 top-[2px] left-2 h-[66px] w-auto -rotate-[6deg]',
      },
      {
        id: '03',
        src: '/frames/meo-8-be/03_top_right_big_eyes.png',
        width: 240,
        height: 301,
        desktopClassName:
          'z-20 top-0 right-[-2px] min-[560px]:right-[-8px] -translate-y-[calc(100%-8px)] w-[66px] min-[560px]:w-[84px] h-auto rotate-[5deg]',
        embedClassName: 'z-20 top-[2px] right-2 h-[68px] w-auto rotate-[5deg]',
      },
      {
        id: '04',
        src: '/frames/meo-8-be/04_right_belly_up.png',
        width: 220,
        height: 412,
        sideOnly: true,
        desktopClassName:
          'hidden min-[560px]:block z-0 top-[108px] right-[-70px] w-[94px] h-auto rotate-[8deg]',
        embedClassName: 'hidden',
      },
      {
        id: '05',
        src: '/frames/meo-8-be/05_left_sleep_tabby.png',
        width: 230,
        height: 298,
        sideOnly: true,
        desktopClassName:
          'hidden min-[560px]:block z-0 top-[132px] left-[-76px] w-[104px] h-auto -rotate-[6deg]',
        embedClassName: 'hidden',
      },
      {
        id: '06',
        src: '/frames/meo-8-be/06_left_lower_santa.png',
        width: 260,
        height: 307,
        sideOnly: true,
        desktopClassName:
          'hidden min-[560px]:block z-0 top-[378px] left-[-72px] w-[96px] h-auto -rotate-[10deg]',
        embedClassName: 'hidden',
      },
      {
        id: '07',
        src: '/frames/meo-8-be/07_bot_left_sit_tabby.png',
        width: 280,
        height: 451,
        desktopClassName:
          'max-[559px]:z-20 max-[559px]:bottom-[2px] max-[559px]:left-2 max-[559px]:h-[54px] max-[559px]:w-auto min-[560px]:z-0 min-[560px]:bottom-[-18px] min-[560px]:left-[-56px] min-[560px]:w-[94px] min-[560px]:h-auto -rotate-[4deg]',
        embedClassName:
          'z-20 bottom-[2px] left-2 h-[64px] w-auto -rotate-[4deg]',
      },
      {
        id: '08',
        src: '/frames/meo-8-be/08_bot_right_stretch.png',
        width: 300,
        height: 166,
        desktopClassName:
          'max-[559px]:z-20 max-[559px]:bottom-[2px] max-[559px]:right-2 max-[559px]:h-[50px] max-[559px]:w-auto min-[560px]:z-0 min-[560px]:bottom-[-24px] min-[560px]:right-[-24px] min-[560px]:w-[168px] min-[560px]:h-auto rotate-[2deg]',
        embedClassName:
          'z-20 bottom-[2px] right-2 h-[62px] w-auto rotate-[2deg]',
      },
    ],
  },

  onepiece: {
    borderAccentClass: 'border-amber-300/40',
    stickers: [
      {
        id: '01',
        src: '/frames/onepiece/01_top_chopper_sleep.png',
        width: 340,
        height: 258,
        desktopClassName:
          'z-20 top-0 left-1/2 -translate-x-1/2 -translate-y-[calc(100%-8px)] w-[156px] min-[560px]:w-[196px] h-auto',
        embedClassName:
          'z-20 top-[2px] left-1/2 -translate-x-1/2 h-[68px] w-auto',
      },
      {
        id: '02',
        src: '/frames/onepiece/02_top_left_luffy_chibi.png',
        width: 220,
        height: 146,
        desktopClassName:
          'z-20 top-0 left-[-6px] min-[560px]:left-[-12px] -translate-y-[calc(100%-8px)] w-[82px] min-[560px]:w-[102px] h-auto -rotate-[6deg]',
        embedClassName: 'z-20 top-[4px] left-2 h-[60px] w-auto -rotate-[6deg]',
      },
      {
        id: '03',
        src: '/frames/onepiece/03_top_right_merry_head.png',
        width: 210,
        height: 152,
        desktopClassName:
          'z-20 top-0 right-[-4px] min-[560px]:right-[-10px] -translate-y-[calc(100%-8px)] w-[76px] min-[560px]:w-[92px] h-auto rotate-[6deg]',
        embedClassName: 'z-20 top-[4px] right-2 h-[60px] w-auto rotate-[6deg]',
      },
      {
        id: '04',
        src: '/frames/onepiece/04_right_asce.png',
        width: 96,
        height: 273,
        sideOnly: true,
        desktopClassName:
          'hidden min-[560px]:block z-0 top-[118px] right-[-52px] w-[68px] h-auto',
        embedClassName: 'hidden',
      },
      {
        id: '05',
        src: '/frames/onepiece/05_left_chopper_manga.png',
        width: 210,
        height: 222,
        sideOnly: true,
        desktopClassName:
          'hidden min-[560px]:block z-0 top-[148px] left-[-74px] w-[98px] h-auto -rotate-[8deg]',
        embedClassName: 'hidden',
      },
      {
        id: '06',
        src: '/frames/onepiece/06_bot_left_jolly_roger.png',
        width: 200,
        height: 200,
        desktopClassName:
          'z-20 max-[559px]:bottom-[2px] max-[559px]:left-2 max-[559px]:h-[52px] max-[559px]:w-auto min-[560px]:bottom-[-28px] min-[560px]:left-[-54px] min-[560px]:w-[92px] min-[560px]:h-auto',
        embedClassName: 'z-20 bottom-[2px] left-2 h-[62px] w-auto',
      },
      {
        id: '07',
        src: '/frames/onepiece/07_bot_right_going_merry.png',
        width: 240,
        height: 241,
        desktopClassName:
          'z-20 max-[559px]:bottom-[2px] max-[559px]:right-2 max-[559px]:h-[54px] max-[559px]:w-auto min-[560px]:bottom-[-28px] min-[560px]:right-[-60px] min-[560px]:w-[112px] min-[560px]:h-auto',
        embedClassName: 'z-20 bottom-[2px] right-2 h-[64px] w-auto',
      },
    ],
  },

  spiderman: {
    borderAccentClass: 'border-red-400/40',
    stickers: [
      {
        id: '01',
        src: '/frames/spiderman/01_top_center_spidey_headphones.png',
        width: 280,
        height: 323,
        desktopClassName:
          'z-20 top-0 left-1/2 -translate-x-1/2 -translate-y-[calc(100%-10px)] w-[132px] min-[560px]:w-[176px] h-auto',
        embedClassName:
          'z-20 top-[2px] left-1/2 -translate-x-1/2 h-[68px] w-auto',
      },
      {
        id: '02',
        src: '/frames/spiderman/02_top_left_black_cap.png',
        width: 200,
        height: 199,
        desktopClassName:
          'z-20 top-0 left-[-6px] min-[560px]:left-[-14px] -translate-y-[calc(100%-10px)] w-[74px] min-[560px]:w-[96px] h-auto -rotate-[7deg]',
        embedClassName: 'z-20 top-[4px] left-2 h-[64px] w-auto -rotate-[7deg]',
      },
      {
        id: '03',
        src: '/frames/spiderman/03_right_friendly_note.png',
        width: 210,
        height: 182,
        sideOnly: true,
        desktopClassName:
          'hidden min-[560px]:block z-0 top-[124px] right-[-76px] w-[112px] h-auto rotate-[5deg]',
        embedClassName: 'hidden',
      },
      {
        id: '04',
        src: '/frames/spiderman/04_left_filmstrip.png',
        width: 132,
        height: 198,
        sideOnly: true,
        desktopClassName:
          'hidden min-[560px]:block z-0 top-[148px] left-[-68px] w-[92px] h-auto -rotate-[5deg]',
        embedClassName: 'hidden',
      },
      {
        id: '05',
        src: '/frames/spiderman/05_bot_right_cd_disc.png',
        width: 163,
        height: 163,
        desktopClassName:
          'z-20 max-[559px]:bottom-[2px] max-[559px]:right-2 max-[559px]:h-[52px] max-[559px]:w-auto min-[560px]:bottom-[-28px] min-[560px]:right-[-52px] min-[560px]:w-[98px] min-[560px]:h-auto',
        embedClassName: 'z-20 bottom-[2px] right-2 h-[62px] w-auto',
      },
      {
        id: '06',
        src: '/frames/spiderman/06_bot_left_swing_comic.png',
        width: 134,
        height: 138,
        desktopClassName:
          'z-20 max-[559px]:bottom-[2px] max-[559px]:left-2 max-[559px]:h-[52px] max-[559px]:w-auto min-[560px]:bottom-[-28px] min-[560px]:left-[-54px] min-[560px]:w-[98px] min-[560px]:h-auto',
        embedClassName: 'z-20 bottom-[2px] left-2 h-[62px] w-auto',
      },
    ],
  },
};

function StickerImage({
  variant,
  spec,
  isEmbed,
}: {
  variant: StickerPackVariant;
  spec: StickerSpec;
  isEmbed: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return null;
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      data-testid={`${variant}-${spec.id}`}
      src={spec.src}
      alt=""
      width={spec.width}
      height={spec.height}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className={`pointer-events-none select-none absolute object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)] ${
        isEmbed ? spec.embedClassName : spec.desktopClassName
      }`}
    />
  );
}

export function StickerPackFrameOverlay({
  variant,
  isEmbed = false,
}: {
  variant: StickerPackVariant;
  isEmbed?: boolean;
}) {
  const config = STICKER_PACK_CONFIGS[variant];
  const items = isEmbed
    ? config.stickers.filter((spec) => !spec.sideOnly)
    : config.stickers;

  return (
    <>
      {config.borderAccentClass ? (
        <div
          aria-hidden="true"
          data-testid={`${variant}-border-accent`}
          className={`pointer-events-none select-none absolute inset-0 z-10 border ${
            isEmbed ? 'rounded-none' : 'rounded-2xl'
          } ${config.borderAccentClass}`}
        />
      ) : null}

      {items.map((spec) => (
        <StickerImage
          key={`${variant}-${spec.id}`}
          variant={variant}
          spec={spec}
          isEmbed={isEmbed}
        />
      ))}
    </>
  );
}
