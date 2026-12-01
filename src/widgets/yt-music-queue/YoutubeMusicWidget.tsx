'use client';

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListMusic,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_MUSIC_QUEUE_CONFIG,
  useOptionalMusicQueue,
  type MusicQueueContextValue,
} from '@/components/hud/MusicPlayerProvider';
import type { WidgetComponentProps } from '@/lib/registry/types';
import {
  fetchYouTubeTrackFromOembed,
  fetchYouTubeTracksBatch,
} from '@/lib/music/oembed-client';
import {
  canNavigateNext,
  canNavigatePrev,
  cycleLoopMode,
  enqueueTrack,
  getNextTrackIndex,
  getPrevTrackIndex,
  normalizeQueueState,
  removeQueueTrack,
  reorderQueueTrack,
  setTrackPlayable,
} from '@/lib/music/queue';
import { parseMultipleYouTubeUrls, parseYouTubeUrl } from '@/lib/music/youtube';
import {
  MAX_MUSIC_QUEUE_TRACKS,
  type MusicLoopMode,
  type YoutubeMusicQueueConfig,
} from '@/lib/schemas/widgets';

function formatTrackTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getLoopAriaLabel(mode: MusicLoopMode): string {
  switch (mode) {
    case 'off':
      return 'Lặp lại: Tắt';
    case 'all':
      return 'Lặp lại: Tất cả';
    case 'one':
      return 'Lặp lại: 1 bài';
  }
}

