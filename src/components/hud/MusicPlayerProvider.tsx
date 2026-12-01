'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useDocumentVisible } from '@/hooks/useDocumentVisible';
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
import {
  fetchYouTubeTrackFromOembed,
  fetchYouTubeTracksBatch,
} from '@/lib/music/oembed-client';
import { parseMultipleYouTubeUrls, parseYouTubeUrl } from '@/lib/music/youtube';
import {
  MAX_MUSIC_QUEUE_TRACKS,
  type MusicLoopMode,
  type YoutubeMusicQueueConfig,
} from '@/lib/schemas/widgets';

interface YtPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  setVolume: (volume: number) => void;
  mute?: () => void;
  unMute?: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getIframe: () => HTMLIFrameElement | null;
  destroy: () => void;
}

interface YtPlayerConstructorOptions {
  width?: number | string;
  height?: number | string;
  videoId?: string;
  playerVars?: Record<string, number | string>;
  events?: {
    onReady?: (event: { target: YtPlayerInstance }) => void;
    onStateChange?: (event: { target: YtPlayerInstance; data: number }) => void;
    onError?: (event: { target: YtPlayerInstance; data: number }) => void;
  };
}

interface YtNamespace {
  Player: new (
    element: HTMLElement | string,
    options: YtPlayerConstructorOptions,
  ) => YtPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YtNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const DEFAULT_MUSIC_QUEUE_CONFIG: YoutubeMusicQueueConfig = {
  queue: [],
  currentIndex: 0,
  volume: 70,
  loopMode: 'all',
  shuffle: false,
};

const YT_IFRAME_API_URL = 'https://www.youtube.com/iframe_api';

let ytApiPromise: Promise<YtNamespace | null> | null = null;

function loadYouTubeIframeApi(): Promise<YtNamespace | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YtNamespace | null>((resolve) => {
    const existingHandler = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      existingHandler?.();
      resolve(window.YT ?? null);
    };

    const alreadyInjected = document.querySelector<HTMLScriptElement>(
      `script[src="${YT_IFRAME_API_URL}"]`,
    );
    if (!alreadyInjected) {
      const script = document.createElement('script');
      script.src = YT_IFRAME_API_URL;
      script.async = true;
      const activeNonce = document
        .querySelector('script[nonce]')
        ?.getAttribute('nonce');
      if (activeNonce) {
        script.setAttribute('nonce', activeNonce);
      }
      script.onerror = () => {
        ytApiPromise = null;
        resolve(null);
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export interface EnqueueResult {
  ok: boolean;
  title?: string;
  error?: string;
}

export interface EnqueueBatchResult {
  ok: boolean;
  addedCount: number;
  duplicateCount: number;
  invalidCount: number;
  failedCount: number;
  message?: string;
  error?: string;
}

export interface MusicQueueContextValue {
  config: YoutubeMusicQueueConfig;
  currentTrack: YoutubeMusicQueueConfig['queue'][number] | null;
  isPlaying: boolean;
  isMuted: boolean;
  isAddingTrack: boolean;
  canPlayNext: boolean;
  canPlayPrev: boolean;
  playerError: string | null;
  enqueueByUrl: (rawUrl: string) => Promise<EnqueueResult>;
  enqueueBatch: (rawInput: string) => Promise<EnqueueBatchResult>;
  togglePlayPause: () => void;
  pause: () => void;
  playTrackAtIndex: (index: number) => void;
  playNext: () => void;
  playPrev: () => void;
  cycleLoop: () => void;
  toggleShuffle: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  seekToRatio: (ratio: number) => void;
  moveTrack: (index: number, direction: 'up' | 'down') => void;
  removeTrack: (index: number) => void;
  clearQueue: () => void;
}

export interface MusicProgressContextValue {
  currentTimeSec: number;
  durationSec: number;
}

const MusicQueueContext = createContext<MusicQueueContextValue | null>(null);
const MusicProgressContext = createContext<MusicProgressContextValue | null>(null);

export function useMusicQueue(): MusicQueueContextValue {
  const ctx = useContext(MusicQueueContext);
  if (!ctx) {
    throw new Error('useMusicQueue must be used within MusicPlayerProvider');
  }
  return ctx;
}

export function useOptionalMusicQueue(): MusicQueueContextValue | null {
  return useContext(MusicQueueContext);
}

export function useMusicProgress(): MusicProgressContextValue {
  const ctx = useContext(MusicProgressContext);
  if (!ctx) {
    throw new Error('useMusicProgress must be used within MusicPlayerProvider');
  }
  return ctx;
}

export function useOptionalMusicProgress(): MusicProgressContextValue | null {
  return useContext(MusicProgressContext);
}

export interface MusicPlayerProviderProps {
  persistedConfig: YoutubeMusicQueueConfig | null;
  onPersistConfig: (next: YoutubeMusicQueueConfig) => void;
  onNotify?: (message: string, tone?: 'info' | 'warning' | 'error') => void;
  children: ReactNode;
}

export function MusicPlayerProvider({
  persistedConfig,
  onPersistConfig,
  onNotify,
  children,
}: MusicPlayerProviderProps) {
  const isDocVisible = useDocumentVisible();
  const [fallbackConfig, setFallbackConfig] = useState<YoutubeMusicQueueConfig>(
    DEFAULT_MUSIC_QUEUE_CONFIG,
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isAddingTrack, setIsAddingTrack] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [playerReadyVersion, setPlayerReadyVersion] = useState(0);

  const activeConfig = useMemo(
    () => normalizeQueueState(persistedConfig ?? fallbackConfig),
    [persistedConfig, fallbackConfig],
  );

  const currentTrack = activeConfig.queue[activeConfig.currentIndex] ?? null;

  const configRef = useRef(activeConfig);
  const hasPersistedRef = useRef(Boolean(persistedConfig));
  const shouldPlayRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  const lastNonZeroVolumeRef = useRef(
    activeConfig.volume > 0 ? activeConfig.volume : 60,
  );
  const isAddingRef = useRef(false);
  const lastNavigationDirectionRef = useRef<'next' | 'prev'>('next');
  const mountedRef = useRef(true);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YtPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const loadedVideoIdRef = useRef<string | null>(null);
  const failedTrackIdsRef = useRef<Set<string>>(new Set());
  const notifyRef = useRef(onNotify);

  useEffect(() => {
    configRef.current = activeConfig;
    hasPersistedRef.current = Boolean(persistedConfig);
    if (activeConfig.volume > 0) {
      lastNonZeroVolumeRef.current = activeConfig.volume;
    }
  }, [activeConfig, persistedConfig]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    notifyRef.current = onNotify;
  }, [onNotify]);

  const destroyPlayerHost = useCallback(() => {
    if (playerRef.current) {
      try {
        playerRef.current.destroy();
      } catch {
        // Ignore YouTube iframe teardown errors if host already detached
      }
      playerRef.current = null;
    }
    playerReadyRef.current = false;
    loadedVideoIdRef.current = null;
    hostRef.current?.replaceChildren();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      destroyPlayerHost();
    };
  }, [destroyPlayerHost]);

  const commitConfig = useCallback(
    (next: YoutubeMusicQueueConfig) => {
      const normalized = normalizeQueueState(next);
      configRef.current = normalized;
      if (hasPersistedRef.current || normalized.queue.length > 0) {
        onPersistConfig(normalized);
      } else {
        setFallbackConfig(normalized);
      }
    },
    [onPersistConfig],
  );

  const handleEndedOrErrorAdvance = useCallback(
    (reason: 'ended' | 'error', failedErrorCode?: number) => {
      const latest = configRef.current;
      const failedTrack = latest.queue[latest.currentIndex];
      let workingState = latest;

      if (reason === 'error' && failedTrack) {
        failedTrackIdsRef.current.add(failedTrack.id);
        workingState = {
          ...latest,
          queue: latest.queue.map((item, idx) =>
            idx === latest.currentIndex ? { ...item, playable: false } : item,
          ),
        };
      } else {
        failedTrackIdsRef.current.clear();
        lastNavigationDirectionRef.current = 'next';
      }

      const direction =
        reason === 'error' ? lastNavigationDirectionRef.current : 'next';

      let nextIdx: number | null = null;
      let shouldPlay = false;

      if (direction === 'prev') {
        nextIdx = getPrevTrackIndex(workingState, { reason: 'error' });
        shouldPlay = nextIdx !== null;
      } else {
        const resolution = getNextTrackIndex(workingState, { reason });
        nextIdx = resolution.nextIndex;
        shouldPlay = resolution.shouldPlay;
      }

      if (nextIdx === null) {
        shouldPlayRef.current = false;
        setIsPlaying(false);
        setCurrentTimeSec(0);
        if (reason === 'error') {
          setPlayerError('Không thể phát các video trong hàng đợi.');
          commitConfig(workingState);
        }
        return;
      }

      const candidateTrack = workingState.queue[nextIdx];
      if (
        reason === 'error' &&
        candidateTrack &&
        (failedTrackIdsRef.current.has(candidateTrack.id) ||
          candidateTrack.playable === false)
      ) {
        failedTrackIdsRef.current.clear();
        shouldPlayRef.current = false;
        setIsPlaying(false);
        setPlayerError('Không thể phát các video trong hàng đợi.');
        commitConfig(workingState);
        notifyRef.current?.(
          'Không thể phát các video trong hàng đợi YouTube.',
          'warning',
        );
        return;
      }

      if (
        reason === 'error' &&
        (failedErrorCode === 101 || failedErrorCode === 150)
      ) {
        const skippedName = failedTrack?.title ?? 'Video';
        notifyRef.current?.(
          `"${skippedName}" bị chủ kênh chặn nhúng — tự bỏ qua bài này.`,
          'warning',
        );
      }

      shouldPlayRef.current = shouldPlay;
      setIsPlaying(shouldPlay);
      setCurrentTimeSec(0);

      // Loop-one same video restart cleanly even when currentIndex doesn't change
      if (
        reason === 'ended' &&
        nextIdx === workingState.currentIndex &&
        playerReadyRef.current &&
        playerRef.current
      ) {
        playerRef.current.seekTo(0, true);
        playerRef.current.playVideo();
        return;
      }

      const nextState: YoutubeMusicQueueConfig = {
        ...workingState,
        currentIndex: nextIdx,
      };
      commitConfig(nextState);

      if (
        candidateTrack &&
        shouldPlay &&
        playerReadyRef.current &&
        playerRef.current
      ) {
        loadedVideoIdRef.current = candidateTrack.videoId;
        playerRef.current.loadVideoById(candidateTrack.videoId);
      }
    },
    [commitConfig],
  );

  const advanceHandlerRef = useRef(handleEndedOrErrorAdvance);
  useEffect(() => {
    advanceHandlerRef.current = handleEndedOrErrorAdvance;
  }, [handleEndedOrErrorAdvance]);

  // Lazily instantiate single YouTubePlayerHost once queue has >= 1 track; destroy & reclaim subframe RAM when empty
  useEffect(() => {
    if (activeConfig.queue.length === 0) {
      destroyPlayerHost();
      return undefined;
    }
    if (playerRef.current) {
      return undefined;
    }

    let cancelled = false;

    void loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !mountedRef.current || !YT?.Player || !hostRef.current) {
        return;
      }
      if (playerRef.current) {
        return;
      }

      const initialTrack =
        configRef.current.queue[configRef.current.currentIndex] ?? null;

      const mountTarget = document.createElement('div');
      hostRef.current.replaceChildren(mountTarget);

      playerRef.current = new YT.Player(mountTarget, {
        width: 320,
        height: 180,
        videoId: initialTrack?.videoId,
        playerVars: {
          autoplay: shouldPlayRef.current ? 1 : 0,
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          ...(typeof window !== 'undefined' && window.location.origin.startsWith('http')
            ? { origin: window.location.origin }
            : {}),
        },
        events: {
          onReady: (event) => {
            if (!mountedRef.current) return;
            playerReadyRef.current = true;
            const iframeEl = event.target.getIframe();
            if (iframeEl) {
              iframeEl.setAttribute('title', 'Trình phát nhạc YouTube nền');
              iframeEl.setAttribute('tabindex', '-1');
            }
            const vol = isMutedRef.current ? 0 : configRef.current.volume;
            if (vol === 0) {
              event.target.mute?.();
            } else {
              event.target.unMute?.();
            }
            event.target.setVolume(vol);

            const readyTrack =
              configRef.current.queue[configRef.current.currentIndex];
            if (readyTrack) {
              loadedVideoIdRef.current = readyTrack.videoId;
              if (shouldPlayRef.current) {
                event.target.loadVideoById(readyTrack.videoId);
              } else {
                event.target.cueVideoById(readyTrack.videoId);
              }
            }
            setPlayerReadyVersion((v) => v + 1);
          },
          onStateChange: (event) => {
            if (!mountedRef.current) return;
            const states = window.YT?.PlayerState;
            const playingState = states?.PLAYING ?? 1;
            const pausedState = states?.PAUSED ?? 2;
            const endedState = states?.ENDED ?? 0;

            if (event.data === playingState) {
              failedTrackIdsRef.current.clear();
              setPlayerError(null);
              setIsPlaying(true);
              const d = event.target.getDuration();
              if (Number.isFinite(d) && d > 0) {
                setDurationSec(Math.round(d));
              }
            } else if (event.data === pausedState) {
              if (!shouldPlayRef.current) {
                setIsPlaying(false);
              }
            } else if (event.data === endedState) {
              advanceHandlerRef.current('ended');
            }
          },
          onError: (event) => {
            if (!mountedRef.current) return;
            advanceHandlerRef.current('error', event.data);
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeConfig.queue.length, destroyPlayerHost]);

  // Keep player synchronized with active track when queue index changes
  useEffect(() => {
    const player = playerRef.current;
    if (!playerReadyRef.current || !player) return;

    if (!currentTrack) {
      loadedVideoIdRef.current = null;
      player.stopVideo();
      return;
    }

    if (loadedVideoIdRef.current !== currentTrack.videoId) {
      loadedVideoIdRef.current = currentTrack.videoId;
      if (shouldPlayRef.current) {
        player.loadVideoById(currentTrack.videoId);
      } else {
        player.cueVideoById(currentTrack.videoId);
      }
    }
  }, [currentTrack, playerReadyVersion]);

  // Keep volume synchronized without touching video playback
  useEffect(() => {
    const player = playerRef.current;
    if (!playerReadyRef.current || !player) return;
    player.setVolume(isMuted ? 0 : activeConfig.volume);
  }, [activeConfig.volume, isMuted, playerReadyVersion]);

  // Poll playback progress ONLY while actively playing and tab/Side Panel is visible
  useEffect(() => {
    if (!isPlaying || !isDocVisible) return undefined;

    const syncProgress = () => {
      const player = playerRef.current;
      if (!playerReadyRef.current || !player) return;
      const cur = player.getCurrentTime();
      const dur = player.getDuration();
      if (Number.isFinite(cur) && cur >= 0) {
        const flooredCur = Math.floor(cur);
        setCurrentTimeSec((prev) => (prev === flooredCur ? prev : flooredCur));
      }
      if (Number.isFinite(dur) && dur > 0) {
        const flooredDur = Math.floor(dur);
        setDurationSec((prev) => (prev === flooredDur ? prev : flooredDur));
      }
    };

    const resumeSyncTimer = setTimeout(syncProgress, 0);
    const timer = setInterval(syncProgress, 500);

    return () => {
      clearTimeout(resumeSyncTimer);
      clearInterval(timer);
    };
  }, [isPlaying, isDocVisible]);

  const enqueueByUrl = useCallback(
    async (rawUrl: string): Promise<EnqueueResult> => {
      const parsed = parseYouTubeUrl(rawUrl);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }

      if (isAddingRef.current) {
        return {
          ok: false,
          error: 'Đang thêm bài hát, vui lòng đợi giây lát...',
        };
      }

      if (configRef.current.queue.length >= MAX_MUSIC_QUEUE_TRACKS) {
        return {
          ok: false,
          error: `Hàng đợi đã đạt tối đa ${MAX_MUSIC_QUEUE_TRACKS} bài.`,
        };
      }

      isAddingRef.current = true;
      setIsAddingTrack(true);
      setPlayerError(null);
      try {
        const fetched = await fetchYouTubeTrackFromOembed(parsed.canonicalUrl);
        if (!mountedRef.current) {
          return { ok: false, error: 'Đã hủy thao tác.' };
        }
        if (!fetched.ok) {
          return { ok: false, error: fetched.error };
        }

        const newItem = fetched.item;
        const wasEmpty = configRef.current.queue.length === 0;
        const nextResult = enqueueTrack(configRef.current, newItem);
        if (!nextResult.ok) {
          return { ok: false, error: nextResult.error };
        }

        if (wasEmpty) {
          shouldPlayRef.current = true;
          setIsPlaying(true);
          setCurrentTimeSec(0);
          setDurationSec(0);
        }

        commitConfig(nextResult.state);

        if (wasEmpty && playerReadyRef.current && playerRef.current) {
          loadedVideoIdRef.current = newItem.videoId;
          playerRef.current.loadVideoById(newItem.videoId);
        }

        return { ok: true, title: newItem.title };
      } finally {
        isAddingRef.current = false;
        if (mountedRef.current) {
          setIsAddingTrack(false);
        }
      }
    },
    [commitConfig],
  );

  const enqueueBatch = useCallback(
    async (rawInput: string): Promise<EnqueueBatchResult> => {
      if (isAddingRef.current) {
        return {
          ok: false,
          addedCount: 0,
          duplicateCount: 0,
          invalidCount: 0,
          failedCount: 0,
          error: 'Đang thêm bài hát, vui lòng đợi giây lát...',
        };
      }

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

      const snapshotBeforeFetch = configRef.current;
      const availableSlots =
        MAX_MUSIC_QUEUE_TRACKS - snapshotBeforeFetch.queue.length;
      if (availableSlots <= 0) {
        return {
          ok: false,
          addedCount: 0,
          duplicateCount: 0,
          invalidCount,
          failedCount: 0,
          error: `Hàng đợi đã đạt tối đa ${MAX_MUSIC_QUEUE_TRACKS} bài.`,
        };
      }

      const existingIds = new Set(snapshotBeforeFetch.queue.map((t) => t.videoId));
      const nonDuplicates = validUrls.filter(
        (item) => !existingIds.has(item.videoId),
      );
      const duplicateCount = validUrls.length - nonDuplicates.length;

      if (nonDuplicates.length === 0) {
        return {
          ok: false,
          addedCount: 0,
          duplicateCount,
          invalidCount,
          failedCount: 0,
          error:
            duplicateCount === 1
              ? 'Bài hát này đã có trong hàng đợi.'
              : 'Tất cả bài hát vừa dán đã có trong hàng đợi.',
        };
      }

      const targetBatch = nonDuplicates.slice(0, availableSlots);
      isAddingRef.current = true;
      setIsAddingTrack(true);
      setPlayerError(null);

      try {
        const { items, errors } = await fetchYouTubeTracksBatch(
          targetBatch.map((entry) => entry.canonicalUrl),
          { concurrency: 3 },
        );

        if (!mountedRef.current) {
          return {
            ok: false,
            addedCount: 0,
            duplicateCount,
            invalidCount,
            failedCount: errors.length,
            error: 'Đã hủy thao tác.',
          };
        }

        if (items.length === 0) {
          return {
            ok: false,
            addedCount: 0,
            duplicateCount,
            invalidCount,
            failedCount: errors.length,
            error: errors[0] ?? 'Không thể lấy thông tin bài hát từ YouTube.',
          };
        }

        let latestState = configRef.current;
        const wasEmpty = latestState.queue.length === 0;
        let actualAdded = 0;

        for (const item of items) {
          const appended = enqueueTrack(latestState, item);
          if (!appended.ok) break;
          latestState = appended.state;
          actualAdded += 1;
        }

        if (wasEmpty && actualAdded > 0) {
          shouldPlayRef.current = true;
          setIsPlaying(true);
          setCurrentTimeSec(0);
          setDurationSec(0);
        }

        commitConfig(latestState);

        if (wasEmpty && items[0] && playerReadyRef.current && playerRef.current) {
          loadedVideoIdRef.current = items[0].videoId;
          playerRef.current.loadVideoById(items[0].videoId);
        }

        const skippedCount = duplicateCount + invalidCount + errors.length;
        const message =
          actualAdded > 1 || skippedCount > 0
            ? `Đã thêm ${actualAdded} bài${
                skippedCount > 0 ? ` (bỏ qua ${skippedCount} link trùng/lỗi)` : ''
              }.`
            : undefined;

        return {
          ok: true,
          addedCount: actualAdded,
          duplicateCount,
          invalidCount,
          failedCount: errors.length,
          message,
        };
      } finally {
        isAddingRef.current = false;
        if (mountedRef.current) {
          setIsAddingTrack(false);
        }
      }
    },
    [commitConfig],
  );

  const togglePlayPause = useCallback(() => {
    const latest = configRef.current;
    const track = latest.queue[latest.currentIndex];
    if (!track) return;

    const nextPlay = !isPlaying;
    shouldPlayRef.current = nextPlay;
    setIsPlaying(nextPlay);
    setPlayerError(null);

    let needsForceReload = loadedVideoIdRef.current !== track.videoId;
    if (nextPlay) {
      failedTrackIdsRef.current.clear();
      if (track.playable === false) {
        const retried = setTrackPlayable(latest, latest.currentIndex, true);
        commitConfig(retried);
        needsForceReload = true;
      }
    }

    if (playerReadyRef.current && playerRef.current) {
      if (needsForceReload) {
        loadedVideoIdRef.current = track.videoId;
        if (nextPlay) {
          playerRef.current.loadVideoById(track.videoId);
        } else {
          playerRef.current.cueVideoById(track.videoId);
        }
      } else if (nextPlay) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    }
  }, [commitConfig, isPlaying]);

  const pause = useCallback(() => {
    shouldPlayRef.current = false;
    setIsPlaying(false);
    setPlayerError(null);
    if (playerReadyRef.current && playerRef.current) {
      playerRef.current.pauseVideo();
    }
  }, []);

  const playTrackAtIndex = useCallback(
    (index: number) => {
      const latest = configRef.current;
      const track = latest.queue[index];
      if (!track) return;

      lastNavigationDirectionRef.current = 'next';
      failedTrackIdsRef.current.clear();
      shouldPlayRef.current = true;
      setIsPlaying(true);
      setPlayerError(null);
      setCurrentTimeSec(0);
      setDurationSec(0);

      const retried = setTrackPlayable(latest, index, true);
      const nextState: YoutubeMusicQueueConfig = {
        ...retried,
        currentIndex: index,
      };
      commitConfig(nextState);

      if (playerReadyRef.current && playerRef.current) {
        loadedVideoIdRef.current = track.videoId;
        playerRef.current.loadVideoById(track.videoId);
      }
    },
    [commitConfig],
  );

  const playNext = useCallback(() => {
    const latest = configRef.current;
    if (latest.queue.length === 0) return;

    const resolution = getNextTrackIndex(latest, { reason: 'manual' });
    if (
      resolution.nextIndex === null ||
      (!resolution.shouldPlay && latest.loopMode === 'off')
    ) {
      return;
    }

    lastNavigationDirectionRef.current = 'next';
    failedTrackIdsRef.current.clear();
    shouldPlayRef.current = true;
    setIsPlaying(true);
    setPlayerError(null);
    setCurrentTimeSec(0);
    setDurationSec(0);

    if (resolution.nextIndex === latest.currentIndex) {
      if (playerReadyRef.current && playerRef.current) {
        const stayTrack = latest.queue[latest.currentIndex];
        if (stayTrack) {
          loadedVideoIdRef.current = stayTrack.videoId;
        }
        playerRef.current.seekTo(0, true);
        playerRef.current.playVideo();
      }
      return;
    }

    const nextState: YoutubeMusicQueueConfig = {
      ...latest,
      currentIndex: resolution.nextIndex,
    };
    commitConfig(nextState);

    const targetTrack = nextState.queue[nextState.currentIndex];
    if (targetTrack && playerReadyRef.current && playerRef.current) {
      loadedVideoIdRef.current = targetTrack.videoId;
      playerRef.current.loadVideoById(targetTrack.videoId);
    }
  }, [commitConfig]);

  const playPrev = useCallback(() => {
    const latest = configRef.current;
    if (latest.queue.length === 0) return;

    const prevIndex = getPrevTrackIndex(latest, { reason: 'manual' });
    if (
      prevIndex === null ||
      (prevIndex === latest.currentIndex && latest.loopMode === 'off')
    ) {
      return;
    }

    lastNavigationDirectionRef.current = 'prev';
    failedTrackIdsRef.current.clear();
    shouldPlayRef.current = true;
    setIsPlaying(true);
    setPlayerError(null);
    setCurrentTimeSec(0);
    setDurationSec(0);

    if (prevIndex === latest.currentIndex) {
      if (playerReadyRef.current && playerRef.current) {
        const stayTrack = latest.queue[latest.currentIndex];
        if (stayTrack) {
          loadedVideoIdRef.current = stayTrack.videoId;
        }
        playerRef.current.seekTo(0, true);
        playerRef.current.playVideo();
      }
      return;
    }

    const nextState: YoutubeMusicQueueConfig = {
      ...latest,
      currentIndex: prevIndex,
    };
    commitConfig(nextState);

    const targetTrack = nextState.queue[nextState.currentIndex];
    if (targetTrack && playerReadyRef.current && playerRef.current) {
      loadedVideoIdRef.current = targetTrack.videoId;
      playerRef.current.loadVideoById(targetTrack.videoId);
    }
  }, [commitConfig]);

  const cycleLoop = useCallback(() => {
    const latest = configRef.current;
    const nextLoop: MusicLoopMode = cycleLoopMode(latest.loopMode);
    commitConfig({ ...latest, loopMode: nextLoop });
  }, [commitConfig]);

  const toggleShuffle = useCallback(() => {
    const latest = configRef.current;
    commitConfig({ ...latest, shuffle: !latest.shuffle });
  }, [commitConfig]);

  const setVolume = useCallback(
    (volume: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(volume)));
      if (clamped > 0) {
        lastNonZeroVolumeRef.current = clamped;
      }
      const nextMuted = clamped === 0;
      isMutedRef.current = nextMuted;
      setIsMuted(nextMuted);
      if (playerReadyRef.current && playerRef.current) {
        if (nextMuted) {
          playerRef.current.mute?.();
        } else {
          playerRef.current.unMute?.();
        }
        playerRef.current.setVolume(clamped);
      }
      commitConfig({ ...configRef.current, volume: clamped });
    },
    [commitConfig],
  );

  const toggleMute = useCallback(() => {
    const currentlySilent = isMutedRef.current || configRef.current.volume === 0;
    if (currentlySilent) {
      const savedVol = lastNonZeroVolumeRef.current;
      const restoredVolume = savedVol > 0 ? savedVol : 30;
      lastNonZeroVolumeRef.current = restoredVolume;
      isMutedRef.current = false;
      setIsMuted(false);
      if (playerReadyRef.current && playerRef.current) {
        playerRef.current.unMute?.();
        playerRef.current.setVolume(restoredVolume);
      }
      if (configRef.current.volume !== restoredVolume) {
        commitConfig({ ...configRef.current, volume: restoredVolume });
      }
      return;
    }

    isMutedRef.current = true;
    setIsMuted(true);
    if (playerReadyRef.current && playerRef.current) {
      playerRef.current.mute?.();
      playerRef.current.setVolume(0);
    }
  }, [commitConfig]);

  const seekToRatio = useCallback((ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    const player = playerRef.current;
    if (!playerReadyRef.current || !player) return;
    const dur = player.getDuration();
    if (Number.isFinite(dur) && dur > 0) {
      const targetSec = Math.floor(clamped * dur);
      player.seekTo(targetSec, true);
      setCurrentTimeSec(targetSec);
      setDurationSec(Math.floor(dur));
    }
  }, []);

  const moveTrack = useCallback(
    (index: number, direction: 'up' | 'down') => {
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      const next = reorderQueueTrack(configRef.current, index, targetIndex);
      commitConfig(next);
    },
    [commitConfig],
  );

  const removeTrack = useCallback(
    (index: number) => {
      const latest = configRef.current;
      const removingCurrent = index === latest.currentIndex;
      const next = removeQueueTrack(latest, index);
      if (next.queue.length === 0) {
        shouldPlayRef.current = false;
        setIsPlaying(false);
        setCurrentTimeSec(0);
        setDurationSec(0);
        destroyPlayerHost();
      } else if (removingCurrent) {
        setCurrentTimeSec(0);
        setDurationSec(0);
      }
      commitConfig(next);
    },
    [commitConfig, destroyPlayerHost],
  );

  const clearQueue = useCallback(() => {
    shouldPlayRef.current = false;
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setDurationSec(0);
    setPlayerError(null);
    failedTrackIdsRef.current.clear();
    destroyPlayerHost();
    commitConfig({ ...configRef.current, queue: [], currentIndex: 0 });
  }, [commitConfig, destroyPlayerHost]);

  const canPlayNext = canNavigateNext(activeConfig);
  const canPlayPrev = canNavigatePrev(activeConfig);

  const contextValue = useMemo<MusicQueueContextValue>(
    () => ({
      config: activeConfig,
      currentTrack,
      isPlaying,
      isMuted,
      isAddingTrack,
      canPlayNext,
      canPlayPrev,
      playerError,
      enqueueByUrl,
      enqueueBatch,
      togglePlayPause,
      pause,
      playTrackAtIndex,
      playNext,
      playPrev,
      cycleLoop,
      toggleShuffle,
      setVolume,
      toggleMute,
      seekToRatio,
      moveTrack,
      removeTrack,
      clearQueue,
    }),
    [
      activeConfig,
      currentTrack,
      isPlaying,
      isMuted,
      isAddingTrack,
      canPlayNext,
      canPlayPrev,
      playerError,
      enqueueByUrl,
      enqueueBatch,
      togglePlayPause,
      pause,
      playTrackAtIndex,
      playNext,
      playPrev,
      cycleLoop,
      toggleShuffle,
      setVolume,
      toggleMute,
      seekToRatio,
      moveTrack,
      removeTrack,
      clearQueue,
    ],
  );

  const progressValue = useMemo<MusicProgressContextValue>(
    () => ({
      currentTimeSec,
      durationSec,
    }),
    [currentTimeSec, durationSec],
  );

  return (
    <MusicQueueContext.Provider value={contextValue}>
      <MusicProgressContext.Provider value={progressValue}>
        {children}
        {/* Single Persistent YouTubePlayerHost mounted at root outside widgets & FocusOverlay */}
        <div
          ref={hostRef}
          data-testid="youtube-player-host"
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none fixed -left-[9999px] top-0 h-[180px] w-[320px] opacity-0"
        />
      </MusicProgressContext.Provider>
    </MusicQueueContext.Provider>
  );
}
