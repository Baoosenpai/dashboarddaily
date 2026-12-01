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

function isPlayableTrack(track: MusicTrackItem | undefined): boolean {
  return Boolean(track && track.playable !== false);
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

  // Loop-one repeats the same track ONLY on natural end when still playable, never on embed error (101/150)
  if (
    reason === 'ended' &&
    state.loopMode === 'one' &&
    isPlayableTrack(state.queue[currentIdx])
  ) {
    return { nextIndex: currentIdx, shouldPlay: true };
  }

  if (state.shuffle && count > 1) {
    const candidates: number[] = [];
    for (let i = 0; i < count; i += 1) {
      if (i !== currentIdx && isPlayableTrack(state.queue[i])) {
        candidates.push(i);
      }
    }
    if (candidates.length === 0) {
      return { nextIndex: null, shouldPlay: false };
    }
    const rng = options?.rng ?? Math.random;
    const pickedSlot = Math.floor(
      Math.max(0, Math.min(0.999999, rng())) * candidates.length,
    );
    const nextIdx = candidates[pickedSlot] ?? candidates[0] ?? null;
    if (nextIdx !== null) {
      return { nextIndex: nextIdx, shouldPlay: true };
    }
  }

  // Forward scan respecting playable tracks and loopMode wrap rules
  const maxSteps = state.loopMode === 'all' ? count - 1 : count - 1 - currentIdx;
  for (let step = 1; step <= maxSteps; step += 1) {
    const candidateIdx = (currentIdx + step) % count;
    if (isPlayableTrack(state.queue[candidateIdx])) {
      return { nextIndex: candidateIdx, shouldPlay: true };
    }
  }

  // Reached end of queue with loop off (or no subsequent playable tracks)
  if (reason === 'manual' && count > 0) {
    return { nextIndex: currentIdx, shouldPlay: false };
  }

  return { nextIndex: null, shouldPlay: false };
}

export function getPrevTrackIndex(
  state: Pick<YoutubeMusicQueueConfig, 'queue' | 'currentIndex' | 'loopMode'>,
  options?: {
    reason?: 'manual' | 'error';
  },
): number | null {
  const count = state.queue.length;
  if (count === 0) return null;

  const currentIdx = Math.max(0, Math.min(count - 1, state.currentIndex));
  const reason = options?.reason ?? 'manual';

  // Backward scan respecting playable tracks and loopMode wrap rules
  const maxSteps = state.loopMode === 'all' ? count - 1 : currentIdx;
  for (let step = 1; step <= maxSteps; step += 1) {
    const candidateIdx = (currentIdx - step + count) % count;
    if (isPlayableTrack(state.queue[candidateIdx])) {
      return candidateIdx;
    }
  }

  if (reason === 'error') {
    return null;
  }

  if (state.loopMode === 'all') {
    return count - 1;
  }

  return 0;
}

export function canNavigateNext(
  state: Pick<YoutubeMusicQueueConfig, 'queue' | 'currentIndex' | 'loopMode' | 'shuffle'>,
): boolean {
  if (state.queue.length <= 1) return false;
  if (state.loopMode === 'all' || state.shuffle) {
    return state.queue.some(
      (track, idx) => idx !== state.currentIndex && isPlayableTrack(track),
    );
  }
  const resolution = getNextTrackIndex(state, { reason: 'manual' });
  return (
    resolution.shouldPlay &&
    resolution.nextIndex !== null &&
    resolution.nextIndex !== state.currentIndex
  );
}

export function canNavigatePrev(
  state: Pick<YoutubeMusicQueueConfig, 'queue' | 'currentIndex' | 'loopMode'>,
): boolean {
  const count = state.queue.length;
  if (count <= 1) return false;
  const currentIdx = Math.max(0, Math.min(count - 1, state.currentIndex));
  if (state.loopMode === 'all') {
    return state.queue.some(
      (track, idx) => idx !== currentIdx && isPlayableTrack(track),
    );
  }
  for (let i = 0; i < currentIdx; i += 1) {
    if (isPlayableTrack(state.queue[i])) return true;
  }
  return false;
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

export function setTrackPlayable(
  state: YoutubeMusicQueueConfig,
  index: number,
  playable: boolean,
): YoutubeMusicQueueConfig {
  const normalized = normalizeQueueState(state);
  if (index < 0 || index >= normalized.queue.length) {
    return normalized;
  }

  return {
    ...normalized,
    queue: normalized.queue.map((item, idx) =>
      idx === index ? { ...item, playable } : item,
    ),
  };
}
