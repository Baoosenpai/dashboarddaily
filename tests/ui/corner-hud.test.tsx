import '@testing-library/jest-dom/vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccordionWidgetItem } from '@/components/hud/AccordionWidgetItem';
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';
import { clearWidgetQueryClientCache } from '@/hooks/useWidgetQuery';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { MAX_WALLPAPER_STORAGE_CHARS } from '@/lib/schemas/dashboard';
import { DASHBOARD_STORAGE_KEY } from '@/lib/storage/local-storage-adapter';

function mockApiFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url.startsWith('/api/weather')) {
      return new Response(
        JSON.stringify({
          data: {
            latitude: 10.82,
            longitude: 106.63,
            timezone: 'Asia/Ho_Chi_Minh',
            current: {
              temperature: 25.4,
              apparentTemperature: 27.1,
              humidity: 72,
              windSpeed: 11,
              weatherCode: 1,
              observedAt: '2026-11-28T16:00',
            },
            daily: [
              {
                date: '2026-11-28',
                weatherCode: 1,
                tempMax: 32,
                tempMin: 24,
                precipitationProbabilityMax: 20,
              },
            ],
          },
          updatedAt: '2026-11-28T09:00:00.000Z',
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
              {
                code: 'E5_RON92',
                name: 'Xăng E5 RON 92-II',
                zone1Price: 18390,
                zone2Price: 18750,
              },
            ],
          },
          updatedAt: '2026-11-28T09:00:00.000Z',
          source: 'cache',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({ error: { code: 'UPSTREAM_ERROR', message: 'Not mocked' } }),
      { status: 404 },
    );
  });
}

