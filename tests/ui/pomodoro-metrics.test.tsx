import '@testing-library/jest-dom/vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WidgetShellContext,
  type WidgetShellContextValue,
} from '@/components/grid/WidgetShell';
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';
import { usePomodoro } from '@/hooks/usePomodoro';
import { clearWidgetQueryClientCache } from '@/hooks/useWidgetQuery';
import { getTodayVnDate } from '@/lib/domain/metrics';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import type { PersonalMetricsConfig } from '@/lib/schemas/widgets';
import { DASHBOARD_STORAGE_KEY } from '@/lib/storage/local-storage-adapter';
import { PersonalMetricsWidget } from '@/widgets/personal-metrics/PersonalMetricsWidget';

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
              apparentTemperature: 29,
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
                precipitationProbabilityMax: 15,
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

    if (url.startsWith('/api/gold')) {
      return new Response(
        JSON.stringify({
          data: {
            world: {
              symbol: 'XAU/USD',
              priceUsd: 2648.5,
              changeUsd: 12.4,
              changePercent: 0.47,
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
                    name: 'Vàng miếng SJC 1L - 10L',
                    buyPrice: 8400000,
                    sellPrice: 8650000,
                    unit: 'đ/chỉ',
                  },
                ],
              },
            ],
          },
          updatedAt: '2026-11-29T10:00:00.000Z',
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
                price: 1250.45,
                previousClose: 1244,
                change: 6.45,
                changePercent: 0.52,
              },
            ],
          },
          updatedAt: '2026-11-29T10:00:00.000Z',
          source: 'live',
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

