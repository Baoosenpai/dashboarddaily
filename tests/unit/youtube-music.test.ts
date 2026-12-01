import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { lookupMock } = vi.hoisted(() => ({
  lookupMock: vi.fn(),
}));

vi.mock('node:dns/promises', () => ({
  default: { lookup: lookupMock },
  lookup: lookupMock,
}));

import { GET as getMusicOembed } from '@/app/api/music/oembed/route';
import { musicOembedCache } from '@/lib/cache/ttl-cache';
import {
  canNavigateNext,
  canNavigatePrev,
  cycleLoopMode,
  enqueueTrack,
  getNextTrackIndex,
  getPrevTrackIndex,
  removeQueueTrack,
  reorderQueueTrack,
  setTrackPlayable,
} from '@/lib/music/queue';
import {
  parseMultipleYouTubeUrls,
  parseYouTubeUrl,
  parseYouTubeVideoId,
} from '@/lib/music/youtube';
import type { MusicTrackItem, YoutubeMusicQueueConfig } from '@/lib/schemas/widgets';
import { resetApiRateLimiters } from '@/lib/security/api-guards';

function makeTrack(idx: number, videoId = `vid0000000${idx}`.slice(0, 11)): MusicTrackItem {
  return {
    id: `t-${idx}`,
    videoId,
    title: `Lofi Track ${idx}`,
    authorName: 'Chill Studio',
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };
}

