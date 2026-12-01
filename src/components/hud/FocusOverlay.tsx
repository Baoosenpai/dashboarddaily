'use client';

import {
  memo,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  Flame,
  Minus,
  Moon,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { useOptionalMusicQueue } from '@/components/hud/MusicPlayerProvider';
import { MusicProgressBar } from '@/components/hud/MusicProgressBar';
import { useOptionalPomodoroTick } from '@/components/hud/PomodoroProvider';
import { PullCordLamp } from '@/components/hud/PullCordLamp';
import { useDocumentVisible } from '@/hooks/useDocumentVisible';
import type { FocusClockStyle } from '@/lib/schemas/dashboard';

export interface FocusOverlayDeepWorkStatus {
  name: string;
  value: number;
  target?: number;
  unit?: string;
}

export interface FocusOverlayProps {
  phase: 'closed' | 'open' | 'closing';
  clockStyle: FocusClockStyle;
  formattedTime?: string;
  secondsLeft?: number;
  durationMinutes: number;
  isRunning: boolean;
  progressRatio?: number;
  canDecrease: boolean;
  canIncrease: boolean;
  deepWorkStatus: FocusOverlayDeepWorkStatus | null;
  sessionLabel?: string;
  sessionsCompletedToday?: number;
  onSessionLabelChange?: (label: string) => void;
  miniPlayerHidden?: boolean;
  onMiniPlayerHiddenChange?: (hidden: boolean) => void;
  frameTopInsetClass?: string;
  frameBottomInsetClass?: string;
  onClockStyleChange: (style: FocusClockStyle) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onDecrease: () => void;
  onIncrease: () => void;
  onExit: () => void;
}

const CLOCK_STYLE_OPTIONS: ReadonlyArray<{
  id: FocusClockStyle;
  label: string;
}> = [
  { id: 'water', label: '💧 Water' },
  { id: 'dark', label: '🌙 Dark' },
  { id: 'fire', label: '🔥 Fire' },
];

function WaterCupClock({
  formattedTime,
  remainingRatio,
  statusLabel,
}: {
  formattedTime: string;
  remainingRatio: number;
  statusLabel: string;
}) {
  const reactId = useId().replace(/:/g, '');
  const cupClipId = `water-cup-clip-${reactId}`;
  const cupWaterGradId = `water-cup-grad-${reactId}`;
  const cupSheenId = `water-cup-sheen-${reactId}`;

  const clampedRemaining = Math.max(0, Math.min(1, remainingRatio));
  const pct = Math.round(clampedRemaining * 100);

  return (
    <div
      data-testid="focus-clock-water"
      className="relative flex h-[274px] w-[248px] items-center justify-center"
    >
      <svg width="248" height="274" viewBox="0 0 248 274" aria-hidden="true">
        <defs>
          <clipPath id={cupClipId}>
            <path d="M36 42 L188 42 L175 230 Q173 250 152 250 L72 250 Q51 250 49 230 Z" />
          </clipPath>
          <linearGradient id={cupWaterGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#0369A1" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id={cupSheenId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="80%" stopColor="#FFFFFF" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.18" />
          </linearGradient>
        </defs>
        <path
          d="M185 82 C226 82, 232 178, 178 186"
          fill="none"
          stroke="rgba(224,242,254,0.58)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M185 82 C226 82, 232 178, 178 186"
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M36 42 L188 42 L175 230 Q173 250 152 250 L72 250 Q51 250 49 230 Z"
          fill="rgba(12, 34, 62, 0.36)"
        />
        <g clipPath={`url(#${cupClipId})`}>
          <g
            transform={`translate(0, ${(46 + (1 - pct / 100) * 186).toFixed(1)})`}
            style={{ transition: 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          >
            <path
              d="M20 12 Q65 0 112 12 T204 12 L204 230 L20 230 Z"
              fill={`url(#${cupWaterGradId})`}
            />
            <path
              d="M20 14 Q65 24 112 14 T204 14 L204 230 L20 230 Z"
              fill="rgba(186,230,253,0.26)"
            />
            <circle cx="78" cy="70" r="4" fill="rgba(255,255,255,0.45)" />
            <circle cx="136" cy="115" r="3" fill="rgba(255,255,255,0.38)" />
            <circle cx="104" cy="155" r="5" fill="rgba(255,255,255,0.32)" />
          </g>
        </g>
        <path
          d="M36 42 L188 42 L175 230 Q173 250 152 250 L72 250 Q51 250 49 230 Z"
          fill={`url(#${cupSheenId})`}
          stroke="rgba(224,242,254,0.65)"
          strokeWidth="3"
        />
        <ellipse
          cx="112"
          cy="42"
          rx="76"
          ry="12"
          fill="rgba(224,242,254,0.12)"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="2.5"
        />
        <path
          d="M54 68 L62 214"
          stroke="rgba(255,255,255,0.38)"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pr-[26px] pt-[12px]">
        <div className="text-[56px] font-extrabold leading-none tracking-[-0.02em] text-white tabular-nums [text-shadow:0_4px_18px_rgba(4,24,54,0.75)]">
          {formattedTime}
        </div>
        <div className="mt-2 text-[13.5px] font-semibold text-sky-100/90 [text-shadow:0_2px_8px_rgba(4,24,54,0.7)]">
          {statusLabel} · {pct}%
        </div>
      </div>
    </div>
  );
}

function DarkFlipClock({
  formattedTime,
  statusLabel,
  lampOn,
  paused,
  onToggleLamp,
}: {
  formattedTime: string;
  statusLabel: string;
  lampOn: boolean;
  paused: boolean;
  onToggleLamp: () => void;
}) {
  const [mm = '00', ss = '00'] = formattedTime.split(':');

  const cardBackground = lampOn
    ? 'linear-gradient(180deg, #FFF7E4 0%, #FFF7E4 49.5%, #F2E2BE 50.5%, #EAD4A4 100%)'
    : 'linear-gradient(180deg, #161822 0%, #161822 49.5%, #0c0e15 50.5%, #0c0e15 100%)';

  const cardShadow = lampOn
    ? '0 18px 38px rgba(0,0,0,.55), 0 0 32px rgba(255,206,110,.28)'
    : '0 14px 28px rgba(0, 0, 0, 0.55)';

  const digitColor = lampOn ? '#1A140C' : 'rgba(244,240,232,0.72)';
  const hingeColor = lampOn ? '#B8873B' : '#2b2f3d';
  const colonColor = lampOn ? '#FFD875' : 'rgba(244,240,232,0.45)';

  return (
    <div
      data-testid="focus-clock-dark"
      data-lamp-on={lampOn ? 'true' : 'false'}
      className="relative flex flex-col items-center"
    >
      <div className="relative z-10 flex justify-center overflow-hidden">
        <PullCordLamp
          isOn={lampOn}
          onToggle={onToggleLamp}
          paused={paused}
          className="-mt-6 z-20 shrink-0"
        />
      </div>

      <div className="relative z-10 -mt-3 flex flex-col items-center gap-2">
        <div className="flex items-center gap-2.5">
          <div
            data-testid="focus-flip-card-mm"
            className="relative flex h-[126px] w-[118px] items-center justify-center overflow-hidden rounded-xl border transition-[background,box-shadow,border-color] duration-300"
            style={{
              background: cardBackground,
              boxShadow: cardShadow,
              borderColor: lampOn
                ? 'rgba(255, 224, 150, 0.72)'
                : 'rgba(255, 255, 255, 0.12)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-[2px] -translate-y-1/2 transition-colors duration-300"
              style={{ backgroundColor: hingeColor }}
            />
            <span
              key={`mm-${mm}`}
              className="hud-dark-flip-tick tabular-nums relative z-10 text-[66px] font-extrabold leading-none tracking-[-0.03em] transition-colors duration-300"
              style={{ color: digitColor }}
            >
              {mm}
            </span>
          </div>

          <span
            data-testid="focus-flip-colon"
            aria-hidden="true"
            className="text-4xl font-black transition-colors duration-300"
            style={{ color: colonColor }}
          >
            :
          </span>

          <div
            data-testid="focus-flip-card-ss"
            className="relative flex h-[126px] w-[118px] items-center justify-center overflow-hidden rounded-xl border transition-[background,box-shadow,border-color] duration-300"
            style={{
              background: cardBackground,
              boxShadow: cardShadow,
              borderColor: lampOn
                ? 'rgba(255, 224, 150, 0.72)'
                : 'rgba(255, 255, 255, 0.12)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-[2px] -translate-y-1/2 transition-colors duration-300"
              style={{ backgroundColor: hingeColor }}
            />
            <span
              key={`ss-${ss}`}
              className="hud-dark-flip-tick tabular-nums relative z-10 text-[66px] font-extrabold leading-none tracking-[-0.03em] transition-colors duration-300"
              style={{ color: digitColor }}
            >
              {ss}
            </span>
          </div>
        </div>

        <span
          className={`text-[11px] font-medium transition-colors duration-300 ${
            lampOn ? 'text-amber-100/90' : 'text-zinc-400'
          }`}
        >
          {statusLabel} · {lampOn ? 'Đèn đang bật' : 'Kéo dây để bật đèn'}
        </span>
      </div>
    </div>
  );
}

function FireMeatClock({
  formattedTime,
  remainingRatio,
}: {
  formattedTime: string;
  remainingRatio: number;
}) {
  const reactId = useId().replace(/:/g, '');
  const meatGradId = `fire-meat-grad-${reactId}`;
  const boneGradId = `fire-bone-grad-${reactId}`;

  const clampedRemaining = Math.max(0, Math.min(1, remainingRatio));
  const pct = Math.round(clampedRemaining * 100);

  return (
    <div
      data-testid="focus-clock-fire"
      className="flex flex-col items-center gap-1"
    >
      <div className="relative flex h-[230px] w-[356px] items-center justify-center hud-meat-sizzle">
        <svg width="356" height="230" viewBox="0 0 360 230" aria-hidden="true">
          <defs>
            <radialGradient id={meatGradId} cx="46%" cy="34%" r="64%">
              <stop offset="0%" stopColor="#D97736" />
              <stop offset="45%" stopColor="#A84A1A" />
              <stop offset="85%" stopColor="#6E280B" />
              <stop offset="100%" stopColor="#4A1706" />
            </radialGradient>
            <linearGradient id={boneGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFDF8" />
              <stop offset="70%" stopColor="#EAE2D0" />
              <stop offset="100%" stopColor="#CFC3AC" />
            </linearGradient>
          </defs>
          {/* 3 làn hơi nóng */}
          <path
            d="M126 36 Q118 20 128 8"
            fill="none"
            stroke="rgba(254,215,170,0.45)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M180 28 Q188 14 178 2"
            fill="none"
            stroke="rgba(254,215,170,0.52)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M234 36 Q226 20 236 8"
            fill="none"
            stroke="rgba(254,215,170,0.42)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {/* 2 đầu xương trắng */}
          <path
            d="M88 106 L34 100 C22 92 10 98 10 112 C10 120 16 125 22 126 C15 130 12 140 20 148 C28 156 42 150 46 138 L88 134 Z"
            fill={`url(#${boneGradId})`}
            stroke="#4A3B2C"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M272 104 L324 94 C334 84 350 90 350 104 C350 112 344 118 338 120 C346 124 350 135 341 143 C333 151 319 145 315 133 L272 132 Z"
            fill={`url(#${boneGradId})`}
            stroke="#4A3B2C"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          {/* Thân thịt nướng anime */}
          <path
            d="M74 118 C72 64, 126 42, 180 42 C236 42, 288 64, 286 118 C288 172, 234 198, 180 198 C124 198, 72 172, 74 118 Z"
            fill={`url(#${meatGradId})`}
            stroke="#3B1205"
            strokeWidth="5"
          />
          {/* Ánh bóng mỡ & vết xém nướng */}
          <path
            d="M110 74 C135 58, 212 56, 246 76"
            fill="none"
            stroke="rgba(255,218,165,0.45)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M114 90 Q124 118 118 148"
            fill="none"
            stroke="rgba(59,18,5,0.42)"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M244 90 Q236 118 242 148"
            fill="none"
            stroke="rgba(59,18,5,0.42)"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-1">
          <div className="text-[52px] font-black leading-none tracking-[-0.02em] text-[#FFFDF7] tabular-nums [text-shadow:0_3px_0_#5C1A09,0_6px_18px_rgba(0,0,0,0.82),0_0_16px_rgba(255,168,52,0.55)]">
            {formattedTime}
          </div>
          <div className="mt-2 rounded-full border border-orange-300/60 bg-[#781408]/85 px-2.5 py-1 text-[11.5px] font-extrabold uppercase tracking-[0.04em] text-orange-200 shadow">
            {pct > 20 ? `🔥 CHÁY DEADLINE · ${pct}%` : `⚡ SẮP XONG RỒI · ${pct}%`}
          </div>
        </div>
      </div>

      <div
        data-testid="focus-fire-progress"
        aria-hidden="true"
        className="h-2 w-[240px] overflow-hidden rounded-full bg-white/12"
      >
        <div
          data-testid="focus-fire-progress-fill"
          className="h-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            background: 'linear-gradient(90deg, #EF4444, #F97316, #FACC15)',
            transform: `scaleX(${clampedRemaining})`,
          }}
        />
      </div>
    </div>
  );
}

const OCEAN_AMBIENT_BUBBLES: ReadonlyArray<{
  left: string;
  bottom: string;
  sizePx: number;
  delay: string;
  duration: string;
}> = [
  { left: '12%', bottom: '-8px', sizePx: 4, delay: '0.3s', duration: '11.5s' },
  { left: '27%', bottom: '-12px', sizePx: 6, delay: '2.5s', duration: '13.2s' },
  { left: '43%', bottom: '-6px', sizePx: 3, delay: '4.6s', duration: '10.6s' },
  { left: '58%', bottom: '-10px', sizePx: 5, delay: '1.4s', duration: '12.8s' },
  { left: '74%', bottom: '-8px', sizePx: 6, delay: '3.7s', duration: '14.2s' },
  { left: '88%', bottom: '-10px', sizePx: 4, delay: '5.5s', duration: '11.2s' },
];

const FIRE_EMBERS: ReadonlyArray<{
  left: string;
  bottom: string;
  sizePx: number;
  delay: string;
  duration: string;
}> = [
  { left: '14%', bottom: '8px', sizePx: 4, delay: '0.1s', duration: '4.2s' },
  { left: '28%', bottom: '4px', sizePx: 5, delay: '1.2s', duration: '5.0s' },
  { left: '44%', bottom: '10px', sizePx: 3, delay: '0.6s', duration: '3.8s' },
  { left: '61%', bottom: '6px', sizePx: 5, delay: '2.1s', duration: '4.7s' },
  { left: '76%', bottom: '8px', sizePx: 4, delay: '0.9s', duration: '4.4s' },
  { left: '89%', bottom: '4px', sizePx: 3, delay: '1.8s', duration: '3.9s' },
];

const WAVE_SETTLE_DELAY_MS = 2900;

export const FocusOverlay = memo(function FocusOverlay(props: FocusOverlayProps) {
  if (props.phase === 'closed') {
    return null;
  }
  return <ActiveFocusOverlay {...props} />;
});

function ActiveFocusOverlay({
  phase,
  clockStyle,
  formattedTime: propFormattedTime,
  secondsLeft: propSecondsLeft,
  durationMinutes,
  isRunning,
  progressRatio: propProgressRatio,
  canDecrease,
  canIncrease,
  deepWorkStatus,
  sessionLabel: controlledSessionLabel,
  sessionsCompletedToday = 0,
  onSessionLabelChange,
  miniPlayerHidden: controlledHidden,
  onMiniPlayerHiddenChange,
  frameTopInsetClass,
  frameBottomInsetClass,
  onClockStyleChange,
  onToggleRun,
  onReset,
  onDecrease,
  onIncrease,
  onExit,
}: FocusOverlayProps) {
  const tick = useOptionalPomodoroTick();
  const formattedTime =
    propFormattedTime ??
    tick?.formattedTime ??
    `${String(durationMinutes).padStart(2, '0')}:00`;
  const secondsLeft =
    propSecondsLeft ?? tick?.secondsLeft ?? durationMinutes * 60;
  const progressRatio = propProgressRatio ?? tick?.progressRatio ?? 0;

  const isDocVisible = useDocumentVisible();
  const music = useOptionalMusicQueue();
  const [lampOn, setLampOn] = useState(false);
  const [uncontrolledSessionLabel, setUncontrolledSessionLabel] = useState('');
  const [waveSettled, setWaveSettled] = useState(false);
  const [quickUrl, setQuickUrl] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [thumbBrokenId, setThumbBrokenId] = useState<string | null>(null);
  const [shipBroken, setShipBroken] = useState(false);
  const [uncontrolledHidden, setUncontrolledHidden] = useState(false);
  const reopenMusicBtnRef = useRef<HTMLButtonElement | null>(null);
  const miniPlayBtnRef = useRef<HTMLButtonElement | null>(null);
  const addToggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const inlineAddInputRef = useRef<HTMLTextAreaElement | null>(null);
  const inlineNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isMiniPlayerHidden = controlledHidden ?? uncontrolledHidden;
  const setMiniPlayerHidden = (hidden: boolean) => {
    if (onMiniPlayerHiddenChange) {
      onMiniPlayerHiddenChange(hidden);
    } else {
      setUncontrolledHidden(hidden);
    }
  };

  useEffect(() => {
    if (phase !== 'open' || clockStyle !== 'water') return undefined;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const resetTimer = setTimeout(() => {
      setWaveSettled(false);
    }, 0);
    const settleTimer = setTimeout(
      () => {
        setWaveSettled(true);
      },
      reducedMotion ? 0 : WAVE_SETTLE_DELAY_MS,
    );
    return () => {
      clearTimeout(resetTimer);
      clearTimeout(settleTimer);
    };
  }, [clockStyle, phase]);

  useEffect(() => {
    return () => {
      if (inlineNoticeTimerRef.current !== null) {
        clearTimeout(inlineNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (phase !== 'open') return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (addOpen) {
          setAddOpen(false);
          requestAnimationFrame(() => addToggleBtnRef.current?.focus());
          return;
        }
        onExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addOpen, phase, onExit]);

  const remainingRatio = Math.max(0, Math.min(1, 1 - progressRatio));
  const statusLabel =
    secondsLeft === 0
      ? 'Hoàn thành phiên'
      : isRunning
        ? 'Đang tập trung'
        : 'Tạm dừng';

  const showInlineNotice = (msg: string) => {
    if (inlineNoticeTimerRef.current !== null) {
      clearTimeout(inlineNoticeTimerRef.current);
    }
    setInlineNotice(msg);
    inlineNoticeTimerRef.current = setTimeout(() => {
      setInlineNotice(null);
      inlineNoticeTimerRef.current = null;
    }, 2500);
  };

  const submitQuickAdd = async () => {
    if (!music) return;
    setQuickError(null);
    const trimmed = quickUrl.trim();
    if (!trimmed) {
      setQuickError('Dán link YouTube để thêm vào hàng đợi.');
      return;
    }
    const hadTracks = music.config.queue.length > 0;
    const res = await music.enqueueBatch(trimmed);
    if (!res.ok) {
      setQuickError(res.error ?? 'Link YouTube chưa hợp lệ.');
      return;
    }
    setQuickUrl('');
    if (hadTracks) {
      setAddOpen(false);
      showInlineNotice(`+${res.addedCount} bài vào hàng đợi`);
    }
  };

  const handleQuickAdd = async (event: FormEvent) => {
    event.preventDefault();
    await submitQuickAdd();
  };

  const handleQuickInputKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitQuickAdd();
    }
  };

  const track = music?.currentTrack ?? null;
  const effectiveSessionLabel =
    controlledSessionLabel ?? uncontrolledSessionLabel;
  const handleSessionInputChange = (nextLabel: string) => {
    const trimmed = nextLabel.slice(0, 60);
    if (onSessionLabelChange) {
      onSessionLabelChange(trimmed);
    } else {
      setUncontrolledSessionLabel(trimmed);
    }
  };
  const safeSessionsToday = Math.max(0, sessionsCompletedToday);
  const cycleFilledDots =
    safeSessionsToday === 0
      ? 0
      : safeSessionsToday % 4 === 0
        ? 4
        : safeSessionsToday % 4;
  const hasVisibleMiniPlayer = Boolean(music && !isMiniPlayerHidden);

  return (
    <section
      data-testid="focus-overlay"
      data-state={phase}
      data-element={clockStyle}
      data-wave-settled={clockStyle === 'water' && waveSettled ? 'true' : 'false'}
      role="dialog"
      aria-label="Không gian Focus Mode"
      className={`hud-focus-overlay absolute inset-0 z-20 flex flex-col justify-between overflow-hidden${
        !isDocVisible ? ' hud-paused-animations' : ''
      }`}
    >
      {/* Element-specific GPU-light Scrim (immediate opacity-100 on frame 0, no full-screen backdrop-blur) */}
      {clockStyle === 'water' ? (
        <div
          data-testid="focus-overlay-scrim"
          aria-hidden="true"
          style={{
            backgroundColor: 'rgba(7, 32, 68, 0.28)',
            backgroundImage:
              'linear-gradient(180deg, rgba(6, 20, 44, 0.62) 0%, rgba(7, 32, 68, 0.56) 100%)',
          }}
          className="pointer-events-none absolute inset-0 border border-white/15 bg-[#060a12]/25 opacity-100"
        />
      ) : clockStyle === 'dark' ? (
        <div
          data-testid="focus-overlay-scrim"
          data-lamp-on={lampOn ? 'true' : 'false'}
          aria-hidden="true"
          style={{
            background: lampOn
              ? 'radial-gradient(circle at 50% 18%, rgba(54,38,16,0.58) 0%, rgba(9,10,16,0.82) 72%)'
              : 'radial-gradient(circle at 50% 18%, rgba(16,18,28,0.82) 0%, rgba(5,6,11,0.92) 100%)',
          }}
          className="pointer-events-none absolute inset-0 border border-white/10 opacity-100 transition-[background] duration-300"
        />
      ) : (
        <div
          data-testid="focus-overlay-scrim"
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(ellipse at 50% 92%, rgba(234,88,12,0.42) 0%, rgba(124,24,12,0.38) 38%, rgba(14,7,10,0.78) 100%)',
          }}
          className="pointer-events-none absolute inset-0 border border-orange-300/15 opacity-100"
        />
      )}

      {/* Active Element Atmospheric Layer */}
      {clockStyle === 'water' ? (
        <>
          <div
            data-testid="focus-ocean-waves"
            aria-hidden="true"
            className="hud-focus-wave-curtain pointer-events-none absolute inset-0 overflow-hidden"
          >
            {waveSettled ? (
              <div
                data-testid="focus-ocean-calm-backdrop"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[76%]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(14,74,142,0.26) 0%, rgba(7,32,68,0.34) 100%)',
                }}
              />
            ) : (
              /* Wave Layer 2 (far swell with icy-blue fading seafoam; unmounted after ~2.9s) */
              <div className="hud-ocean-crest-2 absolute inset-x-0 bottom-0 h-[82%] w-[200%]">
                <svg
                  viewBox="0 0 1200 120"
                  preserveAspectRatio="none"
                  className="h-14 w-full"
                >
                  <path
                    d="M0,48 C220,96 420,8 600,48 C780,88 980,8 1200,48 L1200,120 L0,120 Z"
                    fill="rgba(14, 74, 142, 0.26)"
                  />
                  <path
                    d="M0,48 C220,96 420,8 600,48 C780,88 980,8 1200,48"
                    fill="none"
                    stroke="rgba(186, 230, 253, 0.55)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="hud-ocean-seafoam"
                  />
                </svg>
                <div
                  className="h-full w-full"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(14,74,142,0.26) 0%, rgba(7,32,68,0.34) 100%)',
                  }}
                />
              </div>
            )}

            {/* Wave Layer 1 (near swell with bright white fading seafoam crest; unmounted after ~2.9s) */}
            {!waveSettled ? (
              <div className="hud-ocean-crest-1 absolute inset-x-0 bottom-0 h-[76%] w-[200%]">
                <svg
                  viewBox="0 0 1200 120"
                  preserveAspectRatio="none"
                  className="h-14 w-full"
                >
                  <path
                    d="M0,36 C180,90 420,-4 600,38 C780,80 1020,2 1200,36 L1200,120 L0,120 Z"
                    fill="rgba(14, 74, 142, 0.26)"
                  />
                  <path
                    d="M0,40 C180,94 420,0 600,42 C780,84 1020,6 1200,40"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.36)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    className="hud-ocean-seafoam"
                  />
                  <path
                    d="M0,36 C180,90 420,-4 600,38 C780,80 1020,2 1200,36"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.85)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    className="hud-ocean-seafoam"
                  />
                </svg>
                <div
                  className="h-full w-full"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(14,74,142,0.26) 0%, rgba(7,32,68,0.34) 100%)',
                  }}
                />
              </div>
            ) : null}
          </div>

          {/* 2 GPU-light underwater sunbeam rays (linear-gradient, no blur) + 6 rising bubbles */}
          <div
            data-testid="focus-ocean-ambient"
            aria-hidden="true"
            className="hud-focus-ocean-ambient pointer-events-none select-none absolute inset-0 overflow-hidden"
          >
            <div
              data-testid="focus-ocean-sunbeams"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <div
                className="hud-sunbeam-ray-a absolute -top-10 left-[14%] h-[68%] w-24"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(186, 230, 253, 0.14) 50%, transparent 100%)',
                  maskImage:
                    'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
                }}
              />
              <div
                className="hud-sunbeam-ray-b absolute -top-12 left-[56%] h-[74%] w-28"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.12) 50%, transparent 100%)',
                  maskImage:
                    'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
                }}
              />
            </div>

            <div
              data-testid="focus-ocean-bubbles"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              {OCEAN_AMBIENT_BUBBLES.map((bubble, idx) => (
                <span
                  key={idx}
                  className="hud-ocean-ambient-bubble absolute rounded-full border border-white/35 bg-white/10"
                  style={{
                    left: bubble.left,
                    bottom: bubble.bottom,
                    width: `${bubble.sizePx}px`,
                    height: `${bubble.sizePx}px`,
                    animationDelay: bubble.delay,
                    animationDuration: bubble.duration,
                  }}
                />
              ))}
            </div>
          </div>
        </>
      ) : clockStyle === 'fire' ? (
        <div
          data-testid="focus-fire-ambient"
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 overflow-hidden"
        >
          {/* Elevated Flame Glow + SVG Flickering Flames positioned clearly above Mini Player */}
          <div
            className={`pointer-events-none absolute inset-x-0 h-44 transition-[bottom] duration-200 ${
              hasVisibleMiniPlayer ? 'bottom-[104px]' : 'bottom-4'
            }`}
            style={{
              background:
                'radial-gradient(ellipse at 50% 100%, rgba(249,115,22,0.34) 0%, rgba(234,88,12,0.14) 55%, transparent 100%)',
            }}
          />
          <svg
            data-testid="focus-fire-flames"
            viewBox="0 0 440 120"
            preserveAspectRatio="none"
            className={`pointer-events-none absolute inset-x-0 h-36 w-full transition-[bottom] duration-200 ${
              hasVisibleMiniPlayer ? 'bottom-[102px]' : 'bottom-2'
            }`}
          >
            <path
              className="hud-fire-flame-a"
              d="M0 120 L0 86 Q28 42 56 80 Q82 22 112 72 Q144 36 176 78 Q208 16 242 70 Q272 30 304 78 Q336 24 370 74 Q404 40 440 84 L440 120 Z"
              fill="rgba(234, 88, 12, 0.44)"
            />
            <path
              className="hud-fire-flame-b"
              d="M0 120 L0 94 Q36 58 70 88 Q106 42 142 86 Q178 46 214 88 Q250 34 286 86 Q324 50 362 88 Q402 58 440 94 L440 120 Z"
              fill="rgba(251, 146, 60, 0.36)"
            />
            <path
              className="hud-fire-flame-a"
              d="M0 120 L0 104 Q44 74 88 100 Q132 66 176 98 Q220 62 264 98 Q308 68 352 100 Q396 76 440 104 L440 120 Z"
              fill="rgba(253, 224, 71, 0.22)"
            />
          </svg>

          {/* 6 Rising Embers (CSS transform + opacity only) */}
          <div
            data-testid="focus-fire-embers"
            className={`pointer-events-none absolute inset-x-0 top-0 overflow-hidden ${
              hasVisibleMiniPlayer ? 'bottom-[104px]' : 'bottom-4'
            }`}
          >
            {FIRE_EMBERS.map((ember, idx) => (
              <span
                key={idx}
                className="hud-fire-ember absolute rounded-full bg-amber-300/85"
                style={{
                  left: ember.left,
                  bottom: ember.bottom,
                  width: `${ember.sizePx}px`,
                  height: `${ember.sizePx}px`,
                  animationDelay: ember.delay,
                  animationDuration: ember.duration,
                }}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* Interactive Focus UI: Fixed Header (shrink-0) + Isolated Middle Stage (flex-1 overflow-hidden) + Mini Player (shrink-0) */}
      <div
        className={`relative z-10 flex min-h-0 flex-1 flex-col gap-2 px-3.5 ${
          frameTopInsetClass || 'pt-3'
        } ${frameBottomInsetClass || 'pb-3'}`}
      >
        {/* Fixed Header Cluster (never shifts vertically when switching elements) */}
        <div
          data-testid="focus-fixed-header"
          className="relative z-20 flex shrink-0 flex-col items-center gap-2"
        >
          {/* Title Row */}
          <div className="flex w-full items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {clockStyle === 'fire' ? (
                  <Flame className="h-3 w-3 text-orange-400" strokeWidth={1.75} />
                ) : clockStyle === 'dark' ? (
                  <Moon className="h-3 w-3 text-amber-200" strokeWidth={1.75} />
                ) : (
                  <Waves className="h-3 w-3 text-sky-300" strokeWidth={1.75} />
                )}
                <span>Focus Mode</span>
              </span>
              {deepWorkStatus ? (
                <span className="tabular-nums truncate rounded-full border border-white/12 bg-black/40 px-2 py-0.5 text-[10px] font-medium text-zinc-200">
                  {deepWorkStatus.name}: {deepWorkStatus.value}
                  {deepWorkStatus.target ? `/${deepWorkStatus.target}` : ''}
                  {deepWorkStatus.unit ? ` ${deepWorkStatus.unit}` : ''}
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onExit}
              aria-label="Thoát Focus Mode"
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-white/18 bg-black/45 px-2 text-[11px] font-medium text-white transition-colors active:scale-[0.97] hover:bg-black/65"
            >
              <X className="h-3 w-3" strokeWidth={2} />
              <span>Thoát Focus Mode</span>
            </button>
          </div>

          {/* 3-Element Switcher */}
          <div
            role="group"
            aria-label="Chọn hệ nguyên tố Focus Mode"
            className="grid grid-cols-3 gap-1 rounded-lg border border-white/15 bg-black/45 p-1 backdrop-blur-sm"
          >
            {CLOCK_STYLE_OPTIONS.map((opt) => {
              const active = clockStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`focus-clock-style-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onClockStyleChange(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-zinc-200 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Focus Session Label + High-Contrast 4 Cycle Dots */}
          <div className="flex w-full max-w-[348px] items-center gap-2">
            <input
              type="text"
              maxLength={60}
              value={effectiveSessionLabel}
              aria-label="Nhãn phiên Focus (Đang làm gì)"
              data-testid="focus-session-label-input"
              onChange={(event) => handleSessionInputChange(event.target.value)}
              placeholder="Đang làm gì? (vd: Ôn CSDL, Fix bug...)"
              className="h-7 min-w-0 flex-1 rounded-md border border-white/18 bg-black/45 px-2.5 text-xs text-white placeholder:text-zinc-300/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            />
            <div
              data-testid="focus-cycle-dots"
              data-sessions-today={safeSessionsToday}
              aria-label={`Chu kỳ hôm nay: ${cycleFilledDots}/4 (${safeSessionsToday} phiên)`}
              title={`Chu kỳ hôm nay: ${cycleFilledDots}/4 (${safeSessionsToday} phiên)`}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-black/50 px-2.5 py-1"
            >
              {[0, 1, 2, 3].map((dotIdx) => {
                const filled = dotIdx < cycleFilledDots;
                return (
                  <span
                    key={dotIdx}
                    aria-hidden="true"
                    className={`inline-block h-2.5 w-2.5 rounded-full ${
                      filled
                        ? 'bg-[#F5C24E] shadow-[0_0_8px_rgba(245,194,78,0.85)]'
                        : 'border border-white/45 bg-white/10'
                    }`}
                  />
                );
              })}
              <span className="tabular-nums ml-0.5 text-[10.5px] font-semibold text-zinc-100">
                {cycleFilledDots}/4
              </span>
            </div>
          </div>
        </div>

        {/* Isolated Middle Stage (anchors Lamp cord at top border cleanly via overflow-hidden) */}
        <div
          data-testid="focus-middle-stage"
          className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-2 overflow-hidden py-1"
        >
          {/* Going Merry sits strictly inside Water middle stage away from dots and right edge */}
          {clockStyle === 'water' ? (
            <div className="hud-going-merry-ship pointer-events-none select-none absolute right-5 top-3 z-10 w-[54px] max-w-[56px]">
              {shipBroken ? (
                <svg
                  data-testid="focus-going-merry-fallback"
                  viewBox="0 0 64 56"
                  className="h-auto w-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
                >
                  <path
                    d="M12,38 L52,38 L46,48 L18,48 Z"
                    fill="#92400e"
                    stroke="#fde68a"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M31,10 L31,38"
                    stroke="#fef3c7"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <path d="M32,12 L48,30 L32,33 Z" fill="#fffbeb" opacity="0.92" />
                  <path d="M30,15 L17,31 L30,33 Z" fill="#fde68a" opacity="0.85" />
                </svg>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  data-testid="focus-going-merry"
                  src="/focus/going-merry.png"
                  alt=""
                  onError={() => setShipBroken(true)}
                  className="pointer-events-none select-none h-auto w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
                />
              )}
            </div>
          ) : null}

          <div
            data-testid="focus-clock-stage"
            data-clock-style={clockStyle}
            className="flex w-full items-center justify-center"
          >
            {clockStyle === 'water' ? (
              <WaterCupClock
                formattedTime={formattedTime}
                remainingRatio={remainingRatio}
                statusLabel={statusLabel}
              />
            ) : clockStyle === 'dark' ? (
              <DarkFlipClock
                formattedTime={formattedTime}
                statusLabel={statusLabel}
                lampOn={lampOn}
                paused={!isDocVisible}
                onToggleLamp={() => setLampOn((prev) => !prev)}
              />
            ) : (
              <FireMeatClock
                formattedTime={formattedTime}
                remainingRatio={remainingRatio}
              />
            )}
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              disabled={!canDecrease}
              onClick={onDecrease}
              aria-label="Giảm 5 phút phiên tập trung"
              title={`Giảm 5 phút (${durationMinutes} phút)`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/18 bg-black/45 text-white active:scale-[0.97] disabled:opacity-35"
            >
              <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={onToggleRun}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
            >
              {isRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Tạm dừng</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Tiếp tục</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!canIncrease}
              onClick={onIncrease}
              aria-label="Tăng 5 phút phiên tập trung"
              title={`Tăng 5 phút (${durationMinutes} phút)`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/18 bg-black/45 text-white active:scale-[0.97] disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Đặt lại phiên tập trung"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-white/18 bg-black/45 px-2.5 text-xs font-medium text-zinc-200 active:scale-[0.97] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Đặt lại</span>
            </button>
          </div>
        </div>

        {/* Synchronized Mini Music Player Bar (pinned shrink-0 at bottom with solid backdrop) */}
        <div className="relative z-20 shrink-0">
          {music ? (
            isMiniPlayerHidden ? (
              <div className="flex justify-end">
                <button
                  ref={reopenMusicBtnRef}
                  type="button"
                  data-testid="focus-reopen-music-btn"
                  onClick={() => {
                    setMiniPlayerHidden(false);
                    requestAnimationFrame(() => miniPlayBtnRef.current?.focus());
                  }}
                  aria-label="Mở lại trình phát nhạc Focus Mode"
                  className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-white/15 bg-[#0f131d]/95 px-3 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-md transition-colors hover:bg-[#171d2c] hover:text-white active:scale-[0.97]"
                >
                  <Music2 className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} />
                  <span>♪ Mở nhạc</span>
                </button>
              </div>
            ) : (
              <div
                data-testid="focus-mini-player"
                className="overflow-hidden rounded-xl border border-white/15 bg-[#0f131d]/95 p-2.5 backdrop-blur-md"
              >
                {track ? (
                  <div className="space-y-2">
                    {/* Inline Batch Add Drawer when user toggles + */}
                    {addOpen ? (
                      <form
                        data-testid="focus-mini-add-form"
                        onSubmit={(e) => void handleQuickAdd(e)}
                        className="space-y-1 rounded-lg border border-white/15 bg-[#151b29]/95 p-1.5"
                      >
                      <div className="flex items-stretch gap-1.5">
                        <textarea
                          ref={inlineAddInputRef}
                          rows={2}
                          aria-label="Dán thêm link YouTube vào hàng đợi"
                          value={quickUrl}
                          onKeyDown={handleQuickInputKeyDown}
                          onChange={(event) => {
                            setQuickUrl(event.target.value);
                            if (quickError) setQuickError(null);
                          }}
                          placeholder="Dán 1 hoặc nhiều link YouTube..."
                          className="min-h-[38px] min-w-0 flex-1 resize-none rounded border border-white/18 bg-black/45 px-2 py-1 text-xs leading-snug text-white placeholder:text-zinc-400"
                        />
                        <button
                          type="submit"
                          disabled={music.isAddingTrack}
                          className="inline-flex shrink-0 items-center rounded bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                        >
                          {music.isAddingTrack ? 'Đang thêm...' : 'Thêm'}
                        </button>
                      </div>
                      {quickError ? (
                        <p role="alert" className="text-[11px] text-red-300">
                          {quickError}
                        </p>
                      ) : null}
                    </form>
                  ) : null}

                  {inlineNotice ? (
                    <p
                      role="status"
                      data-testid="focus-mini-add-feedback"
                      className="text-[11px] font-medium text-emerald-300"
                    >
                      {inlineNotice}
                    </p>
                  ) : null}

                  {/* Row 1 (375px–432px safe): Thumbnail + Track Title / Bài X/Y + [+][×] */}
                  <div className="flex items-center gap-2">
                    {thumbBrokenId === track.id ? (
                      <div className="flex h-8 w-11 shrink-0 items-center justify-center rounded border border-white/12 bg-white/[0.06]">
                        <Music2 className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={track.thumbnailUrl}
                        alt={track.title}
                        onError={() => setThumbBrokenId(track.id)}
                        className="h-8 w-11 shrink-0 rounded border border-white/12 object-cover"
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <p
                        title={track.title}
                        className="truncate text-xs font-medium text-white"
                      >
                        {track.title}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-zinc-300">
                        <span className="truncate">{track.authorName}</span>
                        <span
                          data-testid="focus-mini-track-counter"
                          className="tabular-nums shrink-0 rounded bg-white/10 px-1 py-0.5 text-[9px] font-medium text-zinc-200"
                        >
                          Bài {music.config.currentIndex + 1}/{music.config.queue.length}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        ref={addToggleBtnRef}
                        type="button"
                        data-testid="focus-mini-add-btn"
                        aria-label="Thêm link YouTube vào hàng đợi"
                        aria-expanded={addOpen}
                        title={addOpen ? 'Đóng ô thêm link' : 'Thêm bài YouTube'}
                        onClick={() => {
                          setQuickError(null);
                          setAddOpen((prev) => {
                            const next = !prev;
                            if (next) {
                              requestAnimationFrame(() =>
                                inlineAddInputRef.current?.focus(),
                              );
                            }
                            return next;
                          });
                        }}
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors active:scale-[0.97] ${
                          addOpen
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-white/15 bg-white/[0.06] text-zinc-200 hover:bg-white/12 hover:text-white'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                      <button
                        type="button"
                        data-testid="focus-mini-close-btn"
                        aria-label="Đóng trình phát nhạc"
                        title="Tạm dừng và ẩn trình phát nhạc"
                        onClick={() => {
                          music.pause();
                          setAddOpen(false);
                          setMiniPlayerHidden(true);
                          requestAnimationFrame(() =>
                            reopenMusicBtnRef.current?.focus(),
                          );
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white active:scale-[0.97]"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Transport Left + Volume Slider Right */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={!music.canPlayPrev}
                        onClick={music.playPrev}
                        aria-label="Bài trước (Focus Mini Player)"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/[0.06] text-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <SkipBack className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        ref={miniPlayBtnRef}
                        type="button"
                        onClick={music.togglePlayPause}
                        aria-label={
                          music.isPlaying
                            ? 'Tạm dừng nhạc (Focus Mini Player)'
                            : 'Phát nhạc (Focus Mini Player)'
                        }
                        className="inline-flex h-7 w-8 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-fg)] active:scale-[0.97]"
                      >
                        {music.isPlaying ? (
                          <Pause className="h-3.5 w-3.5" strokeWidth={2} />
                        ) : (
                          <Play className="h-3.5 w-3.5" strokeWidth={2} />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={!music.canPlayNext}
                        onClick={music.playNext}
                        aria-label="Bài tiếp theo (Focus Mini Player)"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/[0.06] text-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <SkipForward className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>

                    <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={music.toggleMute}
                        aria-label={
                          music.isMuted || music.config.volume === 0
                            ? 'Bật tiếng (Focus Mini Player)'
                            : 'Tắt tiếng (Focus Mini Player)'
                        }
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        {music.isMuted || music.config.volume === 0 ? (
                          <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={music.isMuted ? 0 : music.config.volume}
                        aria-label="Âm lượng nhạc (Focus Mini Player)"
                        aria-valuetext={`${music.isMuted ? 0 : music.config.volume}%`}
                        onChange={(event) => music.setVolume(Number(event.target.value))}
                        className="min-h-[24px] w-full max-w-[96px] flex-1"
                      />
                      <span className="tabular-nums w-7 shrink-0 text-right text-[10px] text-zinc-300">
                        {music.isMuted ? 0 : music.config.volume}%
                      </span>
                    </div>
                  </div>

                  {/* Slim Bottom Edge Progress Bar */}
                  <MusicProgressBar variant="mini" />
                </div>
              ) : (
                <form onSubmit={(e) => void handleQuickAdd(e)} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-zinc-300">
                      Chưa có bài — dán nhanh link YouTube để nghe khi tập trung:
                    </p>
                    <button
                      type="button"
                      data-testid="focus-mini-close-btn"
                      aria-label="Đóng trình phát nhạc"
                      title="Ẩn thanh nhạc"
                      onClick={() => {
                        setMiniPlayerHidden(true);
                        requestAnimationFrame(() =>
                          reopenMusicBtnRef.current?.focus(),
                        );
                      }}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className="flex items-stretch gap-1.5">
                    <textarea
                      rows={2}
                      aria-label="Dán nhanh link YouTube trong Focus Mode"
                      value={quickUrl}
                      onKeyDown={handleQuickInputKeyDown}
                      onChange={(event) => {
                        setQuickUrl(event.target.value);
                        if (quickError) setQuickError(null);
                      }}
                      placeholder="Dán 1 hoặc nhiều link YouTube..."
                      className="min-h-[38px] min-w-0 flex-1 resize-none rounded border border-white/18 bg-[#151b29]/95 px-2 py-1 text-xs leading-snug text-white placeholder:text-zinc-400"
                    />
                    <button
                      type="submit"
                      disabled={music.isAddingTrack}
                      className="inline-flex shrink-0 items-center rounded bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                    >
                      {music.isAddingTrack ? 'Đang thêm...' : 'Thêm'}
                    </button>
                  </div>
                  {quickError ? (
                    <p role="alert" className="text-[11px] text-red-300">
                      {quickError}
                    </p>
                  ) : null}
                </form>
              )}
              </div>
            )
          ) : null}
        </div>
      </div>
    </section>
  );
}
