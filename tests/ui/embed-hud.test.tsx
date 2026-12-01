import '@testing-library/jest-dom/vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';
import { clearWidgetQueryClientCache } from '@/hooks/useWidgetQuery';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { DASHBOARD_STORAGE_KEY } from '@/lib/storage/local-storage-adapter';

function mockApiFetch() {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url.startsWith('/api/weather')) {
      return new Response(
        JSON.stringify({
          data: {
            latitude: 10.82,
            longitude: 106.63,
            timezone: 'Asia/Ho_Chi_Minh',
            current: {
              temperature: 27,
              apparentTemperature: 28,
              humidity: 70,
              windSpeed: 10,
              weatherCode: 1,
              observedAt: '2026-11-29T10:00',
            },
            daily: [
              {
                date: '2026-11-29',
                weatherCode: 1,
                tempMax: 32,
                tempMin: 24,
                precipitationProbabilityMax: 10,
              },
            ],
          },
          updatedAt: '2026-11-29T10:00:00.000Z',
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
          updatedAt: '2026-11-29T10:00:00.000Z',
          source: 'cache',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        data: {},
        updatedAt: '2026-11-29T10:00:00.000Z',
        source: 'live',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });
}

describe('CornerHudRoot embed mode (Chrome Side Panel)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearWidgetQueryClientCache();
    mockApiFetch();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    clearWidgetQueryClientCache();
  });

  it('bỏ BackdropStage và MiniPill, luôn mở toàn khung Side Panel, ẩn nút thu gọn - và giữ PomodoroBar', async () => {
    const doc = {
      ...createDashboardFromTemplate('student-study'),
      hasCompletedOnboarding: true,
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));

    render(<CornerHudRoot mode="embed" />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    });

    // Không render nền desktop ngoài và MiniPill
    expect(screen.queryByTestId('outer-canvas-backdrop')).not.toBeInTheDocument();
    expect(screen.queryByTestId('mini-pill')).not.toBeInTheDocument();

    // Panel luôn mở, full Side Panel, ẩn nút thu gọn '-'
    const panel = screen.getByTestId('corner-hud-panel');
    expect(panel).toHaveAttribute('data-mode', 'embed');
    expect(panel).toHaveAttribute('aria-hidden', 'false');
    expect(panel).toHaveClass('w-full', 'h-[100dvh]', 'rounded-none', 'border-0');
    expect(
      screen.queryByRole('button', { name: /Thu gọn về Mini Pill/i }),
    ).not.toBeInTheDocument();

    // Alt + D trong chế độ embed không tự đóng panel
    fireEvent.keyDown(window, { altKey: true, key: 'd', code: 'KeyD' });
    expect(panel).toHaveAttribute('aria-hidden', 'false');

    // PomodoroBar vẫn ghim ở đáy và các widget vẫn hoạt động đầy đủ
    expect(screen.getByTestId('pomodoro-bar')).toBeInTheDocument();
    expect(screen.getByTestId('accordion-widget-w-weather-1')).toBeInTheDocument();
  });

  it('tự thêm khoảng trống pt-[64px] phía trên Header khi chọn 3 khung mèo ở chế độ embed', async () => {
    const doc = {
      ...createDashboardFromTemplate('student-study'),
      hasCompletedOnboarding: true,
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));

    render(<CornerHudRoot mode="embed" />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    });

    const panel = screen.getByTestId('corner-hud-panel');
    const surface = screen.getByTestId('corner-hud-surface');

    // Khi không dùng khung mèo -> không thêm pt-[64px]
    expect(panel).toHaveAttribute('data-cat-embed', 'false');
    expect(surface).not.toHaveClass('pt-[64px]');

    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));
    const settingsView = await screen.findByTestId('settings-view');
    fireEvent.click(within(settingsView).getByRole('tab', { name: 'Khung & FX' }));

    for (const { label, frameId } of [
      { label: 'Mèo Anh', frameId: 'cat-bsh' },
      { label: 'Mèo Ta', frameId: 'cat-tabby' },
      { label: '2 Bé Mèo', frameId: 'cat-duo' },
    ] as const) {
      fireEvent.click(within(settingsView).getByRole('button', { name: label }));
      expect(panel).toHaveAttribute('data-cat-embed', 'true');
      expect(surface).toHaveClass('pt-[64px]');
      expect(settingsView).toHaveClass('pt-[64px]');

      // Giả lập lỗi tải ảnh PNG mèo -> chuyển ngay sang SVG fallback mượt, không hiện ảnh vỡ
      const catImg = screen.getByTestId(`cat-frame-image-${frameId}`);
      fireEvent.error(catImg);
      expect(screen.getByTestId('cat-frame-fallback')).toBeInTheDocument();
      expect(
        screen.queryByTestId(`cat-frame-image-${frameId}`),
      ).not.toBeInTheDocument();
    }

    // Chuyển sang khung "8 Bé Mèo" ở /embed -> ẩn 3 bé cạnh bên (04/05/06), giữ 5 bé trên/dưới và chừa padding trên/dưới an toàn
    fireEvent.click(within(settingsView).getByRole('button', { name: '8 Bé Mèo' }));
    expect(panel).toHaveAttribute('data-cat-embed', 'true');
    expect(surface).toHaveClass('pt-[74px]', 'pb-[68px]');
    expect(settingsView).toHaveClass('pt-[74px]', 'pb-[68px]');
    expect(screen.getByTestId('meo-8-be-01')).toBeInTheDocument();
    expect(screen.getByTestId('meo-8-be-07')).toBeInTheDocument();
    expect(screen.getByTestId('meo-8-be-08')).toBeInTheDocument();
    expect(screen.queryByTestId('meo-8-be-04')).not.toBeInTheDocument();
    expect(screen.queryByTestId('meo-8-be-05')).not.toBeInTheDocument();
    expect(screen.queryByTestId('meo-8-be-06')).not.toBeInTheDocument();

    // Tương thích One Piece & Spider-Man ở /embed: ẩn sticker cạnh bên, giữ padding an toàn
    fireEvent.click(within(settingsView).getByRole('button', { name: 'One Piece' }));
    expect(panel).toHaveAttribute('data-cat-embed', 'true');
    expect(surface).toHaveClass('pt-[74px]', 'pb-[68px]');
    expect(screen.getByTestId('onepiece-01')).toBeInTheDocument();
    expect(screen.queryByTestId('onepiece-04')).not.toBeInTheDocument();
    expect(screen.queryByTestId('onepiece-05')).not.toBeInTheDocument();

    fireEvent.click(within(settingsView).getByRole('button', { name: 'Spider-Man' }));
    expect(panel).toHaveAttribute('data-cat-embed', 'true');
    expect(surface).toHaveClass('pt-[74px]', 'pb-[68px]');
    expect(screen.getByTestId('spiderman-01')).toBeInTheDocument();
    expect(screen.queryByTestId('spiderman-03')).not.toBeInTheDocument();
    expect(screen.queryByTestId('spiderman-04')).not.toBeInTheDocument();

    // Chuyển sang khung vector -> trở lại padding chuẩn (không dư khoảng trống trên)
    fireEvent.click(within(settingsView).getByRole('button', { name: 'Cyber HUD' }));
    expect(panel).toHaveAttribute('data-cat-embed', 'false');
    expect(surface).not.toHaveClass('pt-[64px]');
    expect(surface).not.toHaveClass('pt-[74px]');
  });

  it('bật trực tiếp được widget RAM & Linh kiện (pc-price-tracker) trên tab Widget của SettingsView và hiển thị đầy đủ Quick Presets', async () => {
    const doc = {
      ...createDashboardFromTemplate('student-study'),
      hasCompletedOnboarding: true,
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));

    render(<CornerHudRoot mode="embed" />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    });

    // Mở Tùy biến -> tab Widget -> gạt trực tiếp công tắc RAM & Linh kiện (không qua modal lồng modal)
    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));
    const settingsView = await screen.findByTestId('settings-view');
    fireEvent.click(within(settingsView).getByRole('tab', { name: 'Widget' }));

    const catalogList = within(settingsView).getByTestId('settings-widget-catalog');
    expect(catalogList.children).toHaveLength(9);

    const pcSwitch = within(settingsView).getByRole('switch', { name: 'RAM & Linh kiện' });
    expect(pcSwitch).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(pcSwitch);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('5 bật');
    });

    // Quay lại HUD và bung thẻ RAM & Linh kiện vừa bật -> xác nhận có đủ Quick Presets
    fireEvent.click(within(settingsView).getByRole('button', { name: /Quay lại/i }));
    expect(screen.queryByTestId('settings-view')).not.toBeInTheDocument();

    const widgetList = screen.getByLabelText('Danh sách widget');
    fireEvent.click(
      within(widgetList).getByRole('button', { name: /RAM & Linh kiện/i }),
    );
    expect(
      screen.getByRole('button', { name: /Kingston Fury Beast 16GB DDR5/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Samsung 990 EVO 1TB/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /RTX 4060 8GB/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ryzen 5 7500F/i }),
    ).toBeInTheDocument();
  });
});