describe('YouTube URL parser, Discord-style queue logic & /api/music/oembed', () => {
  beforeEach(() => {
    musicOembedCache.clear();
    resetApiRateLimiters();
    lookupMock.mockResolvedValue([{ address: '142.250.190.46', family: 4 }]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('extracts 11-char videoId across watch, youtu.be, shorts, and music.youtube.com and blocks malicious/non-YouTube URLs', () => {
    expect(parseYouTubeVideoId('https://www.youtube.com/watch?v=jfKfPfyJRdk')).toBe(
      'jfKfPfyJRdk',
    );
    expect(parseYouTubeVideoId('https://youtu.be/5qap5aO4i9A?si=demo')).toBe(
      '5qap5aO4i9A',
    );
    expect(
      parseYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'),
    ).toBe('dQw4w9WgXcQ');
    expect(
      parseYouTubeVideoId('https://music.youtube.com/watch?v=DWcJFNfaw9c&list=RD'),
    ).toBe('DWcJFNfaw9c');

    // Reject forged, non-HTTPS, XSS, SSRF, or invalid IDs
    expect(parseYouTubeVideoId('javascript:alert(1)')).toBeNull();
    expect(parseYouTubeVideoId('http://www.youtube.com/watch?v=jfKfPfyJRdk')).toBeNull();
    expect(parseYouTubeVideoId('https://youtube.com.evil.com/watch?v=jfKfPfyJRdk')).toBeNull();
    expect(parseYouTubeVideoId('https://evil.example/watch?v=jfKfPfyJRdk')).toBeNull();
    expect(parseYouTubeVideoId('https://127.0.0.1/watch?v=jfKfPfyJRdk')).toBeNull();
    expect(parseYouTubeVideoId('https://user@www.youtube.com/watch?v=jfKfPfyJRdk')).toBeNull();
    expect(parseYouTubeVideoId('https://www.youtube.com/watch?v=short')).toBeNull();

    const parsed = parseYouTubeUrl('https://youtu.be/jfKfPfyJRdk');
    expect(parsed).toEqual({
      ok: true,
      videoId: 'jfKfPfyJRdk',
      canonicalUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    });
  });

  it('handles next, prev, loop-one, loop-all, shuffle, reorder, remove, and error auto-skip (101/150)', () => {
    let state: YoutubeMusicQueueConfig = {
      queue: [makeTrack(1), makeTrack(2), makeTrack(3)],
      currentIndex: 0,
      volume: 70,
      loopMode: 'off',
      shuffle: false,
    };

    // Sequential next / prev
    expect(getNextTrackIndex(state, { reason: 'ended' })).toEqual({
      nextIndex: 1,
      shouldPlay: true,
    });
    expect(getPrevTrackIndex({ ...state, currentIndex: 1 })).toBe(0);
    expect(getPrevTrackIndex({ ...state, currentIndex: 0 })).toBe(0);

    // End of queue with loopMode = 'off' stops cleanly
    expect(getNextTrackIndex({ ...state, currentIndex: 2 }, { reason: 'ended' })).toEqual({
      nextIndex: null,
      shouldPlay: false,
    });

    // Loop-all wraps forward and backward
    expect(
      getNextTrackIndex({ ...state, currentIndex: 2, loopMode: 'all' }, { reason: 'ended' }),
    ).toEqual({ nextIndex: 0, shouldPlay: true });
    expect(getPrevTrackIndex({ ...state, currentIndex: 0, loopMode: 'all' })).toBe(2);

    // Loop-one repeats same track on natural ENDED, but auto-skips on error (101/150)!
    expect(
      getNextTrackIndex({ ...state, currentIndex: 1, loopMode: 'one' }, { reason: 'ended' }),
    ).toEqual({ nextIndex: 1, shouldPlay: true });
    expect(
      getNextTrackIndex({ ...state, currentIndex: 1, loopMode: 'one' }, { reason: 'error' }),
    ).toEqual({ nextIndex: 2, shouldPlay: true });

    // Loop mode cycle: off -> all -> one -> off
    expect(cycleLoopMode('off')).toBe('all');
    expect(cycleLoopMode('all')).toBe('one');
    expect(cycleLoopMode('one')).toBe('off');

    // Shuffle picks a different index cleanly
    expect(
      getNextTrackIndex(
        { ...state, currentIndex: 1, shuffle: true },
        { reason: 'ended', rng: () => 0.9 },
      ),
    ).toEqual({ nextIndex: 2, shouldPlay: true });

    // Reordering keeps currentIndex pinned to the currently playing track
    state = { ...state, currentIndex: 1 }; // Track 2 active
    const reordered = reorderQueueTrack(state, 1, 0); // Move Track 2 to slot 0
    expect(reordered.queue[0]?.id).toBe('t-2');
    expect(reordered.currentIndex).toBe(0);

    // Removing earlier track adjusts active index
    const removed = removeQueueTrack({ ...state, currentIndex: 2 }, 0);
    expect(removed.queue).toHaveLength(2);
    expect(removed.currentIndex).toBe(1);

    // Max 30 tracks boundary
    let fullState: YoutubeMusicQueueConfig = { ...state, queue: [] };
    for (let i = 0; i < 30; i += 1) {
      const added = enqueueTrack(fullState, makeTrack(i, `id0000000${i}`.padEnd(11, 'x')));
      expect(added.ok).toBe(true);
      if (added.ok) fullState = added.state;
    }
    const overflow = enqueueTrack(fullState, makeTrack(31, 'overflow001'));
    expect(overflow.ok).toBe(false);
  });

  it('validates /api/music/oembed via Zod, blocks SSRF hosts, and caches metadata for 24h', async () => {
    // Reject non-YouTube / SSRF URLs without calling upstream fetch
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          title: 'lofi hip hop radio - beats to relax/study to',
          author_name: 'Lofi Girl',
          thumbnail_url: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const ssrfRes = await getMusicOembed(
      new NextRequest(
        'http://localhost/api/music/oembed?url=https%3A%2F%2F169.254.169.254%2Flatest',
      ),
    );
    expect(ssrfRes.status).toBe(400);
    expect((await ssrfRes.json()).error.code).toBe('VALIDATION_ERROR');

    const badHostRes = await getMusicOembed(
      new NextRequest(
        'http://localhost/api/music/oembed?url=https%3A%2F%2Fattacker.example%2Fwatch%3Fv%3DjfKfPfyJRdk',
      ),
    );
    expect(badHostRes.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Valid YouTube link -> fetches oEmbed once, caches 24h
    const okReq1 = new NextRequest(
      'http://localhost/api/music/oembed?url=https%3A%2F%2Fyoutu.be%2FjfKfPfyJRdk',
    );
    const okRes1 = await getMusicOembed(okReq1);
    expect(okRes1.status).toBe(200);
    expect(okRes1.headers.get('cache-control')).toContain('s-maxage=86400');
    const json1 = await okRes1.json();
    expect(json1).toMatchObject({
      videoId: 'jfKfPfyJRdk',
      title: 'lofi hip hop radio - beats to relax/study to',
      authorName: 'Lofi Girl',
      cached: false,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Second request with canonical /watch URL shares the same videoId cache entry!
    const okReq2 = new NextRequest(
      'http://localhost/api/music/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DjfKfPfyJRdk',
    );
    const okRes2 = await getMusicOembed(okReq2);
    expect(okRes2.status).toBe(200);
    expect((await okRes2.json()).cached).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('parses and deduplicates batch multi-line / comma YouTube URLs cleanly', () => {
    const batch = parseMultipleYouTubeUrls(`
      https://www.youtube.com/watch?v=jfKfPfyJRdk,
      <https://youtu.be/jfKfPfyJRdk>
      https://youtu.be/5qap5aO4i9A
      https://music.youtube.com/watch?v=DWcJFNfaw9c
      http://www.youtube.com/watch?v=jfKfPfyJRdk
      https://127.0.0.1/watch?v=jfKfPfyJRdk
      not-a-url
    `);

    expect(batch.validUrls).toEqual([
      {
        videoId: 'jfKfPfyJRdk',
        canonicalUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
      },
      {
        videoId: '5qap5aO4i9A',
        canonicalUrl: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
      },
      {
        videoId: 'DWcJFNfaw9c',
        canonicalUrl: 'https://www.youtube.com/watch?v=DWcJFNfaw9c',
      },
    ]);
    expect(batch.invalidCount).toBe(3);
  });

  it('skips playable:false tracks strictly in navigation direction and enforces loopMode off button boundaries', () => {
    const blockedMiddleQueue: YoutubeMusicQueueConfig = {
      queue: [
        makeTrack(1, 'vid00000001'),
        { ...makeTrack(2, 'vid00000002'), playable: false },
        makeTrack(3, 'vid00000003'),
      ],
      currentIndex: 0,
      volume: 70,
      loopMode: 'off',
      shuffle: false,
    };

    // Moving forward from index 0 skips unplayable index 1 -> jumps to index 2
    expect(getNextTrackIndex(blockedMiddleQueue, { reason: 'manual' })).toEqual({
      nextIndex: 2,
      shouldPlay: true,
    });

    // Moving backward from index 2 skips unplayable index 1 -> lands on index 0 (never bounces forward)
    expect(
      getPrevTrackIndex({ ...blockedMiddleQueue, currentIndex: 2 }, { reason: 'error' }),
    ).toBe(0);

    // Boundaries when loopMode === 'off'
    expect(canNavigatePrev({ ...blockedMiddleQueue, currentIndex: 0 })).toBe(false);
    expect(canNavigateNext({ ...blockedMiddleQueue, currentIndex: 2 })).toBe(false);
    expect(canNavigateNext({ ...blockedMiddleQueue, currentIndex: 0 })).toBe(true);
    expect(canNavigatePrev({ ...blockedMiddleQueue, currentIndex: 2 })).toBe(true);

    // LoopMode 'all' wraps freely around unplayable tracks
    expect(
      getPrevTrackIndex({ ...blockedMiddleQueue, currentIndex: 0, loopMode: 'all' }),
    ).toBe(2);
    expect(
      canNavigatePrev({ ...blockedMiddleQueue, currentIndex: 0, loopMode: 'all' }),
    ).toBe(true);
    expect(
      canNavigateNext({ ...blockedMiddleQueue, currentIndex: 2, loopMode: 'all' }),
    ).toBe(true);

    // When every track is unplayable, error direction recovery returns stopping signals
    const allBlocked: YoutubeMusicQueueConfig = {
      queue: [
        { ...makeTrack(1, 'vid00000001'), playable: false },
        { ...makeTrack(2, 'vid00000002'), playable: false },
      ],
      currentIndex: 0,
      volume: 70,
      loopMode: 'all',
      shuffle: false,
    };
    expect(getPrevTrackIndex(allBlocked, { reason: 'error' })).toBeNull();
    expect(getNextTrackIndex(allBlocked, { reason: 'error' })).toEqual({
      nextIndex: null,
      shouldPlay: false,
    });

    // Resetting playable via setTrackPlayable unlocks the manually retried track cleanly
    const retriedState = setTrackPlayable(blockedMiddleQueue, 1, true);
    expect(retriedState.queue[1]?.playable).toBe(true);
    expect(getNextTrackIndex(retriedState, { reason: 'manual' })).toEqual({
      nextIndex: 1,
      shouldPlay: true,
    });
  });
});
