import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccordionWidgetItem } from '@/components/hud/AccordionWidgetItem';
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';
import { ExportImportModal } from '@/components/layout/ExportImportModal';
import { PcPriceTrackerWidget } from '@/widgets/pc-price-tracker/PcPriceTrackerWidget';
import { clearWidgetQueryClientCache } from '@/hooks/useWidgetQuery';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { getWidgetSummaryText } from '@/lib/hud/summaries';
import type { PcPriceTrackerConfig } from '@/lib/schemas/widgets';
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
                brandId: 'btmh',
                brandName: 'Bảo Tín Mạnh Hải',
                sourceUrl: 'https://webgia.com/gia-vang/bao-tin-manh-hai/',
                unit: 'đ/chỉ',
                items: [
                  {
                    name: 'Nhẫn ép vỉ Kim Gia Bảo 999.9',
                    buyPrice: 8420000,
                    sellPrice: 8530000,
                    unit: 'đ/chỉ',
                  },
                ],
              },
              {
                brandId: 'btmc',
                brandName: 'Bảo Tín Minh Châu',
                sourceUrl: 'https://webgia.com/gia-vang/bao-tin-minh-chau/',
                unit: 'đ/chỉ',
                items: [
                  {
                    name: 'Nhẫn tròn trơn Vàng Rồng Thăng Long',
                    buyPrice: 8428000,
                    sellPrice: 8538000,
                    unit: 'đ/chỉ',
                  },
                ],
              },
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
          updatedAt: '2026-11-28T09:00:00.000Z',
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
                previousClose: 1244.0,
                change: 6.45,
                changePercent: 0.52,
              },
              {
                symbol: 'FPT',
                yahooSymbol: 'FPT.VN',
                shortName: 'FPT Corp',
                currency: 'VND',
                price: 138500,
                previousClose: 136000,
                change: 2500,
                changePercent: 1.84,
              },
            ],
          },
          updatedAt: '2026-11-28T09:00:00.000Z',
          source: 'live',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.startsWith('/api/music/oembed')) {
      const parsedReq = new URL(url, 'http://localhost');
      const targetUrl = parsedReq.searchParams.get('url') ?? '';
      let videoId = 'jfKfPfyJRdk';
      let title = 'lofi hip hop radio - beats to relax/study to';
      let authorName = 'Lofi Girl';

      if (targetUrl.includes('5qap5aO4i9A')) {
        videoId = '5qap5aO4i9A';
        title = 'Synthwave Chill Radio';
        authorName = 'Synth Wave';
      } else if (targetUrl.includes('DWcJFNfaw9c')) {
        videoId = 'DWcJFNfaw9c';
        title = 'Study Rain Ambience';
        authorName = 'Ambient Lab';
      }

      return new Response(
        JSON.stringify({
          videoId,
          canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
          title,
          authorName,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          cached: false,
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

function seedOnboardedItLife() {
  const doc = {
    ...createDashboardFromTemplate('it-life'),
    hasCompletedOnboarding: true,
  };
  window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));
  return doc;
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
    expect(panel).toHaveClass('glass-panel');
    expect(miniPill).toHaveAttribute('aria-expanded', 'true');
    expect(miniPill).toHaveClass('glass-pill');
    expect(screen.getByTestId('hud-header-clock')).toHaveClass('text-lg', 'font-bold');
    expect(screen.getByTestId('hud-header-date')).toBeInTheDocument();
    expect(screen.getByText('Alt + D')).toBeInTheDocument();

    await waitFor(() => {
      expect(miniPill).toHaveTextContent('25°C');
      expect(miniPill).toHaveTextContent('E10 21.050 đ/lít');
      expect(miniPill).toHaveTextContent('SJC 8,65 tr/chỉ');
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

    // Bỏ qua Alt + D khi focus đang nằm trong INPUT, TEXTAREA, SELECT hoặc contentEditable
    const inputEl = document.createElement('input');
    const textareaEl = document.createElement('textarea');
    const selectEl = document.createElement('select');
    const editableDiv = document.createElement('div');
    editableDiv.contentEditable = 'true';
    document.body.append(inputEl, textareaEl, selectEl, editableDiv);

    fireEvent.keyDown(inputEl, { key: 'd', altKey: true });
    fireEvent.keyDown(textareaEl, { key: 'd', altKey: true });
    fireEvent.keyDown(selectEl, { key: 'd', altKey: true });
    fireEvent.keyDown(editableDiv, { key: 'd', altKey: true });
    expect(panel).toHaveAttribute('aria-hidden', 'true');

    inputEl.remove();
    textareaEl.remove();
    selectEl.remove();
    editableDiv.remove();
  });

  it('đóng/mở Corner Panel đúng với Option + D trên macOS (key: ∂, code: KeyD) và bộ gõ tiếng Việt', async () => {
    seedOnboardedItLife();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    });

    const panel = screen.getByTestId('corner-hud-panel');
    const miniPill = screen.getByTestId('mini-pill');
    expect(panel).toHaveAttribute('aria-hidden', 'false');

    // Nhấn Option + D trên macOS (trả về key: '∂' kèm code: 'KeyD') -> thu gọn thanh
    fireEvent.keyDown(window, { altKey: true, key: '∂', code: 'KeyD' });
    expect(panel).toHaveAttribute('aria-hidden', 'true');
    expect(miniPill).toHaveAttribute('aria-expanded', 'false');

    // Nhấn lại Option + D -> mở lại thanh
    fireEvent.keyDown(window, { altKey: true, key: '∂', code: 'KeyD' });
    expect(panel).toHaveAttribute('aria-hidden', 'false');
    expect(miniPill).toHaveAttribute('aria-expanded', 'true');
  });

  it('hiển thị màn hình Onboarding khi localStorage trống, khóa Thời tiết mặc định, ẩn Linh kiện PC và lưu lựa chọn', async () => {
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('onboarding-panel')).toBeInTheDocument();
    });

    // Đồng hồ & Thời tiết mặc định bật sẵn và không tắt được; Pomodoro bar giữ ở đáy
    const defaultWeatherCheckbox = screen.getByRole('checkbox', {
      name: /Đồng hồ & Thời tiết/i,
    });
    expect(defaultWeatherCheckbox).toBeChecked();
    expect(defaultWeatherCheckbox).toBeDisabled();
    expect(screen.getByTestId('pomodoro-bar')).toBeInTheDocument();

    // Widget RAM & Linh kiện (pc-price-tracker) đã có mặt lại trên màn hình Onboarding
    const pcCheckbox = screen.getByRole('checkbox', { name: 'RAM & Linh kiện' });
    expect(pcCheckbox).toBeInTheDocument();
    expect(pcCheckbox).not.toBeChecked();

    // Tích chọn thêm Đếm ngược lịch thi và hoàn tất Onboarding
    fireEvent.click(screen.getByRole('checkbox', { name: 'Đếm ngược lịch thi' }));
    fireEvent.click(screen.getByTestId('complete-onboarding-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('onboarding-panel')).not.toBeInTheDocument();
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    });

    // Tóm tắt bên ngoài: Giá vàng trong nước (triệu/chỉ), Xăng E10 đ/lít và Chứng khoán
    await waitFor(() => {
      expect(
        screen.getByTestId('accordion-widget-w-gold-1'),
      ).toHaveTextContent('SJC 8,65 tr/chỉ');
      expect(
        screen.getByTestId('accordion-widget-w-petrolimex-1'),
      ).toHaveTextContent('E10 · 21.050 đ/lít');
      expect(
        screen.getByTestId('accordion-widget-w-stocks-1'),
      ).toHaveTextContent('^VNINDEX +0.52%');
    });

    const saved = JSON.parse(window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!);
    expect(saved.hasCompletedOnboarding).toBe(true);

    // Bung widget Giá vàng -> xem giá trong nước theo triệu đồng/chỉ cho 3 thương hiệu BTMH, BTMC, SJC
    fireEvent.click(screen.getByRole('button', { name: /Giá vàng/i }));
    await waitFor(() => {
      expect(screen.getByTestId('gold-domestic-spotlight')).toHaveTextContent(
        '8,65 triệu/chỉ',
      );
      expect(
        screen.getByRole('heading', { name: 'Bảo Tín Mạnh Hải' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Bảo Tín Minh Châu' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'SJC' })).toBeInTheDocument();
      expect(screen.getByText('8,42 tr/chỉ')).toBeInTheDocument();
    });

    // Bung widget Xăng dầu -> xem đơn vị đ/lít
    fireEvent.click(screen.getByRole('button', { name: /Xăng dầu/i }));
    await waitFor(() => {
      expect(
        screen.getByTestId('accordion-body-w-petrolimex-1'),
      ).toHaveTextContent('21.050 đ/lít');
    });

    // Bung widget Chứng khoán -> Hick's Law ẩn danh sách chọn nhanh khi đủ 3/3 mã, chỉ hiện nút "Đổi mã (3/3)"
    fireEvent.click(screen.getByRole('button', { name: /Chứng khoán/i }));
    expect(screen.queryByRole('button', { name: 'HPG' })).not.toBeInTheDocument();
    const togglePickerBtn = screen.getByRole('button', { name: 'Đổi mã (3/3)' });
    expect(togglePickerBtn).toBeInTheDocument();

    fireEvent.click(togglePickerBtn);
    await waitFor(() => {
      expect(screen.getByText('3/3 mã')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'HPG' })).toBeDisabled();
    });
  });

  it('mở màn hình Cài đặt (SettingsView) 4 tab không emoji/bleed-through, đổi nền/sliders/mật độ, bật/tắt 9 widget trực tiếp và sao lưu/đặt lại', async () => {
    seedOnboardedItLife();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    });

    // Mở màn hình Cài đặt (mặc định ở tab Giao diện), đồng thời ẩn nội dung dashboard phía sau chống xuyên chữ
    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));
    const settingsView = await screen.findByTestId('settings-view');
    expect(settingsView).toBeInTheDocument();
    expect(screen.getByTestId('hud-panel-header')).toHaveClass('opacity-0', 'pointer-events-none');
    expect(screen.getByTestId('hud-panel-body')).toHaveClass('opacity-0', 'pointer-events-none');
    expect(screen.getByTestId('settings-save-status')).toHaveTextContent(/^(Đã lưu|Đang lưu)$/);

    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    expect(settingsView.textContent ?? '').not.toMatch(emojiRegex);

    const appearanceTab = screen.getByRole('tab', { name: 'Giao diện' });
    const frameFxTab = screen.getByRole('tab', { name: 'Khung & FX' });
    const widgetTab = screen.getByRole('tab', { name: 'Widget' });
    const dataTab = screen.getByRole('tab', { name: 'Dữ liệu' });
    expect(appearanceTab).toHaveAttribute('aria-selected', 'true');
    expect(frameFxTab).toHaveAttribute('aria-selected', 'false');
    expect(widgetTab).toHaveAttribute('aria-selected', 'false');
    expect(dataTab).toHaveAttribute('aria-selected', 'false');

    // Live Preview Mini Card cập nhật tức thì khi nhập tên hiển thị và kéo sliders
    fireEvent.change(screen.getByLabelText('Lời chào Header'), {
      target: { value: 'Chào An' },
    });
    expect(screen.getByTestId('settings-preview-greeting')).toHaveTextContent('Chào An');

    // Đổi chế độ nền sang Dark Acrylic & Xanh đêm
    const stage = screen.getByTestId('backdrop-stage');
    expect(stage).toHaveAttribute('data-bg-mode', 'wallpaper');
    expect(stage).toHaveClass('z-0');
    expect(stage).not.toHaveClass('-z-10');
    expect(screen.getByTestId('backdrop-wallpaper-image')).toHaveAttribute(
      'src',
      '/wallpaper-sunset.svg',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dark Acrylic' }));
    expect(stage).toHaveAttribute('data-bg-mode', 'acrylic');
    fireEvent.click(screen.getByRole('button', { name: 'Xanh đêm' }));
    expect(stage).toHaveAttribute('data-bg-mode', 'midnight');

    // Tải ảnh nền qua trình Cắt & Căn nền mini -> nén WebP/JPEG và hiển thị ngay trong thanh 432px
    const croppedWebpDataUrl =
      'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    const origImage = globalThis.Image;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origToDataUrl = HTMLCanvasElement.prototype.toDataURL;

    URL.createObjectURL = vi.fn(() => 'blob:mock-wallpaper');
    URL.revokeObjectURL = vi.fn();
    class MockCanvasImage {
      naturalWidth = 1000;
      naturalHeight = 1600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', MockCanvasImage as unknown as typeof Image);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '#09090b',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      croppedWebpDataUrl,
    );

    const pngBytes = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const smallFile = new File([pngBytes], 'custom.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Tải ảnh nền riêng'), {
      target: { files: [smallFile] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('wallpaper-cropper-dialog')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));

    await waitFor(() => {
      expect(stage).toHaveAttribute('data-bg-mode', 'wallpaper');
      expect(screen.getByTestId('backdrop-wallpaper-image')).toHaveAttribute(
        'src',
        croppedWebpDataUrl,
      );
    });

    // Xóa ảnh nền riêng -> quay về nền mặc định
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ảnh nền riêng' }));
    expect(screen.getByTestId('backdrop-wallpaper-image')).toHaveAttribute(
      'src',
      '/wallpaper-sunset.svg',
    );
    URL.createObjectURL = origCreateObjectUrl;
    URL.revokeObjectURL = origRevokeObjectUrl;
    vi.stubGlobal('Image', origImage);
    HTMLCanvasElement.prototype.getContext = origGetContext;
    HTMLCanvasElement.prototype.toDataURL = origToDataUrl;

    // Chỉnh slider Đặc kính & Độ mờ Blur + chọn màu nhấn Xanh ngọc + mật độ Cân bằng
    fireEvent.change(screen.getByLabelText('Đặc kính'), {
      target: { value: '84' },
    });
    fireEvent.change(screen.getByLabelText('Độ mờ Blur'), {
      target: { value: '14' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Màu nhấn Xanh ngọc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cân bằng' }));

    const rootMain = screen.getByRole('main', { name: 'VN Corner HUD' });
    expect(rootMain.style.getPropertyValue('--glass-alpha')).toBe('0.84');
    expect(rootMain.style.getPropertyValue('--glass-blur')).toBe('14px');
    expect(rootMain.style.getPropertyValue('--accent')).toBe('#34d399');
    expect(screen.getByTestId('corner-hud-panel')).toHaveAttribute('data-density', 'balanced');

    // Tab 2 (Khung & FX): không có emoji, đổi Focus Mode mặc định & hiệu ứng Đom đóm
    fireEvent.click(frameFxTab);
    expect(settingsView.textContent ?? '').not.toMatch(emojiRegex);
    expect(within(settingsView).getByText('Tắt để tiết kiệm pin/GPU')).toBeInTheDocument();
    fireEvent.click(within(settingsView).getByRole('button', { name: 'Dark' }));
    fireEvent.click(within(settingsView).getByRole('button', { name: 'Đom đóm' }));
    expect(screen.getByTestId('ambient-effect-layer')).toHaveAttribute('data-effect', 'fireflies');

    // Chuyển sang tab Widget -> hiển thị đầy đủ 9 widget trên 1 danh sách duy nhất (không còn nút Thêm widget mở modal phụ)
    fireEvent.click(widgetTab);
    expect(widgetTab).toHaveAttribute('aria-selected', 'true');
    expect(settingsView.textContent ?? '').not.toMatch(emojiRegex);
    expect(screen.queryByLabelText('Đặc kính')).not.toBeInTheDocument();
    expect(within(settingsView).queryByRole('button', { name: 'Thêm widget' })).not.toBeInTheDocument();

    const catalogList = screen.getByTestId('settings-widget-catalog');
    expect(catalogList.children).toHaveLength(9);

    // Kiểm tra SettingsView chỉ sử dụng tối đa 3 loại icon Lucide thuần chức năng (ArrowLeft, ChevronUp, ChevronDown)
    const renderedSvgClasses = Array.from(settingsView.querySelectorAll('svg')).map((el) =>
      el.getAttribute('class') ?? '',
    );
    expect(renderedSvgClasses.length).toBeGreaterThan(0);
    for (const cls of renderedSvgClasses) {
      expect(cls).toMatch(/lucide-arrow-left|lucide-chevron-up|lucide-chevron-down/);
    }

    // Bật 1 widget chưa kích hoạt (Đếm ngược lịch thi) và tắt/bật lại Thời tiết trực tiếp
    const examSwitch = within(settingsView).getByRole('switch', {
      name: 'Đếm ngược lịch thi',
    });
    expect(examSwitch).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(examSwitch);
    expect(examSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('7 bật');

    const weatherSwitch = within(settingsView).getByRole('switch', { name: 'Thời tiết' });
    expect(weatherSwitch).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(weatherSwitch);
    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    expect(
      screen.queryByTestId('accordion-widget-w-weather-1'),
    ).not.toBeInTheDocument();

    fireEvent.click(weatherSwitch);
    expect(weatherSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('7 bật');
    expect(screen.getByTestId('accordion-widget-w-weather-1')).toBeInTheDocument();

    // Đổi thứ tự dọc widget Thời tiết xuống vị trí thứ 2
    fireEvent.click(
      within(settingsView).getByRole('button', { name: 'Đưa Thời tiết xuống' }),
    );
    const savedRaw = window.localStorage.getItem(DASHBOARD_STORAGE_KEY);
    expect(savedRaw).not.toBeNull();
    const savedDoc = JSON.parse(savedRaw!);
    expect(savedDoc.appearance.widgetOrder[1]).toBe('w-weather-1');
    expect(savedDoc.appearance.focusClockStyle).toBe('dark');

    // Tab 4 (Dữ liệu): kiểm tra Xuất/Nhập, Đặt lại 2 bước, và Mở lại Onboarding + Esc đóng Cài đặt
    fireEvent.click(dataTab);
    expect(settingsView.textContent ?? '').not.toMatch(emojiRegex);
    expect(within(settingsView).getByRole('button', { name: 'Tải JSON' })).toBeInTheDocument();
    expect(within(settingsView).getByRole('button', { name: 'Chọn file' })).toBeInTheDocument();
    expect(within(settingsView).getByRole('button', { name: 'Mở lại Onboarding' })).toBeInTheDocument();

    // Bấm Đặt lại lần 1 -> hiện nút xác nhận lần 2 -> bấm lần 2 khôi phục mặc định
    const resetBtn = within(settingsView).getByRole('button', { name: 'Đặt lại' });
    fireEvent.click(resetBtn);
    const confirmResetBtn = within(settingsView).getByRole('button', {
      name: 'Bấm lại để xác nhận',
    });
    await act(async () => {
      fireEvent.click(confirmResetBtn);
    });
    expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');

    // Nhấn phím Esc để đóng Cài đặt quay về HUD
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('settings-view')).not.toBeInTheDocument();
    expect(screen.getByTestId('hud-panel-header')).not.toHaveClass('opacity-0');
  });

  it('hoạt động Accordion 1 dòng tóm tắt, mở/thu gọn tất cả và giữ Pomodoro Focus trên Mini Pill', async () => {
    seedOnboardedItLife();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(
        screen.getByTestId('accordion-widget-w-evn-1'),
      ).toBeInTheDocument();
    });

    // Bấm thẻ EVN để bung nội dung đầy đủ (CSS Grid 0fr -> 1fr + highlight thẻ đang mở)
    const evnCard = screen.getByTestId('accordion-widget-w-evn-1');
    const evnBody = screen.getByTestId('accordion-body-w-evn-1');
    const evnToggle = screen.getByRole('button', { name: /Tiền điện EVN/i });
    expect(evnToggle).toHaveAttribute('aria-expanded', 'false');
    expect(evnBody).toHaveClass('grid-rows-[0fr]');
    expect(evnBody).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(evnToggle);
    expect(evnToggle).toHaveAttribute('aria-expanded', 'true');
    expect(evnBody).toHaveClass('grid-rows-[1fr]');
    expect(evnBody).toHaveAttribute('aria-hidden', 'false');
    expect(evnCard).toHaveClass('border-white/15');
    expect(screen.getByTestId('evn-total-amount')).toBeInTheDocument();

    // Nhập số điện mới và bấm "Tính tiền điện" -> cập nhật cả tổng tiền lẫn dòng tóm tắt bên ngoài
    fireEvent.change(screen.getByLabelText(/Tổng số điện \(số\)/i), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tính tiền điện' }));
    expect(screen.getByRole('button', { name: /Đã tính/i })).toBeInTheDocument();
    expect(screen.getByTestId('evn-total-amount')).toHaveTextContent('205.308 đ');
    expect(evnCard).toHaveTextContent('205.308 đ · 100 số');

    // Mở tất cả / Thu gọn tất cả
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả thẻ' }));
    expect(
      screen.getByRole('button', { name: 'Thu gọn tất cả thẻ' }),
    ).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(
      screen.getByRole('button', { name: 'Thu gọn tất cả thẻ' }),
    );
    expect(evnToggle).toHaveAttribute('aria-expanded', 'false');
    expect(evnBody).toHaveClass('grid-rows-[0fr]');

    // Chuyển sang fake timers sau khi load async xong để test Pomodoro Focus #466 chính xác
    vi.useFakeTimers();

    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('25:00');
    expect(screen.getByTestId('pomodoro-progress-ring')).toBeInTheDocument();
    expect(screen.getByTestId('pomodoro-moon-icon')).toHaveAttribute(
      'data-active',
      'false',
    );
    expect(screen.getByTestId('pomodoro-clock')).toHaveAttribute(
      'data-active',
      'false',
    );
    expect(screen.queryByTestId('mini-pill-focus')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pomodoro-progress-track')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tăng 5 phút Focus' }));
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('30:00');
    fireEvent.click(screen.getByRole('button', { name: 'Giảm 5 phút Focus' }));
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('25:00');

    // Bật công tắc Focus Mode -> biến hình Moon -> Timer, hiện Mini Pill, thanh tiến độ và làm dịu widget xao nhãng
    const focusSwitch = screen.getByRole('switch', { name: 'Focus Mode' });
    expect(focusSwitch).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(focusSwitch);

    expect(focusSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('pomodoro-moon-icon')).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(screen.getByTestId('pomodoro-clock')).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(
      screen.getByText('Đang tập trung · Tạm ẩn xao nhãng'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Đã bật Focus Mode 25 phút.',
    );
    expect(screen.getByTestId('mini-pill-focus')).toHaveTextContent('25:00');
    expect(screen.getByTestId('mini-pill-focus-dot')).toHaveClass('hud-focus-dot');
    expect(screen.getByTestId('pomodoro-progress-track')).toBeInTheDocument();

    const widgetList = screen.getByLabelText('Danh sách widget');
    expect(
      widgetList.querySelector('[data-widget-type="gold-price"]'),
    ).toHaveAttribute('data-focus-dimmed', 'true');
    expect(
      widgetList.querySelector('[data-widget-type="petrolimex"]'),
    ).toHaveAttribute('data-focus-dimmed', 'true');
    expect(
      widgetList.querySelector('[data-widget-type="stock-watchlist"]'),
    ).toHaveAttribute('data-focus-dimmed', 'true');
    expect(
      widgetList.querySelector('[data-widget-type="weather"]'),
    ).not.toHaveAttribute('data-focus-dimmed');

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('24:57');
    expect(screen.getByTestId('mini-pill-focus')).toHaveTextContent('24:57');
    expect(screen.getByTestId('pomodoro-progress-fill')).toHaveStyle({
      width: '0.2%',
    });

    // Tạm dừng -> tắt làm dịu xao nhãng, ẩn khỏi Mini Pill nhưng giữ tiến độ; Đặt lại -> ẩn tiến độ
    fireEvent.click(focusSwitch);
    expect(focusSwitch).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByTestId('mini-pill-focus')).not.toBeInTheDocument();
    expect(screen.getByTestId('pomodoro-progress-track')).toBeInTheDocument();
    expect(
      widgetList.querySelector('[data-widget-type="gold-price"]'),
    ).not.toHaveAttribute('data-focus-dimmed');

    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại đồng hồ Focus' }));
    expect(screen.getByTestId('pomodoro-clock')).toHaveTextContent('25:00');
    expect(screen.queryByTestId('pomodoro-progress-track')).not.toBeInTheDocument();
  });

  it('tương thích ngược localStorage cũ (không có appearance) và nén ảnh nền qua trình cắt về dưới 150 KB', async () => {
    const legacyDoc = createDashboardFromTemplate('student-study');
    expect(legacyDoc.appearance).toBeUndefined();
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(legacyDoc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('4 bật');
    });

    const rootMain = screen.getByRole('main', { name: 'VN Corner HUD' });
    expect(rootMain.style.getPropertyValue('--glass-alpha')).toBe('0.45');
    expect(rootMain.style.getPropertyValue('--glass-blur')).toBe('8px');
    expect(rootMain.style.getPropertyValue('--wallpaper-scrim')).toBe('0.2');
    expect(rootMain.style.getPropertyValue('--accent')).toBe('#38bdf8');

    // glassAlpha mặc định 0.45 (< 0.55) -> bật text-shadow sắc nét
    const surface = screen.getByTestId('corner-hud-surface');
    expect(surface).toHaveAttribute('data-text-shadow', 'true');
    expect(surface.style.textShadow).toContain('0px 1px 3px');
    expect(surface.style.textShadow).toContain('rgba(0, 0, 0, 0.78)');

    // Mở Tùy biến kiểm tra 3 thanh trượt kéo về tối thiểu 0% / 0px
    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));
    const alphaSlider = await screen.findByLabelText('Đặc kính');
    const blurSlider = screen.getByLabelText('Độ mờ Blur');
    const scrimSlider = screen.getByLabelText('Phủ tối nền');
    expect(alphaSlider).toHaveAttribute('min', '0');
    expect(blurSlider).toHaveAttribute('min', '0');
    expect(scrimSlider).toHaveAttribute('min', '0');

    // Khi tăng Đặc kính lên 80% và chưa dùng ảnh nền riêng -> tắt text-shadow
    fireEvent.change(alphaSlider, { target: { value: '80' } });
    expect(surface).toHaveAttribute('data-text-shadow', 'false');

    fireEvent.change(alphaSlider, { target: { value: '0' } });
    fireEvent.change(blurSlider, { target: { value: '0' } });
    fireEvent.change(scrimSlider, { target: { value: '0' } });
    expect(surface).toHaveAttribute('data-text-shadow', 'true');
    expect(rootMain.style.getPropertyValue('--glass-alpha')).toBe('0');
    expect(rootMain.style.getPropertyValue('--glass-blur')).toBe('0px');
    expect(rootMain.style.getPropertyValue('--wallpaper-scrim')).toBe('0');

    // Chọn ảnh nền -> mở hộp Cắt & Căn nền mini -> nén thành WebP < 150 KB để lưu bền vững
    const compressedWebp = `data:image/webp;base64,${'A'.repeat(2400)}`;
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    const origImage = globalThis.Image;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origToDataUrl = HTMLCanvasElement.prototype.toDataURL;

    URL.createObjectURL = vi.fn(() => 'blob:mock-large-wallpaper');
    URL.revokeObjectURL = vi.fn();
    class MockLargeImage {
      naturalWidth = 2400;
      naturalHeight = 3200;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', MockLargeImage as unknown as typeof Image);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '#09090b',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      compressedWebp,
    );

    const fileInput = screen.getByLabelText('Tải ảnh nền riêng');
    const pngHeaderBytes = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const bigFile = new File([pngHeaderBytes], 'wallpaper.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('wallpaper-cropper-dialog')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Độ tối Scrim'), {
      target: { value: '60' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));

    await waitFor(() => {
      expect(screen.getByTestId('backdrop-wallpaper-image')).toHaveAttribute(
        'src',
        compressedWebp,
      );
    });

    const storedAfter = JSON.parse(
      window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!,
    );
    expect(storedAfter.appearance.customWallpaperDataUrl).toBe(compressedWebp);
    expect(storedAfter.appearance.wallpaperScrim).toBe(0.6);

    URL.createObjectURL = origCreateObjectUrl;
    URL.revokeObjectURL = origRevokeObjectUrl;
    vi.stubGlobal('Image', origImage);
    HTMLCanvasElement.prototype.getContext = origGetContext;
    HTMLCanvasElement.prototype.toDataURL = origToDataUrl;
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

  it('hiển thị trạng thái xác nhận "Đã lưu" trong 1,2s khi tải xuống JSON cấu hình', () => {
    vi.useFakeTimers();
    const doc = createDashboardFromTemplate('it-life');
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-export');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(
      <ExportImportModal
        open={true}
        document={doc}
        onClose={() => {}}
        onImportDocument={async () => ({ ok: true, pending: false })}
      />,
    );

    const downloadBtn = screen.getByRole('button', { name: 'Tải xuống .json' });
    fireEvent.click(downloadBtn);

    expect(screen.getByRole('button', { name: /Đã lưu/i })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(
      screen.getByRole('button', { name: 'Tải xuống .json' }),
    ).toBeInTheDocument();

    URL.createObjectURL = origCreateObjectUrl;
    URL.revokeObjectURL = origRevokeObjectUrl;
  });

  it('hỗ trợ Quick Presets model trong PcPriceTrackerWidget để bấm là theo dõi ngay', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          model: 'Kingston Fury Beast 16GB DDR5',
          quotes: [
            {
              sourceId: 'hoanghapc',
              sourceName: 'Hoàng Hà PC',
              matchedTitle: 'RAM Kingston Fury Beast 16GB DDR5 5600MHz',
              priceVnd: 1_290_000,
              url: 'https://hoanghapc.vn/ram-kingston-fury-beast-16gb-ddr5',
              status: 'ok',
            },
            {
              sourceId: 'anphatpc',
              sourceName: 'An Phát PC',
              matchedTitle: 'RAM Kingston Fury Beast 16GB DDR5',
              priceVnd: 1_350_000,
              url: 'https://www.anphatpc.com.vn/ram-kingston-fury-beast-16gb-ddr5.html',
              status: 'ok',
            },
            {
              sourceId: 'memoryzone',
              sourceName: 'MemoryZone',
              matchedTitle: 'RAM Desktop Kingston Fury Beast 16GB DDR5',
              priceVnd: 1_320_000,
              url: 'https://memoryzone.com.vn/ram-kingston-fury-beast-16gb-ddr5',
              status: 'ok',
            },
          ],
          summary: {
            minPriceVnd: 1_290_000,
            maxPriceVnd: 1_350_000,
            spreadVnd: 60_000,
            bestSourceName: 'Hoàng Hà PC',
            matchedCount: 3,
          },
          updatedAt: '2026-11-30T10:00:00+07:00',
          cached: false,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const onConfigChange = vi.fn();
    render(
      <PcPriceTrackerWidget
        instanceId="pc-presets-1"
        config={{ items: [] }}
        onConfigChange={onConfigChange}
      />,
    );

    expect(screen.getByTestId('pc-price-empty-state')).toBeInTheDocument();
    const ramPresetBtn = screen.getByRole('button', {
      name: /Kingston Fury Beast 16GB DDR5/i,
    });
    expect(
      screen.getByRole('button', { name: /Samsung 990 EVO 1TB/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /RTX 4060 8GB/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ryzen 5 7500F/i }),
    ).toBeInTheDocument();

    fireEvent.click(ramPresetBtn);
    expect(onConfigChange).toHaveBeenCalled();
    const saved = onConfigChange.mock.calls[0]?.[0];
    expect(saved.items).toHaveLength(1);
    expect(saved.items[0]?.name).toBe('Kingston Fury Beast 16GB DDR5');
    expect(saved.items[0]?.mode).toBe('model');
    expect(saved.items[0]?.modelQuery).toBe('Kingston Fury Beast 16GB DDR5');
    expect(saved.items[0]?.targetPrice).toBe(1_450_000);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/pc-price/search?model=Kingston+Fury+Beast+16GB+DDR5',
        expect.objectContaining({ method: 'GET', cache: 'no-store' }),
      );
    });
  });

  it('hiển thị bảng đối chiếu 3 nguồn giá tốt nhất, chênh lệch, badge đạt mục tiêu và summary khi tìm model', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          model: 'Samsung 990 EVO 1TB',
          quotes: [
            {
              sourceId: 'memoryzone',
              sourceName: 'MemoryZone',
              matchedTitle: 'SSD Samsung 990 EVO 1TB PCIe Gen 4.0 x4',
              priceVnd: 1_890_000,
              url: 'https://memoryzone.com.vn/ssd-samsung-990-evo-1tb',
              status: 'ok',
            },
            {
              sourceId: 'hoanghapc',
              sourceName: 'Hoàng Hà PC',
              matchedTitle: 'Ổ cứng SSD Samsung 990 EVO 1TB NVMe M.2',
              priceVnd: 1_990_000,
              url: 'https://hoanghapc.vn/ssd-samsung-990-evo-1tb',
              status: 'ok',
            },
            {
              sourceId: 'anphatpc',
              sourceName: 'An Phát PC',
              matchedTitle: 'Ổ cứng SSD Samsung 990 EVO 1TB M.2 NVMe',
              priceVnd: 2_050_000,
              url: 'https://www.anphatpc.com.vn/ssd-samsung-990-evo-1tb.html',
              status: 'ok',
            },
          ],
          summary: {
            minPriceVnd: 1_890_000,
            maxPriceVnd: 2_050_000,
            spreadVnd: 160_000,
            bestSourceName: 'MemoryZone',
            matchedCount: 3,
          },
          updatedAt: '2026-11-30T10:30:00+07:00',
          cached: false,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    let latestConfig: PcPriceTrackerConfig = { items: [] };
    function ControlledPcTracker() {
      const [cfg, setCfg] = useState<PcPriceTrackerConfig>({ items: [] });
      return (
        <PcPriceTrackerWidget
          instanceId="pc-model-search"
          config={cfg}
          onConfigChange={(next) => {
            latestConfig = next;
            setCfg(next);
          }}
        />
      );
    }

    render(<ControlledPcTracker />);

    fireEvent.click(screen.getByRole('button', { name: /Tìm model linh kiện/i }));
    fireEvent.change(screen.getByLabelText('Tên model linh kiện'), {
      target: { value: 'Samsung 990 EVO 1TB' },
    });
    fireEvent.change(screen.getByLabelText(/Giá mục tiêu/i), {
      target: { value: '1950000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm giá' }));

    await waitFor(() => {
      expect(screen.getByText('MemoryZone')).toBeInTheDocument();
      expect(screen.getByText('Hoàng Hà PC')).toBeInTheDocument();
      expect(screen.getByText('An Phát PC')).toBeInTheDocument();
    });

    expect(screen.getByText('Giá tốt nhất')).toBeInTheDocument();
    expect(screen.getByText('Đạt mục tiêu')).toBeInTheDocument();
    expect(screen.getByText('3 nguồn')).toBeInTheDocument();
    expect(screen.getByText(/Chênh lệch: 160\.000 đ/i)).toBeInTheDocument();

    const summary = getWidgetSummaryText(
      {
        instanceId: 'pc-1',
        type: 'pc-price-tracker',
        config: latestConfig,
      },
      { weather: null, petrolimex: null, nowMs: null },
    );
    expect(summary).toMatch(/^Từ .*3 nguồn$/);
  });

  it('cho phép bấm Test nguồn trong PcPriceTrackerWidget để kiểm tra trạng thái 9 shop qua /api/pc-price/health', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          sources: [
            {
              sourceId: 'anphatpc',
              sourceName: 'An Phát PC',
              tier: 'primary',
              searchUrl: 'https://www.anphatpc.com.vn/tim?scat_id=&q=RTX%204060%208GB',
              status: 'ok',
              errorCode: null,
              httpStatus: 200,
              latencyMs: 145,
              candidatesFound: 4,
              matchedTitle: 'VGA ASUS Dual RTX 4060 8GB',
              priceVnd: 7_890_000,
              productUrl: 'https://www.anphatpc.com.vn/rtx-4060.html',
              errorDetail: null,
            },
            {
              sourceId: 'phucanh',
              sourceName: 'Phúc Anh',
              tier: 'primary',
              searchUrl: 'https://www.phucanh.vn/tim?q=RTX%204060%208GB',
              status: 'blocked',
              errorCode: 'cloudflare',
              httpStatus: 403,
              latencyMs: 88,
              candidatesFound: 0,
              matchedTitle: null,
              priceVnd: null,
              productUrl: null,
              errorDetail: 'Bị Cloudflare/WAF chặn (403)',
            },
            {
              sourceId: 'nguyencongpc',
              sourceName: 'Nguyễn Công PC',
              tier: 'primary',
              searchUrl: 'https://nguyencongpc.vn/tim?q=RTX%204060%208GB',
              status: 'timeout',
              errorCode: 'timeout',
              httpStatus: null,
              latencyMs: 5500,
              candidatesFound: 0,
              matchedTitle: null,
              priceVnd: null,
              productUrl: null,
              errorDetail: 'Hết thời gian chờ (5.5s)',
            },
          ],
          summary: {
            totalSources: 9,
            okCount: 5,
            failedCount: 4,
            testedModel: 'RTX 4060 8GB',
            testedAt: '2026-11-30T14:40:00.000Z',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <PcPriceTrackerWidget
        instanceId="pc-probe-ui"
        config={{ items: [] }}
        onConfigChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Test nguồn/i }));
    const probePanel = screen.getByTestId('pc-source-probe-panel');
    expect(probePanel).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Tên model kiểm tra nguồn'), {
      target: { value: 'RTX 4060 8GB' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Chạy kiểm tra/i }));

    await waitFor(() => {
      expect(screen.getByText('5/9 nguồn hoạt động')).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/pc-price/health?model=RTX+4060+8GB',
      expect.objectContaining({ method: 'GET', cache: 'no-store' }),
    );
    expect(screen.getByText('An Phát PC')).toBeInTheDocument();
    expect(screen.getByText(/Bị Cloudflare\/WAF chặn \(403\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Hết thời gian chờ \(5\.5s\)/i)).toBeInTheDocument();
  });

  it('bật Focus Mode chuyển đổi đủ 3 hệ (water, dark, fire), test đèn #465, đùi thịt nướng và lưu lựa chọn', async () => {
    seedOnboardedItLife();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    });

    vi.useFakeTimers();

    expect(screen.queryByTestId('focus-overlay')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));

    const overlay = screen.getByTestId('focus-overlay');
    expect(overlay).toHaveAttribute('data-state', 'open');
    expect(overlay).toHaveAttribute('data-element', 'water');
    const fixedHeader = screen.getByTestId('focus-fixed-header');
    const middleStage = screen.getByTestId('focus-middle-stage');
    expect(fixedHeader).toHaveClass('shrink-0');
    expect(middleStage).toHaveClass('flex-1', 'overflow-hidden');
    expect(within(fixedHeader).getByTestId('focus-cycle-dots')).toHaveTextContent('0/4');

    expect(screen.getByTestId('focus-overlay-scrim')).toHaveClass(
      'bg-[#060a12]/25',
      'opacity-100',
    );
    expect(screen.getByTestId('focus-ocean-waves')).toBeInTheDocument();
    expect(screen.getByTestId('focus-ocean-ambient')).toBeInTheDocument();
    expect(screen.getByTestId('focus-ocean-sunbeams').children).toHaveLength(2);
    expect(screen.getByTestId('focus-ocean-bubbles').children.length).toBe(6);
    const merry = within(middleStage).getByTestId('focus-going-merry');
    expect(merry).toHaveAttribute('src', '/focus/going-merry.png');
    expect(merry.parentElement).toHaveClass('right-5', 'top-3', 'max-w-[56px]');

    // Ẩn header, danh sách widget & thanh Pomodoro phía sau để tránh xuyên chữ khi Focus Mode mở
    expect(screen.getByTestId('hud-panel-header')).toHaveClass('opacity-0');
    expect(screen.getByTestId('hud-panel-body')).toHaveClass('opacity-0');
    expect(screen.getByTestId('hud-pomodoro-wrapper')).toHaveClass('opacity-0');

    // Chỉ có đúng 3 nút hệ nguyên tố, không còn Hiện đại / Clean / Cổ điển / Chill
    expect(within(fixedHeader).getByRole('button', { name: '💧 Water' })).toBeInTheDocument();
    expect(within(fixedHeader).getByRole('button', { name: '🌙 Dark' })).toBeInTheDocument();
    expect(within(fixedHeader).getByRole('button', { name: '🔥 Fire' })).toBeInTheDocument();
    expect(within(overlay).queryByRole('button', { name: 'Hiện đại' })).not.toBeInTheDocument();
    expect(within(overlay).queryByRole('button', { name: 'Clean' })).not.toBeInTheDocument();

    // Mặc định Water: cốc thủy tinh 130% (248x274px)
    const waterClock = screen.getByTestId('focus-clock-water');
    expect(waterClock).toBeInTheDocument();
    expect(waterClock).toHaveClass('h-[274px]', 'w-[248px]');
    expect(waterClock).toHaveTextContent(/100%/);

    // Chuyển sang Dark -> unmount sóng biển, giữ nguyên header cố định, hiện đèn #465 + Flip Clock
    fireEvent.click(screen.getByTestId('focus-clock-style-dark'));
    expect(screen.getByTestId('focus-fixed-header')).toBe(fixedHeader);
    expect(screen.queryByTestId('focus-ocean-waves')).not.toBeInTheDocument();
    expect(screen.queryByTestId('focus-ocean-ambient')).not.toBeInTheDocument();
    expect(screen.getByTestId('focus-clock-stage')).toHaveAttribute(
      'data-clock-style',
      'dark',
    );

    const darkClock = screen.getByTestId('focus-clock-dark');
    const lampSwitch = screen.getByTestId('focus-lamp-switch');
    expect(darkClock).toHaveAttribute('data-lamp-on', 'false');
    expect(lampSwitch).toHaveAttribute('role', 'switch');
    expect(lampSwitch).toHaveAttribute('aria-checked', 'false');

    // Bấm công tắc dây kéo -> bật đèn & chuyển Flip Clock sang tông tương phản sáng
    fireEvent.click(lampSwitch);
    expect(lampSwitch).toHaveAttribute('aria-checked', 'true');
    expect(darkClock).toHaveAttribute('data-lamp-on', 'true');
    expect(screen.getByTestId('focus-flip-card-mm').style.background).toContain(
      'rgb(255, 247, 228)',
    );

    // Chuyển sang Fire -> giữ nguyên header cố định, render Đùi thịt nướng + ngọn lửa + thanh lửa
    fireEvent.click(screen.getByTestId('focus-clock-style-fire'));
    expect(screen.getByTestId('focus-fixed-header')).toBe(fixedHeader);
    expect(screen.queryByTestId('focus-clock-dark')).not.toBeInTheDocument();
    expect(screen.queryByTestId('focus-ocean-waves')).not.toBeInTheDocument();
    expect(screen.getByTestId('focus-clock-stage')).toHaveAttribute(
      'data-clock-style',
      'fire',
    );
    expect(screen.getByTestId('focus-fire-flames')).toHaveClass('h-36');
    expect(screen.getByTestId('focus-fire-embers').children).toHaveLength(6);
    const fireClock = screen.getByTestId('focus-clock-fire');
    expect(fireClock).toBeInTheDocument();
    expect(fireClock).toHaveTextContent(/CHÁY DEADLINE · 100%/i);
    expect(screen.getByTestId('focus-fire-progress')).toHaveClass('w-[240px]', 'h-2');
    expect(screen.getByTestId('focus-fire-progress-fill').style.transform).toBe('scaleX(1)');

    // Tạm dừng bên trong FocusOverlay không đóng mất overlay
    fireEvent.click(within(overlay).getByRole('button', { name: 'Tạm dừng' }));
    expect(screen.getByTestId('focus-overlay')).toHaveAttribute('data-state', 'open');
    expect(within(overlay).getByRole('button', { name: 'Tiếp tục' })).toBeInTheDocument();

    // Kiểm tra focusClockStyle đã được lưu vào localStorage
    const saved = JSON.parse(window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!);
    expect(saved.appearance?.focusClockStyle).toBe('fire');

    // Thoát Focus Mode -> kích hoạt hiệu ứng rút 450ms rồi ẩn overlay
    fireEvent.click(within(overlay).getByRole('button', { name: 'Thoát Focus Mode' }));
    expect(screen.getByTestId('focus-overlay')).toHaveAttribute('data-state', 'closing');

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByTestId('focus-overlay')).not.toBeInTheDocument();
  });

  it('migrate giá trị focusClockStyle cũ trong localStorage (chill -> water, classic -> dark)', async () => {
    const base = createDashboardFromTemplate('it-life');
    const legacyDoc = {
      ...base,
      hasCompletedOnboarding: true,
      appearance: {
        ...base.appearance,
        focusClockStyle: 'classic',
      },
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(legacyDoc));

    render(<CornerHudRoot />);
    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    });

    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    expect(screen.getByTestId('focus-clock-stage')).toHaveAttribute(
      'data-clock-style',
      'dark',
    );
    expect(screen.getByTestId('focus-clock-dark')).toBeInTheDocument();
  });

  it('đồng bộ bài hát YouTube giữa widget Nhạc YouTube và Mini Player trong Focus Mode với 1 YouTubePlayerHost duy nhất', async () => {
    const doc = createDashboardFromTemplate('it-life');
    const musicDoc = {
      ...doc,
      hasCompletedOnboarding: true,
      widgets: {
        ...doc.widgets,
        'w-music-1': {
          instanceId: 'w-music-1',
          type: 'yt-music-queue' as const,
          title: 'Nhạc YouTube',
          config: {
            queue: [],
            currentIndex: 0,
            volume: 70,
            loopMode: 'off',
            shuffle: false,
          },
        },
      },
      appearance: {
        ...doc.appearance,
        widgetOrder: [...Object.keys(doc.widgets), 'w-music-1'],
        hiddenWidgetIds: [],
      },
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(musicDoc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-music-1')).toBeInTheDocument();
    });

    // Mở widget Nhạc YouTube bên ngoài và dán link bài hát
    const musicAccordion = screen.getByTestId('accordion-widget-w-music-1');
    fireEvent.click(within(musicAccordion).getByRole('button', { name: /Nhạc YouTube/i }));

    const urlInput = within(musicAccordion).getByLabelText(
      /Dán link YouTube/i,
    );
    fireEvent.change(urlInput, {
      target: { value: 'https://www.youtube.com/watch?v=jfKfPfyJRdk' },
    });
    fireEvent.click(within(musicAccordion).getByRole('button', { name: 'Thêm' }));

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/music/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DjfKfPfyJRdk',
        expect.objectContaining({ method: 'GET', cache: 'no-store' }),
      );
      expect(
        within(musicAccordion).getByTestId('yt-now-playing'),
      ).toHaveTextContent('lofi hip hop radio - beats to relax/study to');
    });

    const hostBeforeFocus = screen.getByTestId('youtube-player-host');

    // Bật Focus Mode -> Mini Player đồng bộ tên bài & nút Prev / Play-Pause / Skip
    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    const miniPlayer = screen.getByTestId('focus-mini-player');
    expect(miniPlayer).toHaveTextContent(
      'lofi hip hop radio - beats to relax/study to',
    );
    expect(
      within(miniPlayer).getByRole('button', { name: /Bài trước/i }),
    ).toBeInTheDocument();
    expect(
      within(miniPlayer).getByRole('button', { name: /Tạm dừng nhạc/i }),
    ).toBeInTheDocument();
    expect(
      within(miniPlayer).getByRole('button', { name: /Bài tiếp theo/i }),
    ).toBeInTheDocument();

    // Tắt Focus Mode -> Single YouTubePlayerHost DOM node giữ nguyên hoàn toàn
    expect(screen.getByTestId('youtube-player-host')).toBe(hostBeforeFocus);
    fireEvent.click(
      within(screen.getByTestId('focus-overlay')).getByRole('button', {
        name: 'Thoát Focus Mode',
      }),
    );
    expect(screen.getByTestId('youtube-player-host')).toBe(hostBeforeFocus);
  });

  it('hỗ trợ dán nhiều link YouTube cùng lúc, hiển thị Bài X/Y và chuyển Next/Prev mượt cả ở ngoài widget lẫn Focus Mini Player', async () => {
    const doc = createDashboardFromTemplate('it-life');
    const musicDoc = {
      ...doc,
      hasCompletedOnboarding: true,
      widgets: {
        ...doc.widgets,
        'w-music-1': {
          instanceId: 'w-music-1',
          type: 'yt-music-queue' as const,
          title: 'Nhạc YouTube',
          config: {
            queue: [],
            currentIndex: 0,
            volume: 70,
            loopMode: 'all',
            shuffle: false,
          },
        },
      },
      appearance: {
        ...doc.appearance,
        widgetOrder: [...Object.keys(doc.widgets), 'w-music-1'],
        hiddenWidgetIds: [],
      },
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(musicDoc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-music-1')).toBeInTheDocument();
    });

    const musicAccordion = screen.getByTestId('accordion-widget-w-music-1');
    fireEvent.click(within(musicAccordion).getByRole('button', { name: /Nhạc YouTube/i }));

    // Dán 3 link cùng lúc (kèm 1 link trùng để kiểm tra khử trùng)
    const batchInput = within(musicAccordion).getByLabelText(/Dán link YouTube/i);
    fireEvent.change(batchInput, {
      target: {
        value: [
          'https://www.youtube.com/watch?v=jfKfPfyJRdk',
          'https://youtu.be/5qap5aO4i9A',
          'https://youtu.be/jfKfPfyJRdk',
          'https://music.youtube.com/watch?v=DWcJFNfaw9c',
        ].join('\n'),
      },
    });
    fireEvent.click(within(musicAccordion).getByRole('button', { name: 'Thêm' }));

    await waitFor(() => {
      expect(within(musicAccordion).getByTestId('yt-now-playing')).toHaveTextContent(
        'lofi hip hop radio - beats to relax/study to',
      );
      expect(within(musicAccordion).getByTestId('yt-track-counter')).toHaveTextContent(
        'Bài 1/3',
      );
    });

    // Bấm Bài tiếp theo ở widget bên ngoài -> chuyển mượt sang Bài 2/3
    fireEvent.click(
      within(musicAccordion).getByRole('button', { name: 'Bài tiếp theo' }),
    );
    expect(within(musicAccordion).getByTestId('yt-now-playing')).toHaveTextContent(
      'Synthwave Chill Radio',
    );
    expect(within(musicAccordion).getByTestId('yt-track-counter')).toHaveTextContent(
      'Bài 2/3',
    );

    // Mở Focus Mode -> Mini Player đồng bộ Bài 2/3 -> bấm Next lên 3/3 -> Next vòng về 1/3 -> Prev lùi về 3/3
    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    const miniPlayer = screen.getByTestId('focus-mini-player');
    expect(within(miniPlayer).getByTestId('focus-mini-track-counter')).toHaveTextContent(
      'Bài 2/3',
    );

    fireEvent.click(
      within(miniPlayer).getByRole('button', { name: 'Bài tiếp theo (Focus Mini Player)' }),
    );
    expect(miniPlayer).toHaveTextContent('Study Rain Ambience');
    expect(within(miniPlayer).getByTestId('focus-mini-track-counter')).toHaveTextContent(
      'Bài 3/3',
    );

    fireEvent.click(
      within(miniPlayer).getByRole('button', { name: 'Bài tiếp theo (Focus Mini Player)' }),
    );
    expect(miniPlayer).toHaveTextContent('lofi hip hop radio - beats to relax/study to');
    expect(within(miniPlayer).getByTestId('focus-mini-track-counter')).toHaveTextContent(
      'Bài 1/3',
    );

    fireEvent.click(
      within(miniPlayer).getByRole('button', { name: 'Bài trước (Focus Mini Player)' }),
    );
    expect(miniPlayer).toHaveTextContent('Study Rain Ambience');
    expect(within(miniPlayer).getByTestId('focus-mini-track-counter')).toHaveTextContent(
      'Bài 3/3',
    );
  });

  it('chỉnh âm lượng, tắt tiếng, bấm × dừng nhạc/ẩn Mini Player, mở lại ♪ Mở nhạc và ẩn hiệu ứng xung đột khi bật Focus Mode', async () => {
    const doc = createDashboardFromTemplate('it-life');
    const seededDoc = {
      ...doc,
      hasCompletedOnboarding: true,
      widgets: {
        ...doc.widgets,
        'w-music-1': {
          instanceId: 'w-music-1',
          type: 'yt-music-queue' as const,
          title: 'Nhạc YouTube',
          config: {
            queue: [
              {
                id: 't-1',
                videoId: 'jfKfPfyJRdk',
                title: 'lofi hip hop radio - beats to relax/study to',
                authorName: 'Lofi Girl',
                thumbnailUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
              },
              {
                id: 't-2',
                videoId: '5qap5aO4i9A',
                title: 'Synthwave Chill Radio',
                authorName: 'Synth Wave',
                thumbnailUrl: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg',
              },
            ],
            currentIndex: 0,
            volume: 70,
            loopMode: 'all',
            shuffle: false,
          },
        },
      },
      appearance: {
        ...doc.appearance,
        ambientEffect: 'petals' as const,
        widgetOrder: [...Object.keys(doc.widgets), 'w-music-1'],
        hiddenWidgetIds: [],
      },
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(seededDoc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('ambient-effect-layer')).toBeInTheDocument();
    });

    vi.useFakeTimers();

    // Trước khi bật Focus Mode: hiệu ứng cánh hoa đang chạy bình thường
    expect(screen.getByTestId('ambient-effect-layer')).toHaveAttribute(
      'data-paused',
      'false',
    );
    expect(screen.getByTestId('ambient-effect-layer')).toHaveAttribute(
      'data-hidden-focus',
      'false',
    );

    // Bật Focus Mode -> cánh hoa tự ẩn/pause, Ocean Ambient (sunbeams + bubbles) xuất hiện
    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    expect(screen.getByTestId('ambient-effect-layer')).toHaveAttribute(
      'data-paused',
      'true',
    );
    expect(screen.getByTestId('ambient-effect-layer')).toHaveAttribute(
      'data-hidden-focus',
      'true',
    );
    expect(screen.getByTestId('focus-ocean-sunbeams')).toBeInTheDocument();
    expect(screen.getByTestId('focus-ocean-bubbles')).toBeInTheDocument();

    const miniPlayer = screen.getByTestId('focus-mini-player');

    // Chỉnh âm lượng 70% -> 35% + tắt/bật tiếng
    const volumeSlider = within(miniPlayer).getByLabelText(
      'Âm lượng nhạc (Focus Mini Player)',
    );
    fireEvent.change(volumeSlider, { target: { value: '35' } });
    expect(miniPlayer).toHaveTextContent('35%');

    act(() => {
      vi.advanceTimersByTime(400);
    });
    const storedAfterVol = JSON.parse(
      window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!,
    );
    expect(storedAfterVol.widgets['w-music-1'].config.volume).toBe(35);

    fireEvent.click(
      within(miniPlayer).getByRole('button', { name: 'Tắt tiếng (Focus Mini Player)' }),
    );
    expect(miniPlayer).toHaveTextContent('0%');
    fireEvent.click(
      within(miniPlayer).getByRole('button', { name: 'Bật tiếng (Focus Mini Player)' }),
    );
    expect(miniPlayer).toHaveTextContent('35%');

    // Kéo âm lượng về 0 rồi bấm bật tiếng phải khôi phục về mức trước đó (> 0) thay vì kẹt ở 0
    fireEvent.change(volumeSlider, { target: { value: '0' } });
    expect(miniPlayer).toHaveTextContent('0%');
    fireEvent.click(
      within(miniPlayer).getByRole('button', { name: 'Bật tiếng (Focus Mini Player)' }),
    );
    expect(miniPlayer).toHaveTextContent('35%');

    // Bấm phát nhạc -> sau đó bấm nút × đóng Mini Player -> nhạc tạm dừng & chỉ còn nút "♪ Mở nhạc"
    fireEvent.click(
      within(miniPlayer).getByRole('button', { name: 'Phát nhạc (Focus Mini Player)' }),
    );
    expect(
      within(miniPlayer).getByRole('button', { name: 'Tạm dừng nhạc (Focus Mini Player)' }),
    ).toBeInTheDocument();

    fireEvent.click(within(miniPlayer).getByTestId('focus-mini-close-btn'));
    expect(screen.queryByTestId('focus-mini-player')).not.toBeInTheDocument();
    const reopenBtn = screen.getByTestId('focus-reopen-music-btn');
    expect(reopenBtn).toHaveTextContent('♪ Mở nhạc');

    // Kiểm tra trạng thái nhạc bên widget ngoài cũng đã tạm dừng
    const musicAccordion = screen.getByTestId('accordion-widget-w-music-1');
    fireEvent.click(within(musicAccordion).getByRole('button', { name: /Nhạc YouTube/i }));
    expect(
      within(musicAccordion).getByRole('button', { name: 'Phát nhạc' }),
    ).toBeInTheDocument();

    // Bấm "♪ Mở nhạc" -> khôi phục lại Mini Player trong cùng phiên Focus
    fireEvent.click(reopenBtn);
    expect(screen.getByTestId('focus-mini-player')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('focus-mini-player')).getByRole('button', {
        name: 'Phát nhạc (Focus Mini Player)',
      }),
    ).toBeInTheDocument();

    // Chủ động ẩn Mini Player -> thoát Focus Mode -> bật lại Focus Mode vẫn giữ trạng thái ẩn theo phiên + nút "♪ Mở nhạc"
    fireEvent.click(screen.getByTestId('focus-mini-close-btn'));
    expect(screen.queryByTestId('focus-mini-player')).not.toBeInTheDocument();

    fireEvent.click(
      within(screen.getByTestId('focus-overlay')).getByRole('button', {
        name: 'Thoát Focus Mode',
      }),
    );
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByTestId('focus-overlay')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    expect(screen.queryByTestId('focus-mini-player')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('focus-reopen-music-btn'));
    expect(screen.getByTestId('focus-mini-player')).toBeInTheDocument();
  });

  it('bấm + trên Mini Player Focus Mode khi đang phát nhạc để dán thêm bài vào queue mà không ngắt bài hiện tại', async () => {
    const doc = createDashboardFromTemplate('it-life');
    const seededDoc = {
      ...doc,
      hasCompletedOnboarding: true,
      widgets: {
        ...doc.widgets,
        'w-music-1': {
          instanceId: 'w-music-1',
          type: 'yt-music-queue' as const,
          title: 'Nhạc YouTube',
          config: {
            queue: [
              {
                id: 't-1',
                videoId: 'jfKfPfyJRdk',
                title: 'lofi hip hop radio - beats to relax/study to',
                authorName: 'Lofi Girl',
                thumbnailUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
              },
            ],
            currentIndex: 0,
            volume: 70,
            loopMode: 'all',
            shuffle: false,
          },
        },
      },
      appearance: {
        ...doc.appearance,
        widgetOrder: [...Object.keys(doc.widgets), 'w-music-1'],
        hiddenWidgetIds: [],
      },
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(seededDoc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-music-1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    const miniPlayer = screen.getByTestId('focus-mini-player');

    // Bắt đầu phát bài 1/1
    fireEvent.click(
      within(miniPlayer).getByRole('button', { name: 'Phát nhạc (Focus Mini Player)' }),
    );
    expect(
      within(miniPlayer).getByRole('button', { name: 'Tạm dừng nhạc (Focus Mini Player)' }),
    ).toBeInTheDocument();
    expect(within(miniPlayer).getByTestId('focus-mini-track-counter')).toHaveTextContent(
      'Bài 1/1',
    );

    // Bấm nút + mở ô dán link ngay trên Mini Player và dán thêm 2 bài
    fireEvent.click(within(miniPlayer).getByTestId('focus-mini-add-btn'));
    const addForm = within(miniPlayer).getByTestId('focus-mini-add-form');
    const addInput = within(addForm).getByLabelText(
      'Dán thêm link YouTube vào hàng đợi',
    );
    fireEvent.change(addInput, {
      target: {
        value: 'https://youtu.be/5qap5aO4i9A\nhttps://music.youtube.com/watch?v=DWcJFNfaw9c',
      },
    });
    fireEvent.click(within(addForm).getByRole('button', { name: 'Thêm' }));

    await waitFor(() => {
      expect(within(miniPlayer).getByTestId('focus-mini-track-counter')).toHaveTextContent(
        'Bài 1/3',
      );
    });

    expect(within(miniPlayer).queryByTestId('focus-mini-add-form')).not.toBeInTheDocument();
    expect(within(miniPlayer).getByTestId('focus-mini-add-feedback')).toHaveTextContent(
      '+2 bài vào hàng đợi',
    );
    expect(miniPlayer).toHaveTextContent('lofi hip hop radio - beats to relax/study to');
    expect(
      within(miniPlayer).getByRole('button', { name: 'Tạm dừng nhạc (Focus Mini Player)' }),
    ).toBeInTheDocument();
  });

  it('bấm thử phát lại bài đang bị Chặn nhúng (playable: false) sẽ reset playable: true và thử phát lại', async () => {
    const doc = createDashboardFromTemplate('it-life');
    const seededDoc = {
      ...doc,
      hasCompletedOnboarding: true,
      widgets: {
        ...doc.widgets,
        'w-music-1': {
          instanceId: 'w-music-1',
          type: 'yt-music-queue' as const,
          title: 'Nhạc YouTube',
          config: {
            queue: [
              {
                id: 't-1',
                videoId: 'jfKfPfyJRdk',
                title: 'lofi hip hop radio - beats to relax/study to',
                authorName: 'Lofi Girl',
                thumbnailUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
                playable: true,
              },
              {
                id: 't-2',
                videoId: '5qap5aO4i9A',
                title: 'Synthwave Chill Radio',
                authorName: 'Synth Wave',
                thumbnailUrl: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg',
                playable: false,
              },
            ],
            currentIndex: 0,
            volume: 70,
            loopMode: 'all',
            shuffle: false,
          },
        },
      },
      appearance: {
        ...doc.appearance,
        widgetOrder: [...Object.keys(doc.widgets), 'w-music-1'],
        hiddenWidgetIds: [],
      },
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(seededDoc));

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-music-1')).toBeInTheDocument();
    });

    const musicAccordion = screen.getByTestId('accordion-widget-w-music-1');
    fireEvent.click(within(musicAccordion).getByRole('button', { name: /Nhạc YouTube/i }));

    expect(within(musicAccordion).getByText('Chặn nhúng')).toBeInTheDocument();
    fireEvent.click(
      within(musicAccordion).getByRole('button', {
        name: 'Thử lại Synthwave Chill Radio',
      }),
    );

    expect(within(musicAccordion).getByTestId('yt-now-playing')).toHaveTextContent(
      'Synthwave Chill Radio',
    );
    expect(within(musicAccordion).getByTestId('yt-track-counter')).toHaveTextContent(
      'Bài 2/2',
    );
    expect(within(musicAccordion).queryByText('Chặn nhúng')).not.toBeInTheDocument();

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!);
      expect(saved.widgets['w-music-1'].config.currentIndex).toBe(1);
      expect(saved.widgets['w-music-1'].config.queue[1].playable).toBe(true);
    });
  });

  it('hiển thị 3 vòng SVG tiến độ + XX% · 🔥 N ngày khi thu gọn Chỉ số cá nhân, check thói quen & +250ml có Hoàn tác 3.5s, Heatmap 28 ngày & Freeze, và Last-Time Tracker', async () => {
    seedOnboardedItLife();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-metrics-1')).toBeInTheDocument();
    });

    vi.useFakeTimers();

    // Khi thu gọn: hiện đủ 3 vòng tròn tiến độ SVG (#F5C24E, #38BDF8, #4ADE80) + chuỗi XX% · 🔥 N ngày
    const metricsRow = screen.getByTestId('accordion-widget-w-metrics-1');
    expect(within(metricsRow).getByTestId('hud-metrics-rings')).toBeInTheDocument();
    expect(within(metricsRow).getByTestId('hud-ring-deep-work')).toBeInTheDocument();
    expect(within(metricsRow).getByTestId('hud-ring-water')).toBeInTheDocument();
    expect(within(metricsRow).getByTestId('hud-ring-habits')).toBeInTheDocument();
    expect(metricsRow).toHaveTextContent(/\d+%\s*·\s*🔥\s*\d+\s*ngày/);

    // Mở widget Chỉ số cá nhân -> hiện 3 thẻ gọn
    fireEvent.click(within(metricsRow).getByRole('button', { name: /Chỉ số cá nhân/i }));
    expect(screen.getByTestId('metrics-card-today')).toBeInTheDocument();
    expect(screen.getByTestId('metrics-card-heatmap')).toBeInTheDocument();
    expect(screen.getByTestId('metrics-card-last-time')).toBeInTheDocument();

    // 1. Check 1 thói quen -> hiện toast Hoàn tác nổi không đẩy layout, tồn tại 4.5s -> bấm Hoàn tác khôi phục trạng thái chưa check
    const habitsList = within(metricsRow).getByTestId('metrics-habits-list');
    const firstHabitCheckbox = within(habitsList).getAllByRole('checkbox')[0]!;
    expect(firstHabitCheckbox).not.toBeChecked();
    fireEvent.click(firstHabitCheckbox);
    expect(firstHabitCheckbox).toBeChecked();

    const undoBanner = within(metricsRow).getByTestId('metrics-inline-undo');
    expect(undoBanner).toBeInTheDocument();
    expect(undoBanner.parentElement).toHaveClass('sticky', 'bottom-2', 'h-0');
    act(() => {
      vi.advanceTimersByTime(3800);
    });
    expect(within(metricsRow).getByTestId('metrics-inline-undo')).toBeInTheDocument();
    fireEvent.click(within(undoBanner).getByTestId('metrics-undo-btn'));
    expect(firstHabitCheckbox).not.toBeChecked();
    expect(within(metricsRow).queryByTestId('metrics-inline-undo')).not.toBeInTheDocument();

    // 2. Bấm +250ml nước (1500 -> 1750 ml) -> hiện Hoàn tác -> bấm Hoàn tác về lại 1500 ml
    fireEvent.click(within(metricsRow).getByTestId('water-quick-250-water-ml'));
    expect(metricsRow).toHaveTextContent(/1750\s*ml/);
    fireEvent.click(within(metricsRow).getByTestId('metrics-undo-btn'));
    expect(metricsRow).toHaveTextContent(/1500\s*ml/);

    // 3. Nút Đóng băng hôm nay chỉ có đúng 1 icon tuyết duy nhất (không lặp SVG) và giảm 2/2 -> 1/2
    const freezeBtn = within(metricsRow).getByTestId('metrics-freeze-btn');
    expect(freezeBtn.querySelectorAll('svg')).toHaveLength(0);
    expect(freezeBtn).toHaveClass('whitespace-nowrap');
    expect(freezeBtn).toHaveTextContent(/2\/2/);
    fireEvent.click(freezeBtn);
    expect(freezeBtn).toBeDisabled();
    expect(freezeBtn).toHaveTextContent(/1\/2/);

    // 4. Nhập nhãn phiên Focus và hoàn thành phiên 25 phút -> lưu vào dailyHistory.sessions và xem được trên Heatmap
    const sessionInput = within(metricsRow).getByTestId('metrics-session-label-input');
    fireEvent.change(sessionInput, { target: { value: 'Ôn CSDL' } });

    fireEvent.click(screen.getByRole('switch', { name: 'Focus Mode' }));
    const overlay = screen.getByTestId('focus-overlay');
    expect(within(overlay).getByTestId('focus-session-label-input')).toHaveValue('Ôn CSDL');
    expect(within(overlay).getByTestId('focus-cycle-dots')).toHaveAttribute(
      'data-sessions-today',
      '0',
    );
    expect(within(overlay).getByTestId('focus-cycle-dots')).toHaveTextContent('0/4');

    act(() => {
      vi.advanceTimersByTime(25 * 60 * 1000);
    });

    // Chu kỳ cập nhật lên 1 phiên (1/4) và tắt Focus running
    expect(within(metricsRow).getByTestId('metrics-cycle-dots')).toHaveAttribute(
      'data-sessions-today',
      '1',
    );
    expect(within(metricsRow).getByTestId('metrics-cycle-dots')).toHaveTextContent('1/4');

    // 5. Heatmap có tiêu đề thứ T2..CN và bấm vào ô cuối cùng (hôm nay) hiện chi tiết ngày & phiên "Ôn CSDL · 25p"
    const weekdayHeader = within(metricsRow).getByTestId('metrics-heatmap-weekdays');
    expect(weekdayHeader).toHaveTextContent('T2');
    expect(weekdayHeader).toHaveTextContent('CN');

    const heatmapCells = within(
      within(metricsRow).getByTestId('metrics-heatmap-grid'),
    ).getAllByRole('button');
    expect(heatmapCells).toHaveLength(28);
    fireEvent.click(heatmapCells[27]!);

    const detailBox = within(metricsRow).getByTestId('metrics-heatmap-detail');
    expect(detailBox).toHaveTextContent(/Ôn CSDL/);
    expect(detailBox).toHaveTextContent(/25p/);
    expect(detailBox).toHaveTextContent(/1500 ml/);

    // 6. Mở thẻ thu gọn "Lần cuối làm X" -> có nhãn đơn vị "ngày", bấm "Vừa làm" cập nhật sang Hôm nay & hỗ trợ Hoàn tác
    expect(within(metricsRow).queryByTestId('metrics-last-time-list')).not.toBeInTheDocument();
    fireEvent.click(within(metricsRow).getByTestId('metrics-last-time-toggle'));
    const lastTimeList = within(metricsRow).getByTestId('metrics-last-time-list');
    expect(lastTimeList).toHaveTextContent('Vệ sinh PC');
    expect(within(lastTimeList).getByTestId('last-time-interval-unit')).toHaveTextContent(
      'ngày',
    );
    fireEvent.click(within(lastTimeList).getByTestId('last-time-done-lt-clean-pc'));
    expect(within(lastTimeList).getByTestId('last-time-row-lt-clean-pc')).toHaveTextContent(
      'Hôm nay',
    );

    // Bấm Hoàn tác cho "Vừa làm" -> khôi phục lại trạng thái "Chưa ghi nhận"
    fireEvent.click(within(metricsRow).getByTestId('metrics-undo-btn'));
    expect(within(lastTimeList).getByTestId('last-time-row-lt-clean-pc')).toHaveTextContent(
      'Chưa ghi nhận',
    );
  });

  it('chọn khung "8 Bé Mèo" (meo-8-be) trong SettingsView, render đủ 8 PNG với pointer-events-none và phân tầng z-index không che chữ', async () => {
    seedOnboardedItLife();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    });

    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));
    const settingsView = await screen.findByTestId('settings-view');
    fireEvent.click(within(settingsView).getByRole('tab', { name: 'Khung & FX' }));

    // Nút chọn 8 Bé Mèo dùng ảnh thumbnail thật 01_top_center_hero.png, không emoji
    const meo8Btn = within(settingsView).getByRole('button', { name: '8 Bé Mèo' });
    const thumbImg = meo8Btn.querySelector('img');
    expect(thumbImg).toHaveAttribute('src', '/frames/meo-8-be/01_top_center_hero.png');

    fireEvent.click(meo8Btn);

    const overlay = screen.getByTestId('hud-frame-overlay');
    expect(overlay).toHaveAttribute('data-frame-id', 'meo-8-be');
    expect(overlay).not.toHaveClass('z-30');

    const expectedSources = [
      { testId: 'meo-8-be-01', src: '/frames/meo-8-be/01_top_center_hero.png', layer: 'z-20' },
      { testId: 'meo-8-be-02', src: '/frames/meo-8-be/02_top_left_paw_dangle.png', layer: 'z-20' },
      { testId: 'meo-8-be-03', src: '/frames/meo-8-be/03_top_right_big_eyes.png', layer: 'z-20' },
      { testId: 'meo-8-be-04', src: '/frames/meo-8-be/04_right_belly_up.png', layer: 'z-0' },
      { testId: 'meo-8-be-05', src: '/frames/meo-8-be/05_left_sleep_tabby.png', layer: 'z-0' },
      { testId: 'meo-8-be-06', src: '/frames/meo-8-be/06_left_lower_santa.png', layer: 'z-0' },
      { testId: 'meo-8-be-07', src: '/frames/meo-8-be/07_bot_left_sit_tabby.png', layer: 'min-[560px]:z-0' },
      { testId: 'meo-8-be-08', src: '/frames/meo-8-be/08_bot_right_stretch.png', layer: 'min-[560px]:z-0' },
    ];

    for (const item of expectedSources) {
      const img = screen.getByTestId(item.testId);
      expect(img).toHaveAttribute('src', item.src);
      expect(img).toHaveAttribute('loading', 'lazy');
      expect(img).toHaveAttribute('decoding', 'async');
      expect(img).toHaveClass('pointer-events-none', 'select-none', item.layer);
    }

    // 3 bé cạnh bên tự ẩn trên màn hình hẹp < 560px
    for (const sideId of ['meo-8-be-04', 'meo-8-be-05', 'meo-8-be-06']) {
      expect(screen.getByTestId(sideId)).toHaveClass('hidden', 'min-[560px]:block');
    }

    // Kiểm tra lưu đúng frameId: "meo-8-be" vào localStorage
    const stored = JSON.parse(window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!);
    expect(stored.appearance.frameId).toBe('meo-8-be');
  });

  it('chọn khung "One Piece" (onepiece) và "Spider-Man" (spiderman) trong SettingsView, render đúng PNG với pointer-events-none và viền nhấn dịu', async () => {
    seedOnboardedItLife();
    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    });

    fireEvent.click(screen.getByRole('button', { name: /Tùy biến/i }));
    const settingsView = await screen.findByTestId('settings-view');
    fireEvent.click(within(settingsView).getByRole('tab', { name: 'Khung & FX' }));

    // 1. One Piece (7 sticker + viền vàng nhẹ)
    const opBtn = within(settingsView).getByRole('button', { name: 'One Piece' });
    expect(opBtn.querySelector('img')).toHaveAttribute(
      'src',
      '/frames/onepiece/01_top_chopper_sleep.png',
    );
    fireEvent.click(opBtn);

    const overlay = screen.getByTestId('hud-frame-overlay');
    expect(overlay).toHaveAttribute('data-frame-id', 'onepiece');
    expect(screen.getByTestId('onepiece-border-accent')).toHaveClass('border-amber-300/40');

    const opAssets = [
      { testId: 'onepiece-01', src: '/frames/onepiece/01_top_chopper_sleep.png', layer: 'z-20' },
      { testId: 'onepiece-02', src: '/frames/onepiece/02_top_left_luffy_chibi.png', layer: 'z-20' },
      { testId: 'onepiece-03', src: '/frames/onepiece/03_top_right_merry_head.png', layer: 'z-20' },
      { testId: 'onepiece-04', src: '/frames/onepiece/04_right_asce.png', layer: 'z-0' },
      { testId: 'onepiece-05', src: '/frames/onepiece/05_left_chopper_manga.png', layer: 'z-0' },
      { testId: 'onepiece-06', src: '/frames/onepiece/06_bot_left_jolly_roger.png', layer: 'z-20' },
      { testId: 'onepiece-07', src: '/frames/onepiece/07_bot_right_going_merry.png', layer: 'z-20' },
    ];
    for (const item of opAssets) {
      const img = screen.getByTestId(item.testId);
      expect(img).toHaveAttribute('src', item.src);
      expect(img).toHaveAttribute('loading', 'lazy');
      expect(img).toHaveAttribute('decoding', 'async');
      expect(img).toHaveClass('pointer-events-none', 'select-none', item.layer);
    }
    expect(screen.getByTestId('onepiece-04')).toHaveClass('hidden', 'min-[560px]:block');
    expect(screen.getByTestId('onepiece-05')).toHaveClass('hidden', 'min-[560px]:block');

    // 2. Spider-Man (6 sticker + viền đỏ dịu)
    const spideyBtn = within(settingsView).getByRole('button', { name: 'Spider-Man' });
    expect(spideyBtn.querySelector('img')).toHaveAttribute(
      'src',
      '/frames/spiderman/01_top_center_spidey_headphones.png',
    );
    fireEvent.click(spideyBtn);

    expect(overlay).toHaveAttribute('data-frame-id', 'spiderman');
    expect(screen.getByTestId('spiderman-border-accent')).toHaveClass('border-red-400/40');

    const spideyAssets = [
      { testId: 'spiderman-01', src: '/frames/spiderman/01_top_center_spidey_headphones.png', layer: 'z-20' },
      { testId: 'spiderman-02', src: '/frames/spiderman/02_top_left_black_cap.png', layer: 'z-20' },
      { testId: 'spiderman-03', src: '/frames/spiderman/03_right_friendly_note.png', layer: 'z-0' },
      { testId: 'spiderman-04', src: '/frames/spiderman/04_left_filmstrip.png', layer: 'z-0' },
      { testId: 'spiderman-05', src: '/frames/spiderman/05_bot_right_cd_disc.png', layer: 'z-20' },
      { testId: 'spiderman-06', src: '/frames/spiderman/06_bot_left_swing_comic.png', layer: 'z-20' },
    ];
    for (const item of spideyAssets) {
      const img = screen.getByTestId(item.testId);
      expect(img).toHaveAttribute('src', item.src);
      expect(img).toHaveAttribute('loading', 'lazy');
      expect(img).toHaveAttribute('decoding', 'async');
      expect(img).toHaveClass('pointer-events-none', 'select-none', item.layer);
    }
    expect(screen.getByTestId('spiderman-03')).toHaveClass('hidden', 'min-[560px]:block');
    expect(screen.getByTestId('spiderman-04')).toHaveClass('hidden', 'min-[560px]:block');

    const stored = JSON.parse(window.localStorage.getItem(DASHBOARD_STORAGE_KEY)!);
    expect(stored.appearance.frameId).toBe('spiderman');
  });
});