function useStandaloneFallbackController(
  config: YoutubeMusicQueueConfig,
  onConfigChange: (next: YoutubeMusicQueueConfig) => void,
): MusicQueueContextValue {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isAddingTrack, setIsAddingTrack] = useState(false);
  const normalized = normalizeQueueState(config ?? DEFAULT_MUSIC_QUEUE_CONFIG);
  const currentTrack = normalized.queue[normalized.currentIndex] ?? null;
  const lastNonZeroVolumeRef = useRef(normalized.volume > 0 ? normalized.volume : 60);

  useEffect(() => {
    if (normalized.volume > 0) {
      lastNonZeroVolumeRef.current = normalized.volume;
    }
  }, [normalized.volume]);

  return {
    config: normalized,
    currentTrack,
    isPlaying,
    isMuted,
    isAddingTrack,
    canPlayNext: canNavigateNext(normalized),
    canPlayPrev: canNavigatePrev(normalized),
    currentTimeSec: 0,
    durationSec: 0,
    playerError: null,
    enqueueByUrl: async (rawUrl) => {
      const parsed = parseYouTubeUrl(rawUrl);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      setIsAddingTrack(true);
      try {
        const fetched = await fetchYouTubeTrackFromOembed(parsed.canonicalUrl);
        if (!fetched.ok) return { ok: false, error: fetched.error };
        const next = enqueueTrack(normalized, fetched.item);
        if (!next.ok) return { ok: false, error: next.error };
        onConfigChange(next.state);
        return { ok: true, title: fetched.item.title };
      } finally {
        setIsAddingTrack(false);
      }
    },
    enqueueBatch: async (rawInput) => {
      const { validUrls, invalidCount } = parseMultipleYouTubeUrls(rawInput);
      if (validUrls.length === 0) {
        return {
          ok: false,
          addedCount: 0,
          duplicateCount: 0,
          invalidCount,
          failedCount: 0,
          error:
            invalidCount > 0
              ? 'Không tìm thấy liên kết YouTube hợp lệ.'
              : 'Vui lòng dán liên kết YouTube.',
        };
      }
      const existingIds = new Set(normalized.queue.map((t) => t.videoId));
      const nonDuplicates = validUrls.filter((u) => !existingIds.has(u.videoId));
      const duplicateCount = validUrls.length - nonDuplicates.length;
      const available = MAX_MUSIC_QUEUE_TRACKS - normalized.queue.length;
      if (available <= 0) {
        return {
          ok: false,
          addedCount: 0,
          duplicateCount,
          invalidCount,
          failedCount: 0,
          error: `Hàng đợi đã đạt tối đa ${MAX_MUSIC_QUEUE_TRACKS} bài.`,
        };
      }
      if (nonDuplicates.length === 0) {
        return {
          ok: false,
          addedCount: 0,
          duplicateCount,
          invalidCount,
          failedCount: 0,
          error: 'Tất cả bài hát đã có trong hàng đợi.',
        };
      }

      setIsAddingTrack(true);
      try {
        const { items, errors } = await fetchYouTubeTracksBatch(
          nonDuplicates.slice(0, available).map((u) => u.canonicalUrl),
        );
        if (items.length === 0) {
          return {
            ok: false,
            addedCount: 0,
            duplicateCount,
            invalidCount,
            failedCount: errors.length,
            error: errors[0] ?? 'Lỗi tải metadata.',
          };
        }
        let working = normalized;
        let addedCount = 0;
        for (const item of items) {
          const res = enqueueTrack(working, item);
          if (!res.ok) break;
          working = res.state;
          addedCount += 1;
        }
        onConfigChange(working);
        return {
          ok: true,
          addedCount,
          duplicateCount,
          invalidCount,
          failedCount: errors.length,
        };
      } finally {
        setIsAddingTrack(false);
      }
    },
    togglePlayPause: () => {
      if (normalized.queue.length === 0) return;
      const nextPlay = !isPlaying;
      setIsPlaying(nextPlay);
      if (nextPlay && currentTrack?.playable === false) {
        onConfigChange(setTrackPlayable(normalized, normalized.currentIndex, true));
      }
    },
    pause: () => setIsPlaying(false),
    playTrackAtIndex: (idx) => {
      if (normalized.queue[idx]) {
        setIsPlaying(true);
        const retried = setTrackPlayable(normalized, idx, true);
        onConfigChange({ ...retried, currentIndex: idx });
      }
    },
    playNext: () => {
      const res = getNextTrackIndex(normalized, { reason: 'manual' });
      if (res.nextIndex !== null) {
        onConfigChange({ ...normalized, currentIndex: res.nextIndex });
      }
    },
    playPrev: () => {
      const prevIdx = getPrevTrackIndex(normalized);
      if (prevIdx !== null) {
        onConfigChange({ ...normalized, currentIndex: prevIdx });
      }
    },
    cycleLoop: () => {
      onConfigChange({
        ...normalized,
        loopMode: cycleLoopMode(normalized.loopMode),
      });
    },
    toggleShuffle: () => {
      onConfigChange({ ...normalized, shuffle: !normalized.shuffle });
    },
    setVolume: (vol) => {
      const clamped = Math.max(0, Math.min(100, Math.round(vol)));
      if (clamped > 0) {
        lastNonZeroVolumeRef.current = clamped;
      }
      setIsMuted(clamped === 0);
      onConfigChange({
        ...normalized,
        volume: clamped,
      });
    },
    toggleMute: () => {
      const silent = isMuted || normalized.volume === 0;
      if (silent) {
        const restored =
          lastNonZeroVolumeRef.current > 0 ? lastNonZeroVolumeRef.current : 30;
        lastNonZeroVolumeRef.current = restored;
        setIsMuted(false);
        if (normalized.volume !== restored) {
          onConfigChange({ ...normalized, volume: restored });
        }
        return;
      }
      setIsMuted(true);
    },
    seekToRatio: () => undefined,
    moveTrack: (idx, dir) => {
      const target = dir === 'up' ? idx - 1 : idx + 1;
      onConfigChange(reorderQueueTrack(normalized, idx, target));
    },
    removeTrack: (idx) => {
      onConfigChange(removeQueueTrack(normalized, idx));
    },
    clearQueue: () => {
      setIsPlaying(false);
      onConfigChange({ ...normalized, queue: [], currentIndex: 0 });
    },
  };
}

