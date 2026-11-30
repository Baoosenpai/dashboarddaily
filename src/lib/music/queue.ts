import {
  MAX_MUSIC_QUEUE_TRACKS,
  type MusicLoopMode,
  type MusicTrackItem,
  type YoutubeMusicQueueConfig,
} from '@/lib/schemas/widgets';

export interface NextTrackResolution {
  nextIndex: number | null;
  shouldPlay: boolean;
}

export function normalizeQueueState(
  config: YoutubeMusicQueueConfig,
): YoutubeMusicQueueConfig {
  const boundedQueue = config.queue.slice(0, MAX_MUSIC_QUEUE_TRACKS);
  const clampedIndex =
    boundedQueue.length === 0
      ? 0
      : Math.max(0, Math.min(boundedQueue.length - 1, config.currentIndex));

  return {
    queue: boundedQueue,
    currentIndex: clampedIndex,
    volume: Math.max(0, Math.min(100, Math.round(config.volume))),
    loopMode: config.loopMode,
    shuffle: Boolean(config.shuffle),
  };
}

export function cycleLoopMode(current: MusicLoopMode): MusicLoopMode {
  switch (current) {
    case 'off':
      return 'all';
    case 'all':
      return 'one';
    case 'one':
      return 'off';
  }
}

export function getNextTrackIndex(
  state: Pick<YoutubeMusicQueueConfig, 'queue' | 'currentIndex' | 'loopMode' | 'shuffle'>,
  options?: {
    reason?: 'ended' | 'error' | 'manual';
    rng?: () => number;
  },
): NextTrackResolution {
  const count = state.queue.length;
  if (count === 0) {
    return { nextIndex: null, shouldPlay: false };
  }

  const currentIdx = Math.max(0, Math.min(count - 1, state.currentIndex));
  const reason = options?.reason ?? 'manual';

  // Loop-one repeats the same track ONLY on natural end, never on embed error (101/150)
  if (reason === 'ended' && state.loopMode === 'one') {
    return { nextIndex: currentIdx, shouldPlay: true };
  }

  if (state.shuffle && count > 1) {
    const rng = options?.rng ?? Math.random;
    const rawPick = Math.floor(Math.max(0, Math.min(0.999999, rng())) * (count - 1));
    const nextIdx = rawPick >= currentIdx ? rawPick + 1 : rawPick;
    return { nextIndex: nextIdx, shouldPlay: true };
  }

  if (currentIdx + 1 < count) {
    return { nextIndex: currentIdx + 1, shouldPlay: true };
  }

  if (state.loopMode === 'all') {
    return { nextIndex: 0, shouldPlay: true };
  }

  // Reached end of queue with loop off
  if (reason === 'manual' && count > 0) {
    return { nextIndex: currentIdx, shouldPlay: false };
  }

  return { nextIndex: null, shouldPlay: false };
}

export function getPrevTrackIndex(
  state: Pick<YoutubeMusicQueueConfig, 'queue' | 'currentIndex' | 'loopMode'>,
): number | null {
  const count = state.queue.length;
  if (count === 0) return null;

  const currentIdx = Math.max(0, Math.min(count - 1, state.currentIndex));
  if (currentIdx > 0) {
    return currentIdx - 1;
  }

  if (state.loopMode === 'all') {
    return count - 1;
  }

  return 0;
}

export function enqueueTrack(
  state: YoutubeMusicQueueConfig,
  track: MusicTrackItem,
): { ok: true; state: YoutubeMusicQueueConfig } | { ok: false; error: string } {
  const normalized = normalizeQueueState(state);
  if (normalized.queue.length >= MAX_MUSIC_QUEUE_TRACKS) {
    return {
      ok: false,
      error: `Hàng đợi tối đa ${MAX_MUSIC_QUEUE_TRACKS} bài.`,
    };
  }

  const nextQueue = [...normalized.queue, track];
  return {
    ok: true,
    state: {
      ...normalized,
      queue: nextQueue,
      currentIndex: normalized.queue.length === 0 ? 0 : normalized.currentIndex,
    },
  };
}

export function removeQueueTrack(
  state: YoutubeMusicQueueConfig,
  removeIndex: number,
): YoutubeMusicQueueConfig {
  const normalized = normalizeQueueState(state);
  if (removeIndex < 0 || removeIndex >= normalized.queue.length) {
    return normalized;
  }

  const nextQueue = normalized.queue.filter((_item, idx) => idx !== removeIndex);
  if (nextQueue.length === 0) {
    return { ...normalized, queue: [], currentIndex: 0 };
  }

  let nextIndex = normalized.currentIndex;
  if (removeIndex < normalized.currentIndex) {
    nextIndex = normalized.currentIndex - 1;
  } else if (normalized.currentIndex >= nextQueue.length) {
    nextIndex = nextQueue.length - 1;
  }

  return {
    ...normalized,
    queue: nextQueue,
    currentIndex: Math.max(0, nextIndex),
  };
}

export function reorderQueueTrack(
  state: YoutubeMusicQueueConfig,
  fromIndex: number,
  toIndex: number,
): YoutubeMusicQueueConfig {
  const normalized = normalizeQueueState(state);
  const count = normalized.queue.length;
  if (
    fromIndex < 0 ||
    fromIndex >= count ||
    toIndex < 0 ||
    toIndex >= count ||
    fromIndex === toIndex
  ) {
    return normalized;
  }

  const activeId = normalized.queue[normalized.currentIndex]?.id;
  const nextQueue = [...normalized.queue];
  const [moved] = nextQueue.splice(fromIndex, 1);
  if (!moved) return normalized;
  nextQueue.splice(toIndex, 0, moved);

  const nextCurrentIndex = activeId
    ? Math.max(
        0,
        nextQueue.findIndex((item) => item.id === activeId),
      )
    : normalized.currentIndex;

  return {
    ...normalized,
    queue: nextQueue,
    currentIndex: nextCurrentIndex,
  };
}
