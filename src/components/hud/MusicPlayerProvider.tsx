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
import {
  cycleLoopMode,
  enqueueTrack,
  getNextTrackIndex,
  getPrevTrackIndex,
  normalizeQueueState,
  removeQueueTrack,
  reorderQueueTrack,
} from '@/lib/music/queue';
import { parseYouTubeUrl } from '@/lib/music/youtube';
import {
  YoutubeOembedResponseSchema,
  type ApiErrorResponse,
} from '@/lib/schemas/api';
import {
  MAX_MUSIC_QUEUE_TRACKS,
  type MusicLoopMode,
  type MusicTrackItem,
  type YoutubeMusicQueueConfig,
} from '@/lib/schemas/widgets';

interface YtPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  setVolume: (volume: number) => void;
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
  loopMode: 'off',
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

function createTrackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `yt-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `yt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface EnqueueResult {
  ok: boolean;
  title?: string;
  error?: string;
}

export interface MusicQueueContextValue {
  config: YoutubeMusicQueueConfig;
  currentTrack: MusicTrackItem | null;
  isPlaying: boolean;
  isMuted: boolean;
  isAddingTrack: boolean;
  currentTimeSec: number;
  durationSec: number;
  playerError: string | null;
  enqueueByUrl: (rawUrl: string) => Promise<EnqueueResult>;
  togglePlayPause: () => void;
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

const MusicQueueContext = createContext<MusicQueueContextValue | null>(null);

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
  }, [activeConfig, persistedConfig]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    notifyRef.current = onNotify;
  }, [onNotify]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      playerRef.current?.destroy();
      playerRef.current = null;
      playerReadyRef.current = false;
      loadedVideoIdRef.current = null;
    };
  }, []);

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

      if (reason === 'error' && failedTrack) {
        failedTrackIdsRef.current.add(failedTrack.id);
      } else {
        failedTrackIdsRef.current.clear();
      }

      const resolution = getNextTrackIndex(latest, { reason });
      if (resolution.nextIndex === null) {
        shouldPlayRef.current = false;
        setIsPlaying(false);
        setCurrentTimeSec(0);
        return;
      }

      const candidateTrack = latest.queue[resolution.nextIndex];
      if (
        reason === 'error' &&
        candidateTrack &&
        failedTrackIdsRef.current.has(candidateTrack.id)
      ) {
        failedTrackIdsRef.current.clear();
        shouldPlayRef.current = false;
        setIsPlaying(false);
        setPlayerError('Không thể phát các video trong hàng đợi.');
        notifyRef.current?.(
          'Không thể phát các video trong hàng đợi YouTube.',
          'warning',
        );
        return;
      }

      if (reason === 'error' && (failedErrorCode === 101 || failedErrorCode === 150)) {
        const skippedName = failedTrack?.title ?? 'Video';
        notifyRef.current?.(
          `"${skippedName}" bị chủ kênh chặn nhúng — tự chuyển bài tiếp theo.`,
          'warning',
        );
      }

      shouldPlayRef.current = resolution.shouldPlay;
      setIsPlaying(resolution.shouldPlay);
      setCurrentTimeSec(0);

      // Loop-one same video restart cleanly even when currentIndex doesn't change
      if (
        reason === 'ended' &&
        resolution.nextIndex === latest.currentIndex &&
        playerReadyRef.current &&
        playerRef.current
      ) {
        playerRef.current.seekTo(0, true);
        playerRef.current.playVideo();
        return;
      }

      commitConfig({
        ...latest,
        currentIndex: resolution.nextIndex,
      });
    },
    [commitConfig],
  );

  const advanceHandlerRef = useRef(handleEndedOrErrorAdvance);
  useEffect(() => {
    advanceHandlerRef.current = handleEndedOrErrorAdvance;
  }, [handleEndedOrErrorAdvance]);

  // Lazily instantiate single YouTubePlayerHost once the queue has >= 1 track
  useEffect(() => {
    if (activeConfig.queue.length === 0 || playerRef.current) {
      return;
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
  }, [activeConfig.queue.length]);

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

  // Poll playback progress ONLY while actively playing
  useEffect(() => {
    if (!isPlaying) return undefined;

    const timer = setInterval(() => {
      const player = playerRef.current;
      if (!playerReadyRef.current || !player) return;
      const cur = player.getCurrentTime();
      const dur = player.getDuration();
      if (Number.isFinite(cur) && cur >= 0) {
        setCurrentTimeSec(Math.floor(cur));
      }
      if (Number.isFinite(dur) && dur > 0) {
        setDurationSec(Math.floor(dur));
      }
    }, 500);

    return () => clearInterval(timer);
  }, [isPlaying]);

  const enqueueByUrl = useCallback(
    async (rawUrl: string): Promise<EnqueueResult> => {
      const parsed = parseYouTubeUrl(rawUrl);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }

      if (configRef.current.queue.length >= MAX_MUSIC_QUEUE_TRACKS) {
        return {
          ok: false,
          error: `Hàng đợi đã đạt tối đa ${MAX_MUSIC_QUEUE_TRACKS} bài.`,
        };
      }

      setIsAddingTrack(true);
      setPlayerError(null);
      try {
        const res = await fetch(
          `/api/music/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}`,
          { method: 'GET', cache: 'no-store' },
        );
        const rawJson: unknown = await res.json();
        if (!mountedRef.current) {
          return { ok: false, error: 'Đã hủy thao tác.' };
        }

        if (
          !res.ok ||
          (typeof rawJson === 'object' && rawJson !== null && 'error' in rawJson)
        ) {
          const errBody = rawJson as Partial<ApiErrorResponse>;
          return {
            ok: false,
            error:
              errBody.error?.message ??
              'Không thể lấy thông tin bài hát từ YouTube.',
          };
        }

        const parsedMeta = YoutubeOembedResponseSchema.safeParse(rawJson);
        if (!parsedMeta.success) {
          return {
            ok: false,
            error: 'Dữ liệu metadata YouTube không hợp lệ.',
          };
        }

        const newItem: MusicTrackItem = {
          id: createTrackId(),
          videoId: parsedMeta.data.videoId,
          title: parsedMeta.data.title,
          authorName: parsedMeta.data.authorName || 'YouTube',
          thumbnailUrl: parsedMeta.data.thumbnailUrl,
        };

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
        return { ok: true, title: newItem.title };
      } catch {
        return {
          ok: false,
          error: 'Lỗi kết nối khi lấy thông tin bài hát YouTube.',
        };
      } finally {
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

    if (playerReadyRef.current && playerRef.current) {
      if (loadedVideoIdRef.current !== track.videoId) {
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
  }, [isPlaying]);

  const playTrackAtIndex = useCallback(
    (index: number) => {
      const latest = configRef.current;
      const track = latest.queue[index];
      if (!track) return;

      failedTrackIdsRef.current.clear();
      shouldPlayRef.current = true;
      setIsPlaying(true);
      setPlayerError(null);
      setCurrentTimeSec(0);
      setDurationSec(0);

      if (index === latest.currentIndex && playerReadyRef.current && playerRef.current) {
        loadedVideoIdRef.current = track.videoId;
        playerRef.current.loadVideoById(track.videoId);
        return;
      }

      commitConfig({ ...latest, currentIndex: index });
    },
    [commitConfig],
  );

  const playNext = useCallback(() => {
    const latest = configRef.current;
    if (latest.queue.length === 0) return;

    const resolution = getNextTrackIndex(latest, { reason: 'manual' });
    if (resolution.nextIndex === null) return;

    failedTrackIdsRef.current.clear();
    shouldPlayRef.current = true;
    setIsPlaying(true);
    setPlayerError(null);
    setCurrentTimeSec(0);
    setDurationSec(0);

    if (
      resolution.nextIndex === latest.currentIndex &&
      playerReadyRef.current &&
      playerRef.current
    ) {
      playerRef.current.seekTo(0, true);
      playerRef.current.playVideo();
      return;
    }

    commitConfig({ ...latest, currentIndex: resolution.nextIndex });
  }, [commitConfig]);

  const playPrev = useCallback(() => {
    const latest = configRef.current;
    if (latest.queue.length === 0) return;

    const prevIndex = getPrevTrackIndex(latest);
    if (prevIndex === null) return;

    failedTrackIdsRef.current.clear();
    shouldPlayRef.current = true;
    setIsPlaying(true);
    setPlayerError(null);
    setCurrentTimeSec(0);
    setDurationSec(0);

    if (
      prevIndex === latest.currentIndex &&
      playerReadyRef.current &&
      playerRef.current
    ) {
      playerRef.current.seekTo(0, true);
      playerRef.current.playVideo();
      return;
    }

    commitConfig({ ...latest, currentIndex: prevIndex });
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
      setIsMuted(clamped === 0);
      if (playerReadyRef.current && playerRef.current) {
        playerRef.current.setVolume(clamped);
      }
      commitConfig({ ...configRef.current, volume: clamped });
    },
    [commitConfig],
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      if (playerReadyRef.current && playerRef.current) {
        playerRef.current.setVolume(nextMuted ? 0 : configRef.current.volume);
      }
      return nextMuted;
    });
  }, []);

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
      } else if (removingCurrent) {
        setCurrentTimeSec(0);
        setDurationSec(0);
      }
      commitConfig(next);
    },
    [commitConfig],
  );

  const clearQueue = useCallback(() => {
    shouldPlayRef.current = false;
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setDurationSec(0);
    setPlayerError(null);
    failedTrackIdsRef.current.clear();
    commitConfig({ ...configRef.current, queue: [], currentIndex: 0 });
  }, [commitConfig]);

  const contextValue = useMemo<MusicQueueContextValue>(
    () => ({
      config: activeConfig,
      currentTrack,
      isPlaying,
      isMuted,
      isAddingTrack,
      currentTimeSec,
      durationSec,
      playerError,
      enqueueByUrl,
      togglePlayPause,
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
      currentTimeSec,
      durationSec,
      playerError,
      enqueueByUrl,
      togglePlayPause,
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

  return (
    <MusicQueueContext.Provider value={contextValue}>
      {children}
      {/* Single Persistent YouTubePlayerHost mounted at root outside widgets & FocusOverlay */}
      <div
        ref={hostRef}
        data-testid="youtube-player-host"
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none fixed -left-[9999px] top-0 h-[180px] w-[320px] opacity-0"
      />
    </MusicQueueContext.Provider>
  );
}
