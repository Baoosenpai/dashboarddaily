'use client';

import { useState } from 'react';

interface Meo8BeStickerSpec {
  id: string;
  src: string;
  width: number;
  height: number;
  sideOnly?: boolean;
  desktopClassName: string;
  embedClassName: string;
}

const MEO_8_BE_STICKERS: readonly Meo8BeStickerSpec[] = [
  // 3 top-edge cats (z-20, protruding above top rim)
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

  // 3 side peeking cats (z-0 strictly BEHIND z-10 HUD glass shell; hidden on /embed & <560px)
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

  // 2 bottom-edge cats (behind card on >=560px desktop, cleanly inside reserved safe bottom strip on /embed & <560px)
  {
    id: '07',
    src: '/frames/meo-8-be/07_bot_left_sit_tabby.png',
    width: 280,
    height: 451,
    desktopClassName:
      'max-[559px]:z-20 max-[559px]:bottom-[2px] max-[559px]:left-2 max-[559px]:h-[54px] max-[559px]:w-auto min-[560px]:z-0 min-[560px]:bottom-[-18px] min-[560px]:left-[-56px] min-[560px]:w-[94px] min-[560px]:h-auto -rotate-[4deg]',
    embedClassName: 'z-20 bottom-[2px] left-2 h-[64px] w-auto -rotate-[4deg]',
  },
  {
    id: '08',
    src: '/frames/meo-8-be/08_bot_right_stretch.png',
    width: 300,
    height: 166,
    desktopClassName:
      'max-[559px]:z-20 max-[559px]:bottom-[2px] max-[559px]:right-2 max-[559px]:h-[50px] max-[559px]:w-auto min-[560px]:z-0 min-[560px]:bottom-[-24px] min-[560px]:right-[-24px] min-[560px]:w-[168px] min-[560px]:h-auto rotate-[2deg]',
    embedClassName: 'z-20 bottom-[2px] right-2 h-[62px] w-auto rotate-[2deg]',
  },
];

function MeoStickerImage({
  spec,
  isEmbed,
}: {
  spec: Meo8BeStickerSpec;
  isEmbed: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return null;
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      data-testid={`meo-8-be-${spec.id}`}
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

export function Meo8BeFrameOverlay({
  isEmbed = false,
}: {
  isEmbed?: boolean;
}) {
  const items = isEmbed
    ? MEO_8_BE_STICKERS.filter((spec) => !spec.sideOnly)
    : MEO_8_BE_STICKERS;

  return (
    <>
      {items.map((spec) => (
        <MeoStickerImage key={spec.id} spec={spec} isEmbed={isEmbed} />
      ))}
    </>
  );
}