describe('Pomodoro -> Deep Work & Water Cup Volume Flow', () => {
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

  it('catches up after a suspended tab and completes only once', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const { result } = renderHook(() => usePomodoro({ onComplete }));
    const startedAt = Date.now();
    act(() => result.current.startFocus());

    // Move wall-clock time without running the interval callbacks.
    act(() => {
      vi.setSystemTime(startedAt + 60_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.formattedTime).toBe('24:00');

    act(() => {
      vi.setSystemTime(startedAt + 25 * 60_000);
      vi.advanceTimersByTime(1000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.formattedTime).toBe('00:00');
    expect(result.current.isRunning).toBe(false);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith(25);
  });

  it('tự động cộng thời gian Pomodoro Focus về 00:00 vào Deep Work (đơn vị giờ), cập nhật history và hiện thông báo', async () => {
    const doc = {
      ...createDashboardFromTemplate('it-life'),
      hasCompletedOnboarding: true,
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-metrics-1')).toBeInTheDocument();
    });

    vi.useFakeTimers();

    // Bắt đầu phiên Focus 25 phút và chạy hết về 00:00
    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    expect(screen.getByTestId('mini-pill-focus')).toHaveTextContent('25:00');

    act(() => {
      vi.advanceTimersByTime(25 * 60 * 1000);
    });

    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('00:00');
    expect(screen.queryByTestId('mini-pill-focus')).not.toBeInTheDocument();

    // Thông báo gọn xác nhận đã cộng +25 phút vào Deep Work kèm nút Hoàn tác
    expect(screen.getByRole('status')).toHaveTextContent(
      'Đã cộng +25 phút vào Deep Work',
    );

    // Kiểm tra dữ liệu đã cộng 0.42 giờ (25/60) và lưu history ngày hôm nay vào localStorage
    const saved = JSON.parse(
      window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!,
    );
    const metrics = saved.widgets['w-metrics-1'].config.metrics as Array<{
      id: string;
      value: number;
      history: Array<{ date: string; value: number }>;
    }>;
    const deepWork = metrics.find((m) => m.id === 'deep-work');
    expect(deepWork?.value).toBe(3.42);
    const today = getTodayVnDate();
    expect(deepWork?.history.find((h) => h.date === today)?.value).toBe(3.42);

    // Bấm Hoàn tác trên toast -> khôi phục lại số giờ Deep Work trước đó
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    const restored = JSON.parse(
      window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!,
    );
    const restoredMetrics = restored.widgets['w-metrics-1'].config.metrics as Array<{
      id: string;
      value: number;
    }>;
    expect(restoredMetrics.find((m) => m.id === 'deep-work')?.value).toBe(3);
  });

  it('cộng thẳng số phút vào chỉ số Deep Work khi đơn vị là phút (chỉ 1 lần khi chạm 00:00)', async () => {
    const base = createDashboardFromTemplate('student-study');
    const doc = {
      ...base,
      hasCompletedOnboarding: true,
      widgets: {
        ...base.widgets,
        'w-metrics-1': {
          ...base.widgets['w-metrics-1']!,
          config: {
            metrics: [
              {
                id: 'deep-work',
                name: 'Deep Work',
                value: 15,
                target: 120,
                unit: 'phút',
                step: 25,
                history: [],
              },
            ],
          },
        },
      },
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-metrics-1')).toBeInTheDocument();
    });

    vi.useFakeTimers();

    // Giảm về 5 phút (nhấn 4 lần) rồi chạy hết về 00:00
    const decBtn = screen.getByRole('button', { name: 'Giảm 5 phút Focus' });
    fireEvent.click(decBtn);
    fireEvent.click(decBtn);
    fireEvent.click(decBtn);
    fireEvent.click(decBtn);
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('05:00');

    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    act(() => {
      vi.advanceTimersByTime(6 * 60 * 1000);
    });

    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('00:00');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Đã cộng +5 phút vào Deep Work',
    );
    expect(screen.getByTestId('hud-metrics-rings')).toBeInTheDocument();
    expect(screen.getByTestId('accordion-widget-w-metrics-1')).toHaveTextContent(
      /🔥\s*1 ngày/,
    );
    // Mở widget Chỉ số học tập để xác nhận chi tiết 20 phút / 120 phút
    fireEvent.click(screen.getByRole('button', { name: /Chỉ số học tập/i }));
    expect(screen.getByTestId('accordion-widget-w-metrics-1')).toHaveTextContent(
      /20\s*phút\s*\/\s*120\s*phút/,
    );
  });

  it('hỏi dung tích cốc ml ở lần đầu bấm + Uống nước, gán step = cupVolumeMl, hiển thị nhãn cỡ cốc và cho phép đổi lại', () => {
    let latestConfig: PersonalMetricsConfig = {
      metrics: [
        {
          id: 'water-ml',
          name: 'Uống nước',
          value: 500,
          target: 2000,
          unit: 'ml',
          step: 250,
          history: [],
        },
      ],
    };

    const handleConfigChange = vi.fn((next: PersonalMetricsConfig) => {
      latestConfig = next;
    });

    const { rerender } = render(
      <PersonalMetricsWidget
        instanceId="w-metrics-1"
        config={latestConfig}
        onConfigChange={handleConfigChange}
      />,
    );

    // Chưa thiết lập cupVolumeMl -> chưa mở prompt sẵn
    expect(screen.queryByTestId('water-cup-prompt-water-ml')).not.toBeInTheDocument();
    expect(screen.getByTestId('water-cup-unset-water-ml')).toHaveTextContent(
      'Chọn cỡ cốc',
    );

    // Bấm nút + lần đầu -> hiện hộp chọn nhanh dung tích cốc và chưa cộng số
    fireEvent.click(
      screen.getByRole('button', { name: 'Tăng Uống nước (chọn dung tích cốc)' }),
    );
    const prompt = screen.getByTestId('water-cup-prompt-water-ml');
    expect(prompt).toHaveTextContent('Cốc của bạn dung tích bao nhiêu ml?');
    expect(screen.getByRole('button', { name: '200 ml' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '250 ml' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '300 ml' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '500 ml' })).toBeInTheDocument();
    expect(handleConfigChange).not.toHaveBeenCalled();

    // Chọn mức 300 ml -> lưu cupVolumeMl = 300 và step = 300
    fireEvent.click(screen.getByRole('button', { name: '300 ml' }));
    expect(handleConfigChange).toHaveBeenCalledTimes(1);
    expect(latestConfig.metrics[0]?.cupVolumeMl).toBe(300);
    expect(latestConfig.metrics[0]?.step).toBe(300);

    rerender(
      <PersonalMetricsWidget
        instanceId="w-metrics-1"
        config={latestConfig}
        onConfigChange={handleConfigChange}
      />,
    );

    expect(screen.queryByTestId('water-cup-prompt-water-ml')).not.toBeInTheDocument();
    const cupBadge = screen.getByTestId('water-cup-badge-water-ml');
    expect(cupBadge).toHaveTextContent('+300ml');

    // Từ giờ mỗi lần bấm + sẽ cộng đúng 300 ml
    fireEvent.click(
      screen.getByRole('button', { name: 'Tăng Uống nước thêm 300' }),
    );
    expect(latestConfig.metrics[0]?.value).toBe(800);

    rerender(
      <PersonalMetricsWidget
        instanceId="w-metrics-1"
        config={latestConfig}
        onConfigChange={handleConfigChange}
      />,
    );

    // Bấm vào nhãn +300ml -> đổi lại bằng ô tự nhập 450 ml
    fireEvent.click(cupBadge);
    expect(screen.getByTestId('water-cup-prompt-water-ml')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tự nhập dung tích cốc (ml)'), {
      target: { value: '450' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(latestConfig.metrics[0]?.cupVolumeMl).toBe(450);
    expect(latestConfig.metrics[0]?.step).toBe(450);

    rerender(
      <PersonalMetricsWidget
        instanceId="w-metrics-1"
        config={latestConfig}
        onConfigChange={handleConfigChange}
      />,
    );

    expect(screen.getByTestId('water-cup-badge-water-ml')).toHaveTextContent(
      '+450ml',
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Tăng Uống nước thêm 450' }),
    );
    expect(latestConfig.metrics[0]?.value).toBe(1250);
  });

  it('tự hiển thị hộp chọn dung tích cốc ngay khi mở Cài đặt nếu Uống nước chưa có cupVolumeMl', () => {
    const shellValue: WidgetShellContextValue = {
      settingsOpen: true,
      setSettingsOpen: vi.fn(),
      registerRefresh: vi.fn(),
    };

    render(
      <WidgetShellContext.Provider value={shellValue}>
        <PersonalMetricsWidget
          instanceId="w-metrics-settings"
          config={{
            metrics: [
              {
                id: 'water-ml',
                name: 'Uống nước',
                value: 0,
                target: 2000,
                unit: 'ml',
                step: 250,
                history: [],
              },
            ],
          }}
          onConfigChange={vi.fn()}
        />
      </WidgetShellContext.Provider>,
    );

    expect(
      screen.getByTestId('water-cup-prompt-water-ml'),
    ).toHaveTextContent('Cốc của bạn dung tích bao nhiêu ml?');
  });

  it('liên kết 2 chiều nút Học ngay ↔ Focus Mode, hiển thị tiến độ còn thiếu và badge Đủ mục tiêu ngày ✓ + toast chúc mừng', async () => {
    const doc = {
      ...createDashboardFromTemplate('it-life'),
      hasCompletedOnboarding: true,
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-metrics-1')).toBeInTheDocument();
    });

    // Mở widget Chỉ số cá nhân
    fireEvent.click(screen.getByRole('button', { name: /Chỉ số cá nhân/i }));

    // Hiển thị dòng trạng thái còn thiếu cho Uống nước (1500/2000 ml) & Deep Work (3/6 giờ)
    expect(screen.getByTestId('metric-goal-status-water-ml')).toHaveTextContent(
      'Còn thiếu 500 ml',
    );
    expect(screen.getByTestId('metric-goal-status-deep-work')).toHaveTextContent(
      'Còn thiếu 180 phút nữa để đủ mục tiêu hôm nay',
    );

    vi.useFakeTimers();

    // Bấm ▶ Học ngay ngay trên dòng Deep Work -> kích hoạt Focus Mode & đồng bộ đếm ngược
    fireEvent.click(screen.getByTestId('focus-start-btn-deep-work'));
    expect(screen.getByRole('switch', { name: 'Focus Mode' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByTestId('focus-running-badge-deep-work')).toHaveTextContent(
      'Đang học · 25:00',
    );
    expect(screen.getByTestId('accordion-widget-w-metrics-1')).toHaveTextContent(
      '25:00 · 3/6 giờ',
    );

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('focus-running-badge-deep-work')).toHaveTextContent(
      'Đang học · 24:57',
    );
    expect(screen.getByTestId('accordion-widget-w-metrics-1')).toHaveTextContent(
      '24:57 · 3/6 giờ',
    );

    // Tạm dừng Focus trước khi bấm + hoàn thành mục tiêu Uống nước -> hiện badge Đủ mục tiêu ngày ✓ + toast chúc mừng Peak-End Rule
    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Tăng Uống nước (chọn dung tích cốc)' }),
    );
    fireEvent.click(screen.getByRole('button', { name: '500 ml' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Tăng Uống nước thêm 500' }),
    );

    expect(screen.getByTestId('metric-goal-badge-water-ml')).toHaveTextContent(
      'Đủ mục tiêu ngày ✓',
    );
    const celebrationToast = screen.getByTestId('hud-toast-banner');
    expect(celebrationToast).toHaveAttribute('role', 'status');
    expect(celebrationToast).toHaveTextContent(
      'Chúc mừng! Bạn đã đạt 100% mục tiêu "Uống nước" hôm nay',
    );
  });

  it('bảo toàn dữ liệu uống nước & cộng tay Deep Work khi thao tác song song lúc Focus chạy, và Undo chỉ hoàn tác phiên Focus', async () => {
    const base = createDashboardFromTemplate('it-life');
    const doc = {
      ...base,
      hasCompletedOnboarding: true,
      widgets: {
        ...base.widgets,
        'w-metrics-1': {
          ...base.widgets['w-metrics-1']!,
          config: {
            metrics: [
              {
                id: 'water-ml',
                name: 'Uống nước',
                value: 0,
                target: 2000,
                unit: 'ml',
                step: 250,
                history: [],
              },
              {
                id: 'deep-work',
                name: 'Deep Work',
                value: 1,
                target: 6,
                unit: 'giờ',
                step: 1,
                history: [],
              },
            ],
          },
        },
      },
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-metrics-1')).toBeInTheDocument();
    });

    // Mở thẻ Chỉ số cá nhân
    fireEvent.click(screen.getByRole('button', { name: /Chỉ số cá nhân/i }));

    vi.useFakeTimers();

    // 1. Bật Focus Mode (25 phút) và cho chạy trước 5 giây -> 24:55
    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('24:55');

    // 2. Trong lúc Focus đang chạy: chọn cốc 300 ml, bấm + uống nước 2 lần -> 600 ml, đồng thời +1 giờ Deep Work thủ công -> 2 giờ
    fireEvent.click(screen.getByTestId('water-cup-unset-water-ml'));
    fireEvent.click(screen.getByRole('button', { name: '300 ml' }));
    const plusWaterBtn = screen.getByRole('button', {
      name: 'Tăng Uống nước thêm 300',
    });
    fireEvent.click(plusWaterBtn);
    fireEvent.click(plusWaterBtn);
    fireEvent.click(
      screen.getByRole('button', { name: 'Tăng Deep Work thêm 1' }),
    );

    const metricsCard = screen.getByTestId('accordion-widget-w-metrics-1');
    expect(metricsCard).toHaveTextContent(/600\s*ml\s*\/\s*2000\s*ml/);
    expect(metricsCard).toHaveTextContent(/2\s*giờ\s*\/\s*6\s*giờ/);

    // 3. Để Focus chạy hết về 00:00 -> tự cộng +25 phút (0.42 giờ) vào Deep Work
    act(() => {
      vi.advanceTimersByTime(25 * 60 * 1000);
    });

    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('00:00');
    expect(metricsCard).toHaveTextContent(/600\s*ml\s*\/\s*2000\s*ml/);
    expect(metricsCard).toHaveTextContent(/2\.42\s*giờ\s*\/\s*6\s*giờ/);

    // 4. Bấm Hoàn tác (Undo) trên toast Focus -> chỉ hoàn tác phần +0.42 giờ của Focus (về lại 2 / 6 giờ), giữ nguyên 600 ml nước đã uống
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));

    expect(metricsCard).toHaveTextContent(/2\s*giờ\s*\/\s*6\s*giờ/);
    expect(metricsCard).toHaveTextContent(/600\s*ml\s*\/\s*2000\s*ml/);

    const storedAfterUndo = JSON.parse(
      window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!,
    );
    const savedMetrics = storedAfterUndo.widgets['w-metrics-1'].config
      .metrics as Array<{ id: string; value: number; cupVolumeMl?: number }>;
    expect(savedMetrics.find((m) => m.id === 'water-ml')?.value).toBe(600);
    expect(savedMetrics.find((m) => m.id === 'water-ml')?.cupVolumeMl).toBe(300);
    expect(savedMetrics.find((m) => m.id === 'deep-work')?.value).toBe(2);
  });
});
