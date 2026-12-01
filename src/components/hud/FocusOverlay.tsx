'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  Minus,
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
  formattedTime: string;
  secondsLeft: number;
  durationMinutes: number;
  isRunning: boolean;
  progressRatio: number;
  canDecrease: boolean;
  canIncrease: boolean;
  deepWorkStatus: FocusOverlayDeepWorkStatus | null;
  miniPlayerHidden?: boolean;
  onMiniPlayerHiddenChange?: (hidden: boolean) => void;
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
  { id: 'modern', label: 'Hiện đại' },
  { id: 'classic', label: 'Cổ điển' },
  { id: 'chill', label: 'Chill' },
  { id: 'clean', label: 'Clean' },
];

const MODERN_RING_RADIUS = 72;
const MODERN_RING_CIRCUMFERENCE = 2 * Math.PI * MODERN_RING_RADIUS;

function ModernClock({
  formattedTime,
  remainingRatio,
  statusLabel,
}: {
  formattedTime: string;
  remainingRatio: number;
  statusLabel: string;
}) {
  const strokeDash = Math.max(0, Math.min(1, remainingRatio)) * MODERN_RING_CIRCUMFERENCE;
  return (
    <div
      data-testid="focus-clock-modern"
      className="relative flex h-[172px] w-[172px] items-center justify-center"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--accent) 18%, transparent) 0%, transparent 72%)',
        }}
      />
      <svg
        width="172"
        height="172"
        viewBox="0 0 172 172"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        <circle
          cx="86"
          cy="86"
          r={MODERN_RING_RADIUS}
          fill="none"
          stroke="rgba(255, 255, 255, 0.14)"
          strokeWidth="3.5"
        />
        <circle
          cx="86"
          cy="86"
          r={MODERN_RING_RADIUS}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={`${strokeDash.toFixed(2)} ${MODERN_RING_CIRCUMFERENCE.toFixed(2)}`}
          transform="rotate(-90 86 86)"
          className="hud-svg-ring-progress"
          style={{
            filter:
              'drop-shadow(0 0 6px color-mix(in srgb, var(--accent) 55%, transparent))',
          }}
        />
      </svg>
      <div className="relative z-10 flex flex-col items-center text-center">
        <span className="tabular-nums text-4xl font-bold tracking-tight text-white">
          {formattedTime}
        </span>
        <span className="mt-1 text-[11px] font-medium text-zinc-200/90">
          {statusLabel}
        </span>
      </div>
    </div>
  );
}

