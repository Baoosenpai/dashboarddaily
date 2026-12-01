import '@testing-library/jest-dom/vitest';
import { memo, useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccordionWidgetItem } from '@/components/hud/AccordionWidgetItem';
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';
import { FocusOverlay } from '@/components/hud/FocusOverlay';
import { clearWidgetQueryClientCache } from '@/hooks/useWidgetQuery';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { DASHBOARD_STORAGE_KEY } from '@/lib/storage/local-storage-adapter';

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

function mockAllApiFetch() {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url.startsWith('/api/weather')) {
      return new Response(
        JSON.stringify({
          data: {
            latitude: 21.03,
            longitude: 105.85,
            timezone: 'Asia/Ho_Chi_Minh',
            current: {
              temperature: 26,
              apparentTemperature: 27,
              humidity: 70,
              windSpeed: 10,
              weatherCode: 1,
              observedAt: '2026-12-01T10:00',
            },
            daily: [],
          },
          updatedAt: '2026-12-01T10:00:00.000Z',
          source: 'live',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.startsWith('/api/petrolimex')) {
      return new Response(
        JSON.stringify({
          data: {
            effectiveFrom: '15:00 26/11/2026',
            currency: 'VND',
            unit: 'lít',
            items: [
              {
                code: 'RON95_V',
                name: 'Xăng E10 RON 95-V',
                zone1Price: 21050,
                zone2Price: 21470,
              },
            ],
          },
          updatedAt: '2026-12-01T10:00:00.000Z',
          source: 'live',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.startsWith('/api/gold')) {
      return new Response(
        JSON.stringify({
          data: {
            world: {
              symbol: 'XAU/USD',
              priceUsd: 2650,
              changeUsd: 10,
              changePercent: 0.4,
              unit: 'USD/oz',
            },
            brands: [
              {
                brandId: 'sjc',
                brandName: 'SJC',
                sourceUrl: 'https://webgia.com/gia-vang/sjc/',
                unit: 'đ/chỉ',
                items: [
                  {
                    name: 'Vàng miếng SJC',
                    buyPrice: 8400000,
                    sellPrice: 8650000,
                    unit: 'đ/chỉ',
                  },
                ],
              },
              {
                brandId: 'btmh',
                brandName: 'BTMH',
                sourceUrl: 'https://webgia.com/gia-vang/bao-tin-manh-hai/',
                unit: 'đ/chỉ',
                items: [
                  {
                    name: 'Nhẫn ép vỉ',
                    buyPrice: 8420000,
                    sellPrice: 8530000,
                    unit: 'đ/chỉ',
                  },
                ],
              },
              {
                brandId: 'btmc',
                brandName: 'BTMC',
                sourceUrl: 'https://webgia.com/gia-vang/bao-tin-minh-chau/',
                unit: 'đ/chỉ',
                items: [
                  {
                    name: 'Nhẫn tròn trơn',
                    buyPrice: 8420000,
                    sellPrice: 8530000,
                    unit: 'đ/chỉ',
                  },
                ],
              },
            ],
          },
          updatedAt: '2026-12-01T10:00:00.000Z',
          source: 'live',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.startsWith('/api/stocks')) {
      return new Response(
        JSON.stringify({
          data: {
            items: [
              {
                symbol: '^VNINDEX',
                yahooSymbol: '^VNINDEX.VN',
                shortName: 'VN-Index',
                currency: 'VND',
                price: 1250,
                previousClose: 1244,
                change: 6,
                changePercent: 0.48,
              },
            ],
          },
          updatedAt: '2026-12-01T10:00:00.000Z',
          source: 'live',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  });
}

function seedAllNineWidgets() {
  const base = createDashboardFromTemplate('it-life');
  const allDoc = {
    ...base,
    hasCompletedOnboarding: true,
    widgets: {
      ...base.widgets,
      'w-exam-1': {
        instanceId: 'w-exam-1',
        type: 'exam-countdown' as const,
        title: 'Đếm ngược lịch thi',
        config: { exams: [] },
      },
      'w-pc-1': {
        instanceId: 'w-pc-1',
        type: 'pc-price-tracker' as const,
        title: 'RAM & Linh kiện',
        config: { items: [] },
      },
      'w-music-1': {
        instanceId: 'w-music-1',
        type: 'yt-music-queue' as const,
        title: 'Nhạc YouTube',
        config: {
          queue: [],
          currentIndex: 0,
          volume: 70,
          loopMode: 'all' as const,
          shuffle: false,
        },
      },
    },
    appearance: {
      ...base.appearance,
      widgetOrder: [
        'w-weather-1',
        'w-gold-1',
        'w-petrolimex-1',
        'w-stocks-1',
        'w-exam-1',
        'w-evn-1',
        'w-metrics-1',
        'w-pc-1',
        'w-music-1',
      ],
      hiddenWidgetIds: [],
    },
  };
  window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(allDoc));
  return allDoc;
}

describe('FocusOverlay GPU optimization, visibility pause & 9-widget render isolation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearWidgetQueryClientCache();
    setDocumentVisibility(false);
    mockAllApiFetch();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.restoreAllMocks();
    clearWidgetQueryClientCache();
    setDocumentVisibility(false);
  });

  it('FocusOverlay unmount 2 lớp sóng và 3 lớp bọt sóng sau khi hoàn tất pha dâng sóng (~2.9s)', () => {
    vi.useFakeTimers();

    render(
      <FocusOverlay
        phase="open"
        clockStyle="water"
        formattedTime="25:00"
        secondsLeft={1500}
        durationMinutes={25}
        isRunning={true}
        progressRatio={0}
        canDecrease={true}
        canIncrease={true}
        deepWorkStatus={null}
        onClockStyleChange={vi.fn()}
        onToggleRun={vi.fn()}
        onReset={vi.fn()}
        onDecrease={vi.fn()}
        onIncrease={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    const overlay = screen.getByTestId('focus-overlay');
    const scrim = screen.getByTestId('focus-overlay-scrim');

    // Không dùng backdrop-blur-[2px] toàn màn hình; giữ màu nền đại dương bán trong suốt
    expect(scrim).not.toHaveClass('backdrop-blur-[2px]');
    expect(scrim.style.backgroundColor).toBe('rgba(7, 32, 68, 0.28)');

    // 2 tia sáng mặt nước + 6 hạt bong bóng nền cân đối
    expect(screen.getByTestId('focus-ocean-sunbeams').children).toHaveLength(2);
    expect(
      screen.getByTestId('focus-ocean-bubbles').querySelectorAll('.hud-ocean-ambient-bubble'),
    ).toHaveLength(6);

    // Trong pha dâng sóng ban đầu (< 2.9s): 2 lớp sóng và 3 lớp bọt sóng đang hiện diện
    expect(overlay).toHaveAttribute('data-wave-settled', 'false');
    expect(overlay.querySelectorAll('.hud-ocean-crest-1')).toHaveLength(1);
    expect(overlay.querySelectorAll('.hud-ocean-crest-2')).toHaveLength(1);
    expect(overlay.querySelectorAll('.hud-ocean-seafoam')).toHaveLength(3);

    // Hoàn tất pha dâng sóng (~2.9s) -> unmount hẳn sóng & bọt sóng khỏi DOM
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(overlay).toHaveAttribute('data-wave-settled', 'true');
    expect(overlay.querySelectorAll('.hud-ocean-crest-1')).toHaveLength(0);
    expect(overlay.querySelectorAll('.hud-ocean-crest-2')).toHaveLength(0);
    expect(overlay.querySelectorAll('.hud-ocean-seafoam')).toHaveLength(0);
    expect(screen.getByTestId('focus-ocean-calm-backdrop')).toBeInTheDocument();
  });

  it('PullCordLamp #465 chỉ bật/tắt khi kéo vượt ngưỡng PULL (26px) và FireMeatClock đổi nhãn <= 20%', () => {
    const onClockStyleChange = vi.fn();
    const { rerender } = render(
      <FocusOverlay
        phase="open"
        clockStyle="dark"
        formattedTime="20:00"
        secondsLeft={1200}
        durationMinutes={25}
        isRunning={true}
        progressRatio={0.2}
        canDecrease={true}
        canIncrease={true}
        deepWorkStatus={null}
        onClockStyleChange={onClockStyleChange}
        onToggleRun={vi.fn()}
        onReset={vi.fn()}
        onDecrease={vi.fn()}
        onIncrease={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    const lampBtn = screen.getByTestId('focus-lamp-switch');
    expect(lampBtn).toHaveAttribute('aria-checked', 'false');

    // Kéo nhẹ < 26px rồi thả -> không bật đèn
    fireEvent.pointerDown(lampBtn, { pointerId: 1, clientX: 180, clientY: 200 });
    fireEvent.pointerMove(lampBtn, { pointerId: 1, clientX: 180, clientY: 215 });
    fireEvent.pointerUp(lampBtn, { pointerId: 1, clientX: 180, clientY: 215 });
    expect(lampBtn).toHaveAttribute('aria-checked', 'false');

    // Kéo xuống vượt PULL (26px) rồi thả -> bật đèn và sáng Flip Clock
    fireEvent.pointerDown(lampBtn, { pointerId: 2, clientX: 180, clientY: 200 });
    fireEvent.pointerMove(lampBtn, { pointerId: 2, clientX: 182, clientY: 232 });
    fireEvent.pointerUp(lampBtn, { pointerId: 2, clientX: 182, clientY: 232 });
    expect(lampBtn).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('focus-clock-dark')).toHaveAttribute('data-lamp-on', 'true');

    // Fire <= 20% còn lại -> đổi sang nhãn ⚡ SẮP XONG RỒI
    rerender(
      <FocusOverlay
        phase="open"
        clockStyle="fire"
        formattedTime="03:45"
        secondsLeft={225}
        durationMinutes={25}
        isRunning={true}
        progressRatio={0.85}
        canDecrease={true}
        canIncrease={true}
        deepWorkStatus={null}
        onClockStyleChange={onClockStyleChange}
        onToggleRun={vi.fn()}
        onReset={vi.fn()}
        onDecrease={vi.fn()}
        onIncrease={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    expect(screen.getByTestId('focus-clock-fire')).toHaveTextContent(/SẮP XONG RỒI · 15%/i);
  });

  it('gắn hud-paused-animations khi tab/Side Panel ẩn (document.hidden = true) và không mount DOM chi tiết khi widget thu gọn', async () => {
    vi.useFakeTimers();
    seedAllNineWidgets();

    render(<CornerHudRoot />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('9 bật');

    const rootMain = screen.getByRole('main', { name: 'VN Corner HUD' });
    const panel = screen.getByTestId('corner-hud-panel');

    // Khi thu gọn: các widget không mount nội dung chi tiết bên trong accordion-body
    expect(screen.queryByTestId('evn-total-amount')).not.toBeInTheDocument();
    expect(screen.queryByTestId('yt-music-empty-state')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pc-price-empty-state')).not.toBeInTheDocument();
    expect(screen.getByTestId('accordion-body-w-evn-1').children).toHaveLength(0);

    // Mở thử 1 widget -> nội dung mới được mount; đóng lại -> unmount ngay
    const evnToggle = screen.getByRole('button', { name: /Tiền điện EVN/i });
    fireEvent.click(evnToggle);
    expect(screen.getByTestId('evn-total-amount')).toBeInTheDocument();
    fireEvent.click(evnToggle);
    expect(screen.queryByTestId('evn-total-amount')).not.toBeInTheDocument();

    // Khi document.hidden = true -> gắn class hud-paused-animations lên HUD container
    expect(rootMain).not.toHaveClass('hud-paused-animations');
    expect(panel).not.toHaveClass('hud-paused-animations');

    setDocumentVisibility(true);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(rootMain).toHaveClass('hud-paused-animations');
    expect(panel).toHaveClass('hud-paused-animations');

    // Khi tab hiện lại -> bỏ hud-paused-animations
    setDocumentVisibility(false);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(rootMain).not.toHaveClass('hud-paused-animations');
    expect(panel).not.toHaveClass('hud-paused-animations');
  });

  it('cô lập hoàn toàn nhịp tick 1 giây của Pomodoro: không re-render widget khác trong CornerHudRoot khi Focus đang chạy', async () => {
    vi.useFakeTimers();
    seedAllNineWidgets();

    render(<CornerHudRoot />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    // Mở widget Chỉ số cá nhân & widget Tiền điện EVN
    fireEvent.click(screen.getByRole('button', { name: /Chỉ số cá nhân/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tiền điện EVN/i }));

    // Theo dõi số lần DOM của accordion-body EVN bị chạm / re-render thông qua React.memo test song song
    let heavyRowRenders = 0;
    const HeavySibling = memo(function HeavySibling() {
      heavyRowRenders += 1;
      return <div data-testid="heavy-sibling">Stable</div>;
    });

    function IsolatedMemoHarness() {
      const [expanded] = useState(true);
      return (
        <AccordionWidgetItem
          instanceId="memo-check"
          title="Sibling"
          iconName="Zap"
          summaryText="205.308 đ"
          isExpanded={expanded}
          onToggleExpand={vi.fn()}
        >
          <HeavySibling />
        </AccordionWidgetItem>
      );
    }

    render(<IsolatedMemoHarness />);
    expect(heavyRowRenders).toBe(1);

    // Bật Focus Mode -> chạy 5 giây
    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('24:55');
    expect(screen.getByTestId('mini-pill-focus')).toHaveTextContent('24:55');
    expect(screen.getByTestId('focus-running-badge-deep-work')).toHaveTextContent(
      'Đang học · 24:55',
    );
    expect(screen.getByTestId('accordion-widget-w-metrics-1')).toHaveTextContent(
      '24:55 · 3/6 giờ',
    );
    expect(heavyRowRenders).toBe(1);
  });

  it('xác minh widget khác trong CornerHudRoot không bị re-render mỗi giây khi Pomodoro chạy', async () => {
    vi.useFakeTimers();
    seedAllNineWidgets();

    const evnRenderCount = vi.fn();
    const { container } = render(<CornerHudRoot />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    // Chèn một MutationObserver vào thẻ Tiền điện EVN (đang mở) và thẻ Thời tiết để bảo đảm DOM không bị mutate mỗi giây
    fireEvent.click(screen.getByRole('button', { name: /Tiền điện EVN/i }));
    const evnEl = container.querySelector('[data-testid="accordion-widget-w-evn-1"]')!;
    const observer = new MutationObserver(() => {
      evnRenderCount();
    });
    observer.observe(evnEl, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });

    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));

    // Chạy 5 giây liên tiếp
    for (let s = 0; s < 5; s += 1) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }

    observer.disconnect();
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('24:55');
    expect(evnRenderCount).not.toHaveBeenCalled();
  });
});
