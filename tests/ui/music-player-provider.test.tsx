import '@testing-library/jest-dom/vitest';
import { memo, useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MusicPlayerProvider,
  useMusicQueue,
} from '@/components/hud/MusicPlayerProvider';
import { MusicProgressBar } from '@/components/hud/MusicProgressBar';
import type { YoutubeMusicQueueConfig } from '@/lib/schemas/widgets';

function makeTrack(idx: number) {
  const videoId = `vid0000000${idx}`.slice(0, 11);
  return {
    id: `track-${idx}`,
    videoId,
    title: `Lofi Chill ${idx}`,
    authorName: 'Test Channel',
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };
}

function setDocumentVisibility(hidden: boolean) {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });
}

interface MockPlayerSpies {
  destroy: ReturnType<typeof vi.fn>;
  loadVideoById: ReturnType<typeof vi.fn>;
  cueVideoById: ReturnType<typeof vi.fn>;
  playVideo: ReturnType<typeof vi.fn>;
  pauseVideo: ReturnType<typeof vi.fn>;
  stopVideo: ReturnType<typeof vi.fn>;
  setVolume: ReturnType<typeof vi.fn>;
  mute: ReturnType<typeof vi.fn>;
  unMute: ReturnType<typeof vi.fn>;
  seekTo: ReturnType<typeof vi.fn>;
  getCurrentTime: ReturnType<typeof vi.fn>;
  getDuration: ReturnType<typeof vi.fn>;
  getIframe: ReturnType<typeof vi.fn>;
  triggerState: (state: number) => void;
}

function installMockYouTubeApi() {
  const instances: MockPlayerSpies[] = [];
  let currentSec = 0;

  class MockYtPlayer {
    constructor(
      element: HTMLElement | string,
      options: {
        events?: {
          onReady?: (ev: { target: unknown }) => void;
          onStateChange?: (ev: { target: unknown; data: number }) => void;
        };
      },
    ) {
      const container =
        typeof element === 'string' ? document.getElementById(element) : element;
      const iframeEl = document.createElement('iframe');
      if (container) {
        container.appendChild(iframeEl);
      }

      const spies: MockPlayerSpies = {
        destroy: vi.fn(() => {
          iframeEl.remove();
        }),
        loadVideoById: vi.fn(),
        cueVideoById: vi.fn(),
        playVideo: vi.fn(() => {
          options.events?.onStateChange?.({ target: spies, data: 1 });
        }),
        pauseVideo: vi.fn(() => {
          options.events?.onStateChange?.({ target: spies, data: 2 });
        }),
        stopVideo: vi.fn(),
        setVolume: vi.fn(),
        mute: vi.fn(),
        unMute: vi.fn(),
        seekTo: vi.fn(),
        getCurrentTime: vi.fn(() => currentSec),
        getDuration: vi.fn(() => 180),
        getIframe: vi.fn(() => iframeEl),
        triggerState: (state: number) => {
          options.events?.onStateChange?.({ target: spies, data: state });
        },
      };

      instances.push(spies);
      queueMicrotask(() => {
        options.events?.onReady?.({ target: spies });
      });
      return spies as unknown as MockYtPlayer;
    }
  }

  window.YT = {
    Player: MockYtPlayer as unknown as NonNullable<Window['YT']>['Player'],
    PlayerState: {
      UNSTARTED: -1,
      ENDED: 0,
      PLAYING: 1,
      PAUSED: 2,
      BUFFERING: 3,
      CUED: 5,
    },
  };

  return {
    instances,
    setCurrentSec: (sec: number) => {
      currentSec = sec;
    },
  };
}