function ClassicFlipClock({
  formattedTime,
  statusLabel,
  secondsLeft,
  isRunning,
}: {
  formattedTime: string;
  statusLabel: string;
  secondsLeft: number;
  isRunning: boolean;
}) {
  const [mm = '00', ss = '00'] = formattedTime.split(':');
  const colonVisible = !isRunning || secondsLeft % 2 === 0;

  return (
    <div
      data-testid="focus-clock-classic"
      className="flex flex-col items-center gap-2.5 py-1"
    >
      <div className="flex items-center gap-2.5">
        <div
          key={`mm-${mm}`}
          className="hud-flip-tick relative flex h-[104px] w-[96px] items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-[#0c1018] shadow-2xl"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-[#121722]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-[2px] -translate-y-1/2 bg-black/85 shadow-[0_1px_0_rgba(255,255,255,0.08)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 z-30 h-3 w-1.5 -translate-y-1/2 rounded-r-sm border-y border-white/15 bg-black/90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-1/2 z-30 h-3 w-1.5 -translate-y-1/2 rounded-l-sm border-y border-white/15 bg-black/90"
          />
          <span className="tabular-nums relative z-10 text-[42px] font-bold leading-none tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
            {mm}
          </span>
        </div>

        <span
          aria-hidden="true"
          className={`text-3xl font-bold text-[var(--accent)] transition-opacity duration-200 ${
            colonVisible ? 'opacity-100' : 'opacity-35'
          }`}
        >
          :
        </span>

        <div
          key={`ss-${ss}`}
          className="hud-flip-tick relative flex h-[104px] w-[96px] items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-[#0c1018] shadow-2xl"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-[#121722]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-[2px] -translate-y-1/2 bg-black/85 shadow-[0_1px_0_rgba(255,255,255,0.08)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 z-30 h-3 w-1.5 -translate-y-1/2 rounded-r-sm border-y border-white/15 bg-black/90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-1/2 z-30 h-3 w-1.5 -translate-y-1/2 rounded-l-sm border-y border-white/15 bg-black/90"
          />
          <span className="tabular-nums relative z-10 text-[42px] font-bold leading-none tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
            {ss}
          </span>
        </div>
      </div>
      <span className="text-[11px] font-medium text-zinc-200/90">
        {statusLabel}
      </span>
    </div>
  );
}

function ChillWaterClock({
  formattedTime,
  remainingRatio,
  statusLabel,
}: {
  formattedTime: string;
  remainingRatio: number;
  statusLabel: string;
}) {
  const reactId = useId().replace(/:/g, '');
  const cupClipId = `chill-cup-clip-${reactId}`;
  const waterGradId = `chill-water-grad-${reactId}`;

  const clampedRemaining = Math.max(0, Math.min(1, remainingRatio));
  const waterDropPx = Math.round((1 - clampedRemaining) * 114);
  const remainingPctText = Math.round(clampedRemaining * 100);

  return (
    <div
      data-testid="focus-clock-chill"
      className="relative flex h-[224px] w-[240px] items-center justify-center"
    >
      <svg
        viewBox="0 0 180 172"
        aria-hidden="true"
        className="pointer-events-none h-full w-full drop-shadow-[0_14px_26px_rgba(0,0,0,0.45)]"
      >
        <defs>
          <clipPath id={cupClipId}>
            <path d="M 27 25 L 38 140 Q 40 153 54 153 L 94 153 Q 108 153 110 140 L 121 25 Z" />
          </clipPath>
          <linearGradient id={waterGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(56, 189, 248, 0.50)" />
            <stop offset="55%" stopColor="rgba(14, 116, 144, 0.56)" />
            <stop offset="100%" stopColor="rgba(7, 32, 68, 0.72)" />
          </linearGradient>
        </defs>

        {/* Glass Cup Handle (Right Side) */}
        <path
          d="M 121 48 C 149 48, 149 114, 113 114"
          fill="none"
          stroke="rgba(255, 255, 255, 0.44)"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M 121 48 C 149 48, 149 114, 113 114"
          fill="none"
          stroke="rgba(255, 255, 255, 0.16)"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Transparent Glass Cup Bowl Tint */}
        <path
          d="M 26 24 L 38 141 Q 40 154 54 154 L 94 154 Q 108 154 110 141 L 122 24 Z"
          fill="rgba(255, 255, 255, 0.05)"
        />

        {/* Animated Liquid + Rising Bubbles inside Clipped Cup Interior */}
        <g clipPath={`url(#${cupClipId})`}>
          <g
            style={{
              transform: `translate3d(0, ${waterDropPx}px, 0)`,
              transition: 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <path
              d="M 8 36 Q 41 29 74 36 T 140 36 L 140 176 L 8 176 Z"
              fill="rgba(186, 230, 253, 0.24)"
            />
            <path
              d="M 8 40 Q 41 47 74 40 T 140 40 L 140 176 L 8 176 Z"
              fill={`url(#${waterGradId})`}
            />
            <path
              d="M 8 40 Q 41 47 74 40 T 140 40"
              fill="none"
              stroke="rgba(224, 242, 254, 0.72)"
              strokeWidth="1.5"
            />
            {/* Slow ambient bubbles */}
            <circle className="hud-cup-bubble-1" cx="52" cy="134" r="2.2" fill="rgba(224, 242, 254, 0.55)" />
            <circle className="hud-cup-bubble-2" cx="72" cy="142" r="2.8" fill="rgba(255, 255, 255, 0.48)" />
            <circle className="hud-cup-bubble-3" cx="92" cy="130" r="1.9" fill="rgba(186, 230, 253, 0.60)" />
            <circle className="hud-cup-bubble-4" cx="62" cy="124" r="1.6" fill="rgba(255, 255, 255, 0.45)" />
          </g>
        </g>

        {/* Glass Specular Highlight Streak (Left Curved Edge) */}
        <path
          d="M 35 40 Q 39 90 46 138"
          fill="none"
          stroke="rgba(255, 255, 255, 0.34)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Cup Outer Silhouette + Thin Elliptical Rim */}
        <path
          d="M 26 24 L 38 141 Q 40 154 54 154 L 94 154 Q 108 154 110 141 L 122 24"
          fill="none"
          stroke="rgba(255, 255, 255, 0.48)"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <ellipse
          cx="74"
          cy="24"
          rx="48"
          ry="8"
          fill="rgba(255, 255, 255, 0.06)"
          stroke="rgba(255, 255, 255, 0.55)"
          strokeWidth="1.6"
        />
      </svg>

      {/* Sharp tabular-nums Countdown Centered inside Glass Bowl (130% scale) */}
      <div className="pointer-events-none absolute top-[54%] left-[41%] z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center">
        <span
          className="tabular-nums text-[42px] font-bold leading-none tracking-tight text-white"
          style={{ textShadow: '0 2px 6px rgba(0,0,0,0.85)' }}
        >
          {formattedTime}
        </span>
        <span
          className="tabular-nums mt-1.5 whitespace-nowrap text-[13px] font-medium text-sky-100/95"
          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
        >
          {statusLabel} · {remainingPctText}%
        </span>
      </div>
    </div>
  );
}

function CleanMinimalClock({
  formattedTime,
  remainingRatio,
  statusLabel,
}: {
  formattedTime: string;
  remainingRatio: number;
  statusLabel: string;
}) {
  const clampedScale = Math.max(0, Math.min(1, remainingRatio));
  return (
    <div
      data-testid="focus-clock-clean"
      className="flex flex-col items-center gap-3 py-6 text-center"
    >
      <span
        className="tabular-nums text-5xl font-semibold tracking-tight text-white"
        style={{ textShadow: '0 2px 10px rgba(0,0,0,0.72)' }}
      >
        {formattedTime}
      </span>
      <div className="h-[2px] w-44 overflow-hidden rounded-full bg-white/18">
        <div
          className="h-full origin-left bg-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `scaleX(${clampedScale})` }}
        />
      </div>
      <span className="text-[11px] font-medium text-zinc-200/85">
        {statusLabel}
      </span>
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
  { left: '9%', bottom: '-8px', sizePx: 4, delay: '0.2s', duration: '11.5s' },
  { left: '18%', bottom: '-12px', sizePx: 6, delay: '2.4s', duration: '13.2s' },
  { left: '29%', bottom: '-6px', sizePx: 3, delay: '4.8s', duration: '10.4s' },
  { left: '41%', bottom: '-10px', sizePx: 5, delay: '1.3s', duration: '12.8s' },
  { left: '54%', bottom: '-8px', sizePx: 7, delay: '3.6s', duration: '14.5s' },
  { left: '66%', bottom: '-12px', sizePx: 4, delay: '6.1s', duration: '11.0s' },
  { left: '76%', bottom: '-6px', sizePx: 5, delay: '0.9s', duration: '13.6s' },
  { left: '84%', bottom: '-10px', sizePx: 3, delay: '5.2s', duration: '9.8s' },
  { left: '91%', bottom: '-8px', sizePx: 6, delay: '2.9s', duration: '12.4s' },
];

export function FocusOverlay(props: FocusOverlayProps) {
  if (props.phase === 'closed') {
    return null;
  }
  return <ActiveFocusOverlay {...props} />;
}

function ActiveFocusOverlay({
  phase,
  clockStyle,
  formattedTime,
  secondsLeft,
  durationMinutes,
  isRunning,
  progressRatio,
  canDecrease,
  canIncrease,
  deepWorkStatus,
  miniPlayerHidden: controlledHidden,
  onMiniPlayerHiddenChange,
  onClockStyleChange,
  onToggleRun,
  onReset,
  onDecrease,
  onIncrease,
  onExit,
}: FocusOverlayProps) {
  const music = useOptionalMusicQueue();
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
  const trackPct =
    music && music.durationSec > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((music.currentTimeSec / music.durationSec) * 100)),
        )
      : 0;

  return (
    <section
      data-testid="focus-overlay"
      data-state={phase}
      role="dialog"
      aria-label="Không gian Focus Mode"
      className="hud-focus-overlay absolute inset-0 z-20 flex flex-col justify-between overflow-hidden"
    >
      {/* 25% Dark Scrim Layer preserving underlying cat wallpaper visibility */}
      <div
        data-testid="focus-overlay-scrim"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 border border-white/15 bg-[#060a12]/25 backdrop-blur-[2px]"
      />

      {/* 2 GPU-composited Ocean SVG Wave Layers + Fading White Seafoam + Going Merry */}
      <div
        data-testid="focus-ocean-waves"
        aria-hidden="true"
        className="hud-focus-wave-curtain pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Wave Layer 2 (far swell with icy-blue fading seafoam) */}
        <div className="hud-ocean-crest-2 absolute inset-x-0 bottom-0 h-[82%] w-[200%]">
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-14 w-full"
          >
            <path
              d="M0,48 C220,96 420,8 600,48 C780,88 980,8 1200,48 L1200,120 L0,120 Z"
              fill="rgba(14, 74, 142, 0.24)"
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
                'linear-gradient(180deg, rgba(14, 74, 142, 0.24) 0%, rgba(7, 32, 68, 0.30) 100%)',
            }}
          />
        </div>

        {/* Going Merry Pirate Ship sailing gently along top wave waterline */}
        <div className="hud-going-merry-ship pointer-events-none select-none absolute right-3 bottom-[73%] z-10 w-[62px]">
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

        {/* Wave Layer 1 (near swell with bright white fading seafoam crest) */}
        <div className="hud-ocean-crest-1 absolute inset-x-0 bottom-0 h-[76%] w-[200%]">
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-14 w-full"
          >
            <path
              d="M0,36 C180,90 420,-4 600,38 C780,80 1020,2 1200,36 L1200,120 L0,120 Z"
              fill="rgba(12, 64, 124, 0.28)"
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
                'linear-gradient(180deg, rgba(12, 64, 124, 0.28) 0%, rgba(8, 38, 82, 0.30) 55%, rgba(7, 32, 68, 0.32) 100%)',
            }}
          />
        </div>
      </div>

      {/* GPU-Light Ocean Ambient Layer (Underwater Sunbeams + Rising Sea Bubbles) */}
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
            className="hud-sunbeam-ray-a absolute -top-10 left-[10%] h-[68%] w-24"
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
            className="hud-sunbeam-ray-b absolute -top-12 left-[40%] h-[74%] w-28"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.12) 50%, transparent 100%)',
              maskImage:
                'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
            }}
          />
          <div
            className="hud-sunbeam-ray-a absolute -top-8 left-[68%] h-[62%] w-20"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(165, 243, 252, 0.12) 50%, transparent 100%)',
              maskImage:
                'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
              animationDelay: '3.2s',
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

      {/* Interactive Focus UI */}
      <div className="thin-scroll relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-y-auto px-3.5 py-3">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <Waves className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} />
              <span>Focus Mode</span>
            </span>
            {deepWorkStatus ? (
              <span className="tabular-nums truncate rounded-full border border-white/12 bg-black/30 px-2 py-0.5 text-[10px] font-medium text-zinc-200">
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
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-white/18 bg-black/40 px-2 text-[11px] font-medium text-white transition-colors active:scale-[0.97] hover:bg-black/60"
          >
            <X className="h-3 w-3" strokeWidth={2} />
            <span>Thoát Focus Mode</span>
          </button>
        </div>

        {/* Centerpiece: 4-Style Clock Switcher + Countdown + Action Buttons */}
        <div className="flex flex-col items-center justify-center gap-2">
          <div
            role="group"
            aria-label="Chọn mẫu đồng hồ Focus Mode"
            className="grid grid-cols-4 gap-1 rounded-lg border border-white/15 bg-black/35 p-1 backdrop-blur-sm"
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
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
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

          <div
            data-testid="focus-clock-stage"
            data-clock-style={clockStyle}
            className="flex min-h-[224px] items-center justify-center"
          >
            {clockStyle === 'modern' ? (
              <ModernClock
                formattedTime={formattedTime}
                remainingRatio={remainingRatio}
                statusLabel={statusLabel}
              />
            ) : clockStyle === 'classic' ? (
              <ClassicFlipClock
                formattedTime={formattedTime}
                statusLabel={statusLabel}
                secondsLeft={secondsLeft}
                isRunning={isRunning}
              />
            ) : clockStyle === 'chill' ? (
              <ChillWaterClock
                formattedTime={formattedTime}
                remainingRatio={remainingRatio}
                statusLabel={statusLabel}
              />
            ) : (
              <CleanMinimalClock
                formattedTime={formattedTime}
                remainingRatio={remainingRatio}
                statusLabel={statusLabel}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              disabled={!canDecrease}
              onClick={onDecrease}
              aria-label="Giảm 5 phút phiên tập trung"
              title={`Giảm 5 phút (${durationMinutes} phút)`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/18 bg-black/40 text-white active:scale-[0.97] disabled:opacity-35"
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/18 bg-black/40 text-white active:scale-[0.97] disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Đặt lại phiên tập trung"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-white/18 bg-black/40 px-2.5 text-xs font-medium text-zinc-200 active:scale-[0.97] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Đặt lại</span>
            </button>
          </div>
        </div>

        {/* Synchronized Mini Music Player Bar (session collapsible via ×, inline + batch add) */}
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
                className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-3 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-md transition-colors hover:bg-black/60 hover:text-white active:scale-[0.97]"
              >
                <Music2 className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} />
                <span>♪ Mở nhạc</span>
              </button>
            </div>
          ) : (
            <div
              data-testid="focus-mini-player"
              className="overflow-hidden rounded-xl border border-white/15 bg-black/45 p-2.5 backdrop-blur-md"
            >
              {track ? (
                <div className="space-y-2">
                  {/* Inline Batch Add Drawer when user toggles + */}
                  {addOpen ? (
                    <form
                      data-testid="focus-mini-add-form"
                      onSubmit={(e) => void handleQuickAdd(e)}
                      className="space-y-1 rounded-lg border border-white/12 bg-black/35 p-1.5"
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
                  <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/12">
                    <div
                      className="h-full bg-[var(--accent)] transition-[width] duration-300"
                      style={{ width: `${trackPct}%` }}
                    />
                  </div>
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
                      className="min-h-[38px] min-w-0 flex-1 resize-none rounded border border-white/18 bg-black/40 px-2 py-1 text-xs leading-snug text-white placeholder:text-zinc-400"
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
    </section>
  );
}
