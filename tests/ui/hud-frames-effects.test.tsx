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
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';
import { clearWidgetQueryClientCache } from '@/hooks/useWidgetQuery';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { DASHBOARD_STORAGE_KEY } from '@/lib/storage/local-storage-adapter';
import { ExamCountdownWidget } from '@/widgets/exam-countdown/ExamCountdownWidget';

function mockApiFetch() {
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
              observedAt: '2026-11-29T09:00',
            },
            daily: [
              {
                date: '2026-11-29',
                weatherCode: 1,
                tempMax: 29,
                tempMin: 21,
                precipitationProbabilityMax: 10,
              },
            ],
          },
          updatedAt: '2026-11-29T09:00:00.000Z',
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
          updatedAt: '2026-11-29T09:00:00.000Z',
          source: 'cache',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        data: {},
        updatedAt: '2026-11-29T09:00:00.000Z',
        source: 'live',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });
}

function seedOnboardedStudy() {
  const doc = {
    ...createDashboardFromTemplate('student-study'),
    hasCompletedOnboarding: true,
  };
  window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));
  return doc;
}

describe('HUD Frames, Ambient Effects, Personalization & UX Safety', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearWidgetQueryClientCache();
    mockApiFetch();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.restoreAllMocks();
    clearWidgetQueryClientCache();
  });

  it('cho phép chọn 3 khung mèo, fallback SVG khi ảnh lỗi, chọn 3 khung SVG và bật/tắt hiệu ứng bên trong', async () => {
    seedOnboardedStudy();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    });

    const panel = screen.getByTestId('corner-hud-panel');
    expect(panel).toHaveClass('overflow-visible');

    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));

    // 1. Chọn khung 2 Bé Mèo (cat-duo) -> hiển thị /frames/cat-duo-top.png và fallback SVG khi onError
    fireEvent.click(await screen.findByRole('button', { name: '2 Bé Mèo' }));
    const overlay = screen.getByTestId('hud-frame-overlay');
    expect(overlay).toHaveAttribute('data-frame-id', 'cat-duo');
    const duoImg = screen.getByTestId('cat-frame-image-cat-duo');
    expect(duoImg).toHaveAttribute('src', '/frames/cat-duo-top.png');
    fireEvent.error(duoImg);
    expect(screen.getByTestId('cat-frame-fallback')).toBeInTheDocument();

    // 2. Kiểm tra cat-bsh, cat-tabby và 3 khung SVG
    fireEvent.click(screen.getByRole('button', { name: 'Mèo Anh' }));
    expect(screen.getByTestId('cat-frame-image-cat-bsh')).toHaveAttribute(
      'src',
      '/frames/cat-bsh-top.png',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mèo Ta' }));
    expect(screen.getByTestId('cat-frame-image-cat-tabby')).toHaveAttribute(
      'src',
      '/frames/cat-tabby-top.png',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Hoa hồng bạc' }));
    expect(screen.getByTestId('vector-frame-silver-rose-top')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cyber HUD' }));
    expect(screen.getByTestId('vector-frame-cyber-hud-top')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Anh đào' }));
    expect(screen.getByTestId('vector-frame-sakura-dusk-top')).toBeInTheDocument();

    // 3. Bật hiệu ứng Sao sáng -> kiểm tra 12 DOM nodes & cơ chế tạm dừng theo pin/tab/thu gọn
    fireEvent.click(screen.getByRole('button', { name: 'Sao sáng' }));
    const ambient = screen.getByTestId('ambient-effect-layer');
    expect(ambient).toHaveAttribute('data-effect', 'starlight');
    expect(ambient).toHaveAttribute('data-paused', 'false');
    expect(ambient.children.length).toBeLessThanOrEqual(14);
    expect(ambient.children.length).toBe(12);

    // Tạm dừng khi bật Tiết kiệm pin
    fireEvent.click(screen.getByLabelText('Chế độ Tiết kiệm pin'));
    expect(ambient).toHaveAttribute('data-paused', 'true');
    fireEvent.click(screen.getByLabelText('Chế độ Tiết kiệm pin'));
    expect(ambient).toHaveAttribute('data-paused', 'false');

    // Tạm dừng khi ẩn tab
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(ambient).toHaveAttribute('data-paused', 'true');

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(ambient).toHaveAttribute('data-paused', 'false');

    // Tạm dừng khi thu gọn về Mini Pill
    fireEvent.click(screen.getByRole('button', { name: /Thu gọn về Mini Pill/i }));
    expect(ambient).toHaveAttribute('data-paused', 'true');
    fireEvent.click(screen.getByTestId('mini-pill'));

    // Đổi sang Cánh hoa & tắt hẳn
    fireEvent.click(screen.getByRole('button', { name: 'Cánh hoa' }));
    expect(screen.getByTestId('ambient-effect-layer')).toHaveAttribute(
      'data-effect',
      'petals',
    );
    expect(screen.getByTestId('ambient-effect-layer').children.length).toBe(7);

    fireEvent.click(screen.getByRole('button', { name: 'Tắt' }));
    expect(screen.queryByTestId('ambient-effect-layer')).not.toBeInTheDocument();
  });

  it('áp dụng 4 Vibe Presets, lời chào Header, Font/Mật độ và Color Picker tự do', async () => {
    seedOnboardedStudy();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    });

    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));

    // Vibe Mèo Cozy: khung cat-duo + petals + font rounded
    fireEvent.click(await screen.findByRole('button', { name: 'Mèo Cozy' }));
    const panel = screen.getByTestId('corner-hud-panel');
    expect(panel).toHaveAttribute('data-font', 'rounded');
    expect(screen.getByTestId('hud-frame-overlay')).toHaveAttribute(
      'data-frame-id',
      'cat-duo',
    );
    expect(screen.getByTestId('ambient-effect-layer')).toHaveAttribute(
      'data-effect',
      'petals',
    );

    // Vibe Dev Mono: khung cyber-hud + font mono + midnight
    fireEvent.click(screen.getByRole('button', { name: 'Dev Mono' }));
    expect(panel).toHaveAttribute('data-font', 'mono');
    expect(screen.getByTestId('hud-frame-overlay')).toHaveAttribute(
      'data-frame-id',
      'cyber-hud',
    );

    // Lời chào Header + công tắc ẩn/hiện
    fireEvent.change(screen.getByLabelText('Lời chào Header'), {
      target: { value: 'Chào buổi tối, Bảo' },
    });
    expect(screen.getByTestId('hud-header-greeting')).toHaveTextContent(
      'Chào buổi tối, Bảo',
    );
    fireEvent.click(screen.getByLabelText('Hiện lời chào'));
    expect(screen.queryByTestId('hud-header-greeting')).not.toBeInTheDocument();

    // Color picker tự do & mật độ Gọn
    fireEvent.change(screen.getByLabelText('Chọn màu nhấn tùy ý'), {
      target: { value: '#ff5500' },
    });
    const rootMain = screen.getByRole('main', { name: 'VN Corner HUD' });
    expect(rootMain.style.getPropertyValue('--accent')).toBe('#ff5500');

    fireEvent.click(screen.getByRole('button', { name: 'Gọn' }));
    expect(panel).toHaveAttribute('data-density', 'compact');
  });

  it('bỏ nút ✕ trên header widget, đổi sang ← Xong khi mở cài đặt và Ẩn widget kèm Hoàn tác 5 giây', async () => {
    seedOnboardedStudy();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    });

    // Mở widget Đếm ngược lịch thi -> tuyệt đối không có nút Xóa trên header thẻ
    fireEvent.click(screen.getByRole('button', { name: /Đếm ngược lịch thi/i }));
    expect(screen.queryByTitle('Xóa widget')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Xóa Đếm ngược lịch thi' }),
    ).not.toBeInTheDocument();

    // Bấm Cài đặt -> thanh đầu chuyển sang ← Xong và đáy có nút "Ẩn widget này"
    fireEvent.click(
      screen.getByRole('button', { name: 'Cài đặt Đếm ngược lịch thi' }),
    );
    expect(
      screen.getByRole('button', { name: 'Xong cài đặt Đếm ngược lịch thi' }),
    ).toBeInTheDocument();
    const hideBtn = screen.getByRole('button', { name: 'Ẩn widget này' });
    expect(hideBtn).toBeInTheDocument();

    // Bấm Ẩn widget này -> ẩn widget & hiện Hoàn tác
    fireEvent.click(hideBtn);
    expect(
      screen.queryByTestId('accordion-widget-w-exam-1'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('3 bật');
    expect(screen.getByRole('status')).toHaveTextContent(/Đã ẩn widget/i);

    // Bấm Hoàn tác -> khôi phục lại widget ngay
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    expect(screen.getByTestId('accordion-widget-w-exam-1')).toBeInTheDocument();
    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');

    // Xác nhận thông báo Ẩn tự đóng sau 5 giây bằng fake timers
    vi.useFakeTimers();
    fireEvent.click(
      screen.getByRole('button', { name: 'Cài đặt Đếm ngược lịch thi' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn widget này' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Đã ẩn widget/i);

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('dừng ticker 1000ms của ExamCountdownWidget khi thẻ đóng hoặc ẩn tab', () => {
    vi.useFakeTimers();
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');

    const { rerender } = render(
      <ExamCountdownWidget
        instanceId="exam-perf"
        config={{ exams: [] }}
        isExpanded={false}
        onConfigChange={vi.fn()}
      />,
    );

    const callsCollapsed = setIntervalSpy.mock.calls.filter(
      ([, delay]) => delay === 1000,
    ).length;
    expect(callsCollapsed).toBe(0);

    // Bung thẻ và tab visible -> chạy ticker 1000ms
    rerender(
      <ExamCountdownWidget
        instanceId="exam-perf"
        config={{ exams: [] }}
        isExpanded={true}
        onConfigChange={vi.fn()}
      />,
    );
    const callsExpanded = setIntervalSpy.mock.calls.filter(
      ([, delay]) => delay === 1000,
    ).length;
    expect(callsExpanded).toBe(1);
  });
});