describe('Glassy Corner HUD (432px)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearWidgetQueryClientCache();
    mockApiFetch();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.restoreAllMocks();
    clearWidgetQueryClientCache();
  });

  it('hiển thị Mini Pill dữ liệu sống và đóng/mở Corner Panel qua click & phím tắt Alt + D', async () => {
    render(<CornerHudRoot />);

    const panel = screen.getByTestId('corner-hud-panel');
    const miniPill = screen.getByTestId('mini-pill');

    expect(panel).toHaveAttribute('aria-hidden', 'false');
    expect(miniPill).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Alt + D')).toBeInTheDocument();

    await waitFor(() => {
      expect(miniPill).toHaveTextContent('25°C');
      expect(miniPill).toHaveTextContent('21.050 đ');
    });

    // Thu gọn về Mini Pill bằng nút -
    fireEvent.click(
      screen.getByRole('button', { name: /Thu gọn về Mini Pill/i }),
    );
    expect(panel).toHaveAttribute('aria-hidden', 'true');
    expect(miniPill).toHaveAttribute('aria-expanded', 'false');

    // Mở lại bằng phím tắt Alt + D
    fireEvent.keyDown(window, { key: 'd', altKey: true });
    expect(panel).toHaveAttribute('aria-hidden', 'false');
    expect(miniPill).toHaveAttribute('aria-expanded', 'true');

    // Đóng lại bằng Alt + D
    fireEvent.keyDown(window, { key: 'D', altKey: true });
    expect(panel).toHaveAttribute('aria-hidden', 'true');
  });

  it('bật/tắt Khay Tùy biến, đổi nền/sliders/màu nhấn và sắp xếp + ẩn/hiện widget', async () => {
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('5 bật');
    });

    // Bật khay Tùy biến
    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));
    expect(screen.getByTestId('customizer-tray')).toBeInTheDocument();

    // Đổi chế độ nền sang Dark Acrylic & Xanh đêm
    const stage = screen.getByTestId('backdrop-stage');
    expect(stage).toHaveAttribute('data-bg-mode', 'wallpaper');
    fireEvent.click(screen.getByRole('button', { name: 'Dark Acrylic' }));
    expect(stage).toHaveAttribute('data-bg-mode', 'acrylic');
    fireEvent.click(screen.getByRole('button', { name: 'Xanh đêm' }));
    expect(stage).toHaveAttribute('data-bg-mode', 'midnight');

    // Chỉnh slider Độ đặc kính & Độ mờ Blur + chọn màu nhấn Xanh ngọc
    fireEvent.change(screen.getByLabelText('Độ đặc kính'), {
      target: { value: '84' },
    });
    fireEvent.change(screen.getByLabelText('Độ mờ Blur'), {
      target: { value: '14' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Màu nhấn Xanh ngọc' }));

    const rootMain = screen.getByRole('main', { name: 'VN Corner HUD' });
    expect(rootMain.style.getPropertyValue('--glass-alpha')).toBe('0.84');
    expect(rootMain.style.getPropertyValue('--glass-blur')).toBe('14px');
    expect(rootMain.style.getPropertyValue('--accent')).toBe('#34d399');

    // Ẩn widget đầu tiên qua checkbox
    const weatherCheckbox = screen.getByRole('checkbox', { name: 'Thời tiết' });
    fireEvent.click(weatherCheckbox);
    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    expect(
      screen.queryByTestId('accordion-widget-w-weather-1'),
    ).not.toBeInTheDocument();

    // Bật lại widget
    fireEvent.click(weatherCheckbox);
    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('5 bật');
    expect(screen.getByTestId('accordion-widget-w-weather-1')).toBeInTheDocument();

    // Đổi thứ tự dọc widget Thời tiết xuống vị trí thứ 2
    fireEvent.click(
      screen.getByRole('button', { name: 'Đưa Thời tiết xuống' }),
    );
    const savedRaw = window.localStorage.getItem(DASHBOARD_STORAGE_KEY);
    expect(savedRaw).not.toBeNull();
    const savedDoc = JSON.parse(savedRaw!);
    expect(savedDoc.appearance.widgetOrder[1]).toBe('w-weather-1');
  });

  it('hoạt động Accordion 1 dòng tóm tắt, mở/thu gọn tất cả và giữ Pomodoro Focus trên Mini Pill', async () => {
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(
        screen.getByTestId('accordion-widget-w-evn-1'),
      ).toBeInTheDocument();
    });

    // Bấm thẻ EVN để bung nội dung đầy đủ
    const evnToggle = screen.getByRole('button', { name: /Tiền điện EVN 5 bậc/i });
    expect(evnToggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(evnToggle);
    expect(evnToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('evn-total-amount')).toBeInTheDocument();

    // Mở tất cả / Thu gọn tất cả
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả thẻ' }));
    expect(
      screen.getByRole('button', { name: 'Thu gọn tất cả thẻ' }),
    ).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(
      screen.getByRole('button', { name: 'Thu gọn tất cả thẻ' }),
    );
    expect(evnToggle).toHaveAttribute('aria-expanded', 'false');

    // Chuyển sang fake timers sau khi load async xong để test Pomodoro chính xác
    vi.useFakeTimers();

    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('25:00');
    expect(screen.queryByTestId('mini-pill-focus')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tăng 5 phút Focus' }));
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('30:00');
    fireEvent.click(screen.getByRole('button', { name: 'Giảm 5 phút Focus' }));
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('25:00');

    // Bắt đầu Focus -> hiện trong Mini Pill và đếm ngược
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    expect(screen.getByTestId('mini-pill-focus')).toHaveTextContent('25:00');

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('24:57');
    expect(screen.getByTestId('mini-pill-focus')).toHaveTextContent('24:57');

    // Tạm dừng & Đặt lại -> ẩn khỏi Mini Pill
    fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng' }));
    expect(screen.queryByTestId('mini-pill-focus')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại đồng hồ Focus' }));
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('25:00');
  });

  it('tương thích ngược localStorage cũ (không có appearance) và giữ ảnh nền quá lớn ở phiên hiện tại', async () => {
    const legacyDoc = createDashboardFromTemplate('student-study');
    expect(legacyDoc.appearance).toBeUndefined();
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(legacyDoc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    });

    const rootMain = screen.getByRole('main', { name: 'VN Corner HUD' });
    expect(rootMain.style.getPropertyValue('--glass-alpha')).toBe('0.72');
    expect(rootMain.style.getPropertyValue('--glass-blur')).toBe('26px');
    expect(rootMain.style.getPropertyValue('--accent')).toBe('#38bdf8');

    // Giả lập upload ảnh nền lớn hơn MAX_WALLPAPER_STORAGE_CHARS
    const hugeDataUrl = `data:image/png;base64,${'A'.repeat(MAX_WALLPAPER_STORAGE_CHARS + 50)}`;
    const originalFileReader = globalThis.FileReader;
    class MockFileReader {
      result: string | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        this.result = hugeDataUrl;
        this.onload?.();
      }
    }
    vi.stubGlobal('FileReader', MockFileReader as unknown as typeof FileReader);

    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));
    const fileInput = screen.getByLabelText('Tải ảnh nền riêng');
    const bigFile = new File(['fake-image'], 'wallpaper.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        /chỉ áp dụng trong phiên hiện tại/i,
      );
    });

    const storedAfter = JSON.parse(
      window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!,
    );
    expect(storedAfter.appearance.customWallpaperDataUrl).toBeNull();
    vi.stubGlobal('FileReader', originalFileReader);
  });

  it('cô lập lỗi từng thẻ Accordion thông qua WidgetErrorBoundary', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    function CrashingChild(): null {
      throw new Error('Crash cục bộ trong thẻ');
    }

    render(
      <div>
        <AccordionWidgetItem
          instanceId="crash-1"
          title="Thẻ Lỗi"
          iconName="Cpu"
          summaryText="--"
          isExpanded={true}
          onToggleExpand={() => {}}
          onRemove={() => {}}
        >
          <CrashingChild />
        </AccordionWidgetItem>
        <AccordionWidgetItem
          instanceId="safe-1"
          title="Thẻ An Toàn"
          iconName="Zap"
          summaryText="205.308 đ"
          isExpanded={true}
          onToggleExpand={() => {}}
          onRemove={() => {}}
        >
          <div>Nội dung an toàn vẫn chạy</div>
        </AccordionWidgetItem>
      </div>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Crash cục bộ trong thẻ',
    );
    expect(screen.getByText('Nội dung an toàn vẫn chạy')).toBeInTheDocument();
  });
});
