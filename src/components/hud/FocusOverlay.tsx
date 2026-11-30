'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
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
}: {
  formattedTime: string;
  statusLabel: string;
}) {
  const [mm = '00', ss = '00'] = formattedTime.split(':');
  return (
    <div
      data-testid="focus-clock-classic"
      className="flex flex-col items-center gap-2 py-2"
    >
      <div className="flex items-center gap-2">
        <div
          key={`mm-${mm}`}
          className="hud-flip-tick relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-white/18 bg-zinc-900/90 shadow-[0_12px_28px_rgba(0,0,0,0.45)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/[0.05]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/65 shadow-[0_1px_0_rgba(255,255,255,0.1)]"
          />
          <span className="tabular-nums relative z-10 text-4xl font-bold tracking-tight text-white">
            {mm}
          </span>
        </div>

        <span
          aria-hidden="true"
          className="text-3xl font-bold text-[var(--accent)]"
        >
          :
        </span>

        <div
          key={`ss-${ss}`}
          className="hud-flip-tick relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-white/18 bg-zinc-900/90 shadow-[0_12px_28px_rgba(0,0,0,0.45)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/[0.05]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/65 shadow-[0_1px_0_rgba(255,255,255,0.1)]"
          />
          <span className="tabular-nums relative z-10 text-4xl font-bold tracking-tight text-white">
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
  const clampedRemaining = Math.max(0, Math.min(1, remainingRatio));
  const emptyOffsetPct = Math.round((1 - clampedRemaining) * 100);
  const remainingPctText = Math.round(clampedRemaining * 100);

  return (
    <div
      data-testid="focus-clock-chill"
      className="relative flex h-44 w-44 items-center justify-center overflow-hidden rounded-[30px] border border-white/20 bg-white/[0.07] backdrop-blur-md shadow-[0_14px_34px_rgba(0,0,0,0.35)]"
    >
      {/* Rising / draining warm chill water container driven strictly by GPU translate3d */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ transform: `translate3d(0, ${emptyOffsetPct}%, 0)` }}
      >
        <div
          className="hud-ocean-crest-2 absolute -top-4 left-0 h-6 w-[200%] opacity-65"
          style={{ color: 'rgba(251, 146, 60, 0.36)' }}
        >
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-full w-full fill-current"
          >
            <path d="M0,45 C150,95 350,0 600,45 C850,90 1050,5 1200,45 L1200,120 L0,120 Z" />
          </svg>
        </div>
        <div
          className="hud-ocean-crest-1 absolute -top-3 left-0 h-6 w-[200%]"
          style={{ color: 'rgba(251, 191, 36, 0.32)' }}
        >
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-full w-full fill-current"
          >
            <path d="M0,35 C200,85 400,-5 600,40 C800,85 1000,0 1200,35 L1200,120 L0,120 Z" />
          </svg>
        </div>
        <div
          className="h-full w-full"
          style={{
            background:
              'linear-gradient(180deg, rgba(251, 191, 36, 0.34) 0%, rgba(244, 114, 182, 0.24) 60%, color-mix(in srgb, var(--accent) 26%, rgba(15, 23, 42, 0.4)) 100%)',
          }}
        />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center">
        <span
          className="tabular-nums text-4xl font-bold tracking-tight text-white"
          style={{ textShadow: '0 1px 4px rgba(0,0,0,0.85)' }}
        >
          {formattedTime}
        </span>
        <span className="tabular-nums mt-1 text-[11px] font-medium text-amber-100/90">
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

export function FocusOverlay({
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
  const [thumbBrokenId, setThumbBrokenId] = useState<string | null>(null);

  useEffect(() => {
    if (phase !== 'open') return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, onExit]);

  if (phase === 'closed') {
    return null;
  }

  const remainingRatio = Math.max(0, Math.min(1, 1 - progressRatio));
  const statusLabel =
    secondsLeft === 0
      ? 'Hoàn thành phiên'
      : isRunning
        ? 'Đang tập trung'
        : 'Tạm dừng';

  const handleQuickAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (!music) return;
    setQuickError(null);
    const trimmed = quickUrl.trim();
    if (!trimmed) {
      setQuickError('Dán link YouTube để phát.');
      return;
    }
    const res = await music.enqueueByUrl(trimmed);
    if (!res.ok) {
      setQuickError(res.error ?? 'Link YouTube chưa hợp lệ.');
      return;
    }
    setQuickUrl('');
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

      {/* 2 GPU-composited Ocean SVG Wave Layers */}
      <div
        data-testid="focus-ocean-waves"
        aria-hidden="true"
        className="hud-focus-wave-curtain pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Wave Layer 2 (far crest) */}
        <div
          className="hud-ocean-crest-2 absolute inset-x-0 bottom-0 h-[82%] w-[200%]"
          style={{
            color: 'color-mix(in srgb, var(--accent) 16%, rgba(14, 116, 144, 0.24))',
          }}
        >
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-14 w-full fill-current"
          >
            <path d="M0,48 C220,96 420,8 600,48 C780,88 980,8 1200,48 L1200,120 L0,120 Z" />
          </svg>
          <div className="h-full w-full bg-current" />
        </div>

        {/* Wave Layer 1 (near ocean swell) */}
        <div
          className="hud-ocean-crest-1 absolute inset-x-0 bottom-0 h-[76%] w-[200%]"
          style={{
            color: 'color-mix(in srgb, var(--accent) 22%, rgba(6, 10, 18, 0.44))',
          }}
        >
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-14 w-full fill-current"
          >
            <path d="M0,36 C180,90 420,-4 600,38 C780,80 1020,2 1200,36 L1200,120 L0,120 Z" />
          </svg>
          <div className="h-full w-full bg-current" />
        </div>
      </div>

      {/* Interactive Focus UI */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-2.5 p-3.5">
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
        <div className="flex flex-col items-center justify-center gap-3">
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
            className="flex min-h-[176px] items-center justify-center"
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

        {/* Synchronized Mini Music Player Bar */}
        {music ? (
          <div
            data-testid="focus-mini-player"
            className="rounded-xl border border-white/15 bg-black/45 p-2.5 backdrop-blur-md"
          >
            {track ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  {thumbBrokenId === track.id ? (
                    <div className="flex h-9 w-12 shrink-0 items-center justify-center rounded border border-white/12 bg-white/[0.06]">
                      <Music2 className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={track.thumbnailUrl}
                      alt={track.title}
                      onError={() => setThumbBrokenId(track.id)}
                      className="h-9 w-12 shrink-0 rounded border border-white/12 object-cover"
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <p
                      title={track.title}
                      className="truncate text-xs font-medium text-white"
                    >
                      {track.title}
                    </p>
                    <p className="truncate text-[10px] text-zinc-300">
                      {track.authorName}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={music.playPrev}
                      aria-label="Bài trước (Focus Mini Player)"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/[0.06] text-white active:scale-[0.97]"
                    >
                      <SkipBack className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={music.togglePlayPause}
                      aria-label={
                        music.isPlaying
                          ? 'Tạm dừng nhạc (Focus Mini Player)'
                          : 'Phát nhạc (Focus Mini Player)'
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-fg)] active:scale-[0.97]"
                    >
                      {music.isPlaying ? (
                        <Pause className="h-3.5 w-3.5" strokeWidth={2} />
                      ) : (
                        <Play className="h-3.5 w-3.5" strokeWidth={2} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={music.playNext}
                      aria-label="Bài tiếp theo (Focus Mini Player)"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/[0.06] text-white active:scale-[0.97]"
                    >
                      <SkipForward className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                <div className="h-1 w-full overflow-hidden rounded-full bg-white/12">
                  <div
                    className="h-full bg-[var(--accent)] transition-[width] duration-300"
                    style={{ width: `${trackPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleQuickAdd(e)} className="space-y-1.5">
                <p className="text-[11px] text-zinc-300">
                  Chưa có bài — thêm link YouTube ở widget Nhạc hoặc dán nhanh tại đây:
                </p>
                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    aria-label="Dán nhanh link YouTube trong Focus Mode"
                    value={quickUrl}
                    onChange={(event) => {
                      setQuickUrl(event.target.value);
                      if (quickError) setQuickError(null);
                    }}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="h-7 min-w-0 flex-1 rounded border border-white/18 bg-black/40 px-2 text-xs text-white placeholder:text-zinc-400"
                  />
                  <button
                    type="submit"
                    disabled={music.isAddingTrack}
                    className="inline-flex h-7 shrink-0 items-center rounded bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                  >
                    {music.isAddingTrack ? 'Đang lấy...' : 'Thêm'}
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
        ) : null}
      </div>
    </section>
  );
}