export function YoutubeMusicWidget({
  instanceId,
  config,
  onConfigChange,
}: WidgetComponentProps<YoutubeMusicQueueConfig>) {
  const sharedMusic = useOptionalMusicQueue();
  const fallbackMusic = useStandaloneFallbackController(config, onConfigChange);
  const music = sharedMusic ?? fallbackMusic;

  const [urlInput, setUrlInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [batchNote, setBatchNote] = useState<string | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});

  const {
    config: queueState,
    currentTrack,
    isPlaying,
    isMuted,
    isAddingTrack,
    canPlayNext,
    canPlayPrev,
    currentTimeSec,
    durationSec,
    playerError,
    enqueueBatch,
    togglePlayPause,
    playTrackAtIndex,
    playNext,
    playPrev,
    cycleLoop,
    toggleShuffle,
    setVolume,
    toggleMute,
    moveTrack,
    removeTrack,
    clearQueue,
  } = music;

  const submitUrls = async () => {
    setFormError(null);
    setBatchNote(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setFormError('Vui lòng dán liên kết YouTube.');
      return;
    }
    const result = await enqueueBatch(trimmed);
    if (!result.ok) {
      setFormError(result.error ?? 'Không thể thêm bài vào hàng đợi.');
      return;
    }
    setUrlInput('');
    if (result.message) {
      setBatchNote(result.message);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await submitUrls();
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitUrls();
    }
  };

  const progressPct =
    durationSec > 0
      ? Math.min(100, Math.max(0, Math.round((currentTimeSec / durationSec) * 100)))
      : 0;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-1.5">
        <label
          htmlFor={`yt-url-${instanceId}`}
          className="block text-[11px] font-medium text-[var(--text-secondary)]"
        >
          Dán link YouTube (hỗ trợ 1 hoặc nhiều link mỗi dòng)
        </label>
        <div className="flex items-stretch gap-1.5">
          <textarea
            id={`yt-url-${instanceId}`}
            rows={2}
            value={urlInput}
            onKeyDown={handleTextareaKeyDown}
            onChange={(event) => {
              setUrlInput(event.target.value);
              if (formError) setFormError(null);
              if (batchNote) setBatchNote(null);
            }}
            placeholder="https://www.youtube.com/watch?v=... (dán nhiều link mỗi dòng hoặc cách bởi dấu phẩy)"
            className="min-h-[42px] min-w-0 flex-1 resize-none rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs leading-snug text-[var(--text-primary)]"
          />
          <button
            type="submit"
            disabled={isAddingTrack || queueState.queue.length >= MAX_MUSIC_QUEUE_TRACKS}
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            <span>{isAddingTrack ? 'Đang thêm...' : 'Thêm'}</span>
          </button>
        </div>
        {formError ? (
          <p role="alert" className="text-[11px] text-red-600 dark:text-red-400">
            {formError}
          </p>
        ) : null}
        {batchNote ? (
          <p role="status" className="text-[11px] text-emerald-400">
            {batchNote}
          </p>
        ) : null}
        {playerError ? (
          <p role="alert" className="text-[11px] text-amber-600 dark:text-amber-400">
            {playerError}
          </p>
        ) : null}
      </form>

      {queueState.queue.length === 0 ? (
        <div
          data-testid="yt-music-empty-state"
          className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-3 py-4 text-center"
        >
          <ListMusic className="h-5 w-5 text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-xs font-medium text-[var(--text-primary)]">
            Hàng đợi nhạc đang trống
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Dán link YouTube để phát nối tiếp và đồng bộ xuyên suốt cả Focus Mode.
          </p>
        </div>
      ) : (
        <>
          {currentTrack ? (
            <div
              data-testid="yt-now-playing"
              className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-2.5"
            >
              <div className="flex items-center gap-2.5">
                {failedThumbIds[currentTrack.id] ? (
                  <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                    <Music2 className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={currentTrack.thumbnailUrl}
                    alt={currentTrack.title}
                    onError={() =>
                      setFailedThumbIds((prev) => ({
                        ...prev,
                        [currentTrack.id]: true,
                      }))
                    }
                    className="h-10 w-14 shrink-0 rounded border border-[var(--border-subtle)] object-cover"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <p
                    title={currentTrack.title}
                    className="truncate text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {currentTrack.title}
                  </p>
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span className="truncate">{currentTrack.authorName}</span>
                    <span
                      data-testid="yt-track-counter"
                      className="tabular-nums shrink-0 rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200"
                    >
                      Bài {queueState.currentIndex + 1}/{queueState.queue.length}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-[var(--accent)] transition-[width] duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)] tabular-nums">
                  <span>{formatTrackTime(currentTimeSec)}</span>
                  <span>
                    {durationSec > 0 ? formatTrackTime(durationSec) : '--:--'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={queueState.shuffle}
                    aria-label="Phát ngẫu nhiên"
                    onClick={toggleShuffle}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs transition-colors active:scale-[0.97] ${
                      queueState.shuffle
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Shuffle className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label="Bài trước"
                    disabled={!canPlayPrev}
                    onClick={playPrev}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-primary)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <SkipBack className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label={isPlaying ? 'Tạm dừng nhạc' : 'Phát nhạc'}
                    onClick={togglePlayPause}
                    className="inline-flex h-8 w-9 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-fg)] active:scale-[0.97]"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4" strokeWidth={2} />
                    ) : (
                      <Play className="h-4 w-4" strokeWidth={2} />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label="Bài tiếp theo"
                    disabled={!canPlayNext}
                    onClick={playNext}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-primary)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <SkipForward className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label={getLoopAriaLabel(queueState.loopMode)}
                    title={getLoopAriaLabel(queueState.loopMode)}
                    onClick={cycleLoop}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs transition-colors active:scale-[0.97] ${
                      queueState.loopMode !== 'off'
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {queueState.loopMode === 'one' ? (
                      <Repeat1 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <Repeat className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
                    onClick={toggleMute}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {isMuted || queueState.volume === 0 ? (
                      <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={isMuted ? 0 : queueState.volume}
                    aria-label="Âm lượng nhạc"
                    onChange={(event) => setVolume(Number(event.target.value))}
                    className="!w-16"
                  />
                  <span className="tabular-nums w-7 text-right text-[10px] text-[var(--text-secondary)]">
                    {isMuted ? 0 : queueState.volume}%
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="tabular-nums text-[11px] font-medium text-[var(--text-secondary)]">
                Hàng đợi ({queueState.queue.length}/{MAX_MUSIC_QUEUE_TRACKS})
              </span>
              <button
                type="button"
                onClick={clearQueue}
                aria-label="Xóa toàn bộ hàng đợi"
                className="text-[11px] font-medium text-[var(--text-secondary)] hover:text-red-400"
              >
                Xóa tất cả
              </button>
            </div>

            <div
              role="list"
              aria-label="Danh sách nhạc trong hàng đợi"
              className="max-h-[190px] divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55"
            >
              {queueState.queue.map((track, idx) => {
                const isActive = idx === queueState.currentIndex;
                return (
                  <div
                    key={track.id}
                    role="listitem"
                    className={`flex items-center justify-between gap-1.5 px-2 py-1.5 text-xs ${
                      isActive ? 'bg-[var(--accent-soft)]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => playTrackAtIndex(idx)}
                      aria-label={`Phát bài ${track.title}`}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      <span className="tabular-nums w-4 shrink-0 text-[10px] text-[var(--text-secondary)]">
                        {isActive && isPlaying ? '▶' : `${idx + 1}.`}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p
                            className={`truncate text-[11px] font-medium ${
                              track.playable === false
                                ? 'text-zinc-400 line-through'
                                : isActive
                                  ? 'text-[var(--accent)]'
                                  : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {track.title}
                          </p>
                          {track.playable === false ? (
                            <span className="shrink-0 rounded border border-amber-400/35 bg-amber-500/20 px-1 py-0.5 text-[9px] font-medium text-amber-200">
                              Chặn nhúng
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-[10px] text-[var(--text-secondary)]">
                          {track.authorName}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {track.playable === false ? (
                        <button
                          type="button"
                          onClick={() => playTrackAtIndex(idx)}
                          aria-label={`Thử lại ${track.title}`}
                          title="Thử phát lại video này"
                          className="inline-flex h-6 items-center gap-0.5 rounded px-1.5 text-[10px] font-medium text-amber-300 hover:bg-amber-500/20 hover:text-amber-200"
                        >
                          <RotateCw className="h-3 w-3" strokeWidth={1.75} />
                          <span>Thử lại</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTrack(idx, 'up')}
                        aria-label={`Đẩy ${track.title} lên`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queueState.queue.length - 1}
                        onClick={() => moveTrack(idx, 'down')}
                        aria-label={`Đẩy ${track.title} xuống`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTrack(idx)}
                        aria-label={`Xóa ${track.title}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