describe('MusicPlayerProvider performance & iframe memory cleanup', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setDocumentVisibility(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.restoreAllMocks();
    delete window.YT;
    setDocumentVisibility(false);
  });

  it('gọi player.destroy() giải phóng YouTube iframe ngay khi xóa hết hàng đợi hoặc xóa bài cuối cùng', async () => {
    const ytMock = installMockYouTubeApi();

    function QueueControls() {
      const music = useMusicQueue();
      return (
        <div>
          <span data-testid="queue-len">{music.config.queue.length}</span>
          <button type="button" onClick={music.clearQueue}>
            Xóa tất cả
          </button>
          <button type="button" onClick={() => music.removeTrack(0)}>
            Xóa bài đầu
          </button>
        </div>
      );
    }

    function Harness({ initialTracks }: { initialTracks: YoutubeMusicQueueConfig['queue'] }) {
      const [config, setConfig] = useState<YoutubeMusicQueueConfig>({
        queue: initialTracks,
        currentIndex: 0,
        volume: 70,
        loopMode: 'all',
        shuffle: false,
      });

      return (
        <MusicPlayerProvider persistedConfig={config} onPersistConfig={setConfig}>
          <QueueControls />
        </MusicPlayerProvider>
      );
    }

    render(<Harness initialTracks={[makeTrack(1), makeTrack(2)]} />);

    // Chờ YT.Player khởi tạo + onReady
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(ytMock.instances).toHaveLength(1);
    const firstPlayer = ytMock.instances[0]!;
    const host = screen.getByTestId('youtube-player-host');
    expect(host.querySelector('iframe')).not.toBeNull();

    // Xóa bài 1 -> còn 1 bài -> chưa destroy player
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bài đầu' }));
    expect(screen.getByTestId('queue-len')).toHaveTextContent('1');
    expect(firstPlayer.destroy).not.toHaveBeenCalled();

    // Xóa bài cuối cùng -> queue.length === 0 -> gọi destroy() & dọn sạch iframe
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bài đầu' }));
    expect(screen.getByTestId('queue-len')).toHaveTextContent('0');
    expect(firstPlayer.destroy).toHaveBeenCalledTimes(1);
    expect(host.querySelector('iframe')).toBeNull();

    // Kiểm tra thêm với clearQueue(): tạo queue mới -> clearQueue gọi destroy()
    cleanup();
    render(<Harness initialTracks={[makeTrack(3), makeTrack(4)]} />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(ytMock.instances).toHaveLength(2);
    const secondPlayer = ytMock.instances[1]!;
    expect(
      screen.getByTestId('youtube-player-host').querySelector('iframe'),
    ).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa tất cả' }));
    expect(screen.getByTestId('queue-len')).toHaveTextContent('0');
    expect(secondPlayer.destroy).toHaveBeenCalledTimes(1);
    expect(
      screen.getByTestId('youtube-player-host').querySelector('iframe'),
    ).toBeNull();
  });

  it('tách MusicProgressContext để tick 500ms chỉ re-render MusicProgressBar và tạm dừng polling khi document.hidden = true', async () => {
    const ytMock = installMockYouTubeApi();
    let queueConsumerRenders = 0;

    const QueueConsumer = memo(function QueueConsumer() {
      queueConsumerRenders += 1;
      const music = useMusicQueue();
      return (
        <div>
          <span data-testid="play-state">{music.isPlaying ? 'playing' : 'paused'}</span>
          <button type="button" onClick={music.togglePlayPause}>
            Toggle Play
          </button>
        </div>
      );
    });

    function Harness() {
      const [config, setConfig] = useState<YoutubeMusicQueueConfig>({
        queue: [makeTrack(1)],
        currentIndex: 0,
        volume: 70,
        loopMode: 'all',
        shuffle: false,
      });

      return (
        <MusicPlayerProvider persistedConfig={config} onPersistConfig={setConfig}>
          <QueueConsumer />
          <MusicProgressBar variant="widget" />
        </MusicPlayerProvider>
      );
    }

    render(<Harness />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const player = ytMock.instances[0]!;
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Play' }));
    expect(screen.getByTestId('play-state')).toHaveTextContent('playing');

    const rendersAfterPlayStarted = queueConsumerRenders;

    // Tiến 5 giây khi tab đang hiện -> MusicProgressBar cập nhật 00:05 nhưng QueueConsumer KHÔNG re-render thêm lần nào
    for (let sec = 1; sec <= 5; sec += 1) {
      ytMock.setCurrentSec(sec);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }

    expect(screen.getByTestId('yt-progress-bar')).toHaveTextContent('00:05');
    expect(screen.getByTestId('yt-progress-bar')).toHaveTextContent('03:00');
    expect(queueConsumerRenders).toBe(rendersAfterPlayStarted);

    // Ẩn tab (document.hidden = true) -> ngừng hẳn setInterval gọi getCurrentTime()
    const callsBeforeHide = player.getCurrentTime.mock.calls.length;
    setDocumentVisibility(true);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(player.getCurrentTime.mock.calls.length).toBe(callsBeforeHide);

    // Hiện lại tab -> tự đồng bộ lại ngay và tiếp tục poll
    ytMock.setCurrentSec(42);
    setDocumentVisibility(false);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(player.getCurrentTime.mock.calls.length).toBeGreaterThan(callsBeforeHide);
    expect(screen.getByTestId('yt-progress-bar')).toHaveTextContent('00:42');
    expect(queueConsumerRenders).toBe(rendersAfterPlayStarted);
  });
});
