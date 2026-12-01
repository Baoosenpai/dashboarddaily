import '@testing-library/jest-dom/vitest';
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
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';
import {
  WIDGET_REFRESH_INTERVALS_MS,
  clearWidgetQueryClientCache,
} from '@/hooks/useWidgetQuery';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { DASHBOARD_STORAGE_KEY } from '@/lib/storage/local-storage-adapter';

function seedOnboardedItLife() {
  const doc = {
    ...createDashboardFromTemplate('it-life'),
    hasCompletedOnboarding: true,
  };
  window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(doc));
  return doc;
}

function makeWeatherOkResponse(temp = 27) {
  return new Response(
    JSON.stringify({
      data: {
        latitude: 10.82,
        longitude: 106.63,
        timezone: 'Asia/Ho_Chi_Minh',
        current: {
          temperature: temp,
          apparentTemperature: temp + 2,
          humidity: 70,
          windSpeed: 10,
          weatherCode: 1,
          observedAt: '2026-11-30T10:00',
        },
        daily: [
          {
            date: '2026-11-30',
            weatherCode: 1,
            tempMax: temp + 5,
            tempMin: temp - 3,
            precipitationProbabilityMax: 15,
          },
        ],
      },
      updatedAt: '2026-11-30T10:00:00.000Z',
      source: 'live',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

function makeStocksOkResponse(fptPrice = 138500) {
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
          {
            symbol: 'FPT',
            yahooSymbol: 'FPT.VN',
            shortName: 'FPT Corp',
            currency: 'VND',
            price: fptPrice,
            previousClose: 136000,
            change: fptPrice - 136000,
            changePercent: Number((((fptPrice - 136000) / 136000) * 100).toFixed(2)),
          },
        ],
      },
      updatedAt: '2026-11-30T10:00:00.000Z',
      source: 'live',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

function makeGoldOkResponse() {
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
                name: 'Vàng miếng SJC',
                buyPrice: 8400000,
                sellPrice: 8650000,
                unit: 'đ/chỉ',
              },
            ],
          },
        ],
      },
      updatedAt: '2026-11-30T10:00:00.000Z',
      source: 'live',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

function makePetrolimexOkResponse() {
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
      updatedAt: '2026-11-30T10:00:00.000Z',
      source: 'live',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('CornerHudRoot UI Network Resilience (reject / timeout / 5xx / broken JSON)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearWidgetQueryClientCache();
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

  it('không kẹt loading hay làm trắng HUD khi các API đồng thời gặp TypeError, AbortError timeout, HTTP 502 và JSON hỏng', async () => {
    seedOnboardedItLife();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('/api/weather')) {
        throw new TypeError('Failed to fetch');
      }
      if (url.startsWith('/api/gold')) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }
      if (url.startsWith('/api/stocks')) {
        return new Response('<html>502 Bad Gateway</html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      return new Response('{broken json', { status: 500 });
    });

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('active-widget-count')).toHaveTextContent('6 bật');
    });

    // Thanh HUD chính & EVN & Pomodoro vẫn sống bình thường, không bị trắng trang
    expect(screen.getByTestId('corner-hud-panel')).toBeInTheDocument();
    expect(screen.getByTestId('pomodoro-bar')).toBeInTheDocument();

    // Bung widget Thời tiết (TypeError), Giá vàng (AbortError) và Chứng khoán (502 HTML) -> đều ra nút Thử lại, không kẹt aria-busy
    fireEvent.click(screen.getByRole('button', { name: /Thời tiết/i }));
    fireEvent.click(screen.getByRole('button', { name: /Giá vàng/i }));
    fireEvent.click(screen.getByRole('button', { name: /Chứng khoán/i }));

    const weatherBody = screen.getByTestId('accordion-body-w-weather-1');
    const goldBody = screen.getByTestId('accordion-body-w-gold-1');
    const stocksBody = screen.getByTestId('accordion-body-w-stocks-1');

    await waitFor(() => {
      expect(
        within(weatherBody).getByRole('button', { name: 'Thử lại' }),
      ).toBeInTheDocument();
      expect(
        within(goldBody).getByRole('button', { name: 'Thử lại' }),
      ).toBeInTheDocument();
      expect(
        within(stocksBody).getByRole('button', { name: 'Thử lại' }),
      ).toBeInTheDocument();
    });

    expect(weatherBody.querySelector('[aria-busy="true"]')).toBeNull();
    expect(goldBody.querySelector('[aria-busy="true"]')).toBeNull();
    expect(stocksBody.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('cô lập lỗi từng nguồn (/api/stocks trả 502 nhưng Thời tiết và Tiền điện EVN vẫn dùng bình thường)', async () => {
    seedOnboardedItLife();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('/api/stocks')) {
        return new Response(
          JSON.stringify({
            error: { code: 'UPSTREAM_ERROR', message: 'Yahoo 502 Bad Gateway' },
          }),
          { status: 502, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.startsWith('/api/weather')) return makeWeatherOkResponse(29);
      if (url.startsWith('/api/gold')) return makeGoldOkResponse();
      if (url.startsWith('/api/petrolimex')) return makePetrolimexOkResponse();
      return new Response('{}', { status: 200 });
    });

    render(<CornerHudRoot />);

    await waitFor(() => {
      expect(screen.getByTestId('accordion-widget-w-weather-1')).toHaveTextContent(
        '29°C',
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Chứng khoán/i }));
    const stocksBody = screen.getByTestId('accordion-body-w-stocks-1');
    await waitFor(() => {
      expect(stocksBody).toHaveTextContent('Yahoo 502 Bad Gateway');
      expect(
        within(stocksBody).getByRole('button', { name: 'Thử lại' }),
      ).toBeInTheDocument();
    });

    // Widget EVN vẫn tính toán chính xác bất chấp /api/stocks đang lỗi 502
    fireEvent.click(screen.getByRole('button', { name: /Tiền điện EVN/i }));
    fireEvent.change(screen.getByLabelText(/Tổng số điện \(số\)/i), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tính tiền điện' }));
    expect(screen.getByTestId('evn-total-amount')).toHaveTextContent('205.308 đ');
  });

  it('giữ nguyên dữ liệu cũ kèm banner cảnh báo/stale khi auto-refresh lỗi mạng và hồi phục khi bấm Thử lại', async () => {
    vi.useFakeTimers();
    seedOnboardedItLife();
    let weatherFailMode = false;
    let stocksFailMode = false;
    let weatherTemp = 27;
    let fptPrice = 138500;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('/api/weather')) {
        if (weatherFailMode) {
          throw new TypeError('Failed to fetch');
        }
        return makeWeatherOkResponse(weatherTemp);
      }
      if (url.startsWith('/api/stocks')) {
        if (stocksFailMode) {
          return new Response('<html>502 Bad Gateway</html>', { status: 502 });
        }
        return makeStocksOkResponse(fptPrice);
      }
      if (url.startsWith('/api/gold')) return makeGoldOkResponse();
      if (url.startsWith('/api/petrolimex')) return makePetrolimexOkResponse();
      return new Response('{}', { status: 200 });
    });

    render(<CornerHudRoot />);

    // Đợi fake-timer hoàn tất mount + fetch ban đầu (interval đã gắn trên fake clock)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.getByTestId('accordion-widget-w-weather-1')).toHaveTextContent(
      '27°C',
    );
    expect(screen.getByTestId('accordion-widget-w-stocks-1')).toHaveTextContent(
      '^VNINDEX +0.52%',
    );

    // Mở sẵn 2 thẻ Thời tiết & Chứng khoán
    fireEvent.click(screen.getByRole('button', { name: /Thời tiết/i }));
    fireEvent.click(screen.getByRole('button', { name: /Chứng khoán/i }));

    const weatherBody = screen.getByTestId('accordion-body-w-weather-1');
    const stocksBody = screen.getByTestId('accordion-body-w-stocks-1');
    expect(stocksBody).toHaveTextContent('138.500 đ');
    expect(stocksBody).toHaveTextContent('1.84%');

    // Chuyển trạng thái mạng sang lỗi ở lần auto-refresh kế tiếp
    weatherFailMode = true;
    stocksFailMode = true;

    // 10 phút -> Chứng khoán auto-refresh gặp 502; 15 phút -> Thời tiết auto-refresh gặp TypeError
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WIDGET_REFRESH_INTERVALS_MS.weather + 50);
    });

    // Cả 2 widget phải giữ nguyên dữ liệu cũ (27°C và 138.500 đ) + hiện cảnh báo + nút Thử lại
    expect(weatherBody).toHaveTextContent('27°C');
    expect(
      within(weatherBody).getByRole('button', { name: 'Thử lại' }),
    ).toBeInTheDocument();

    expect(stocksBody).toHaveTextContent('138.500 đ');
    expect(
      within(stocksBody).getByRole('button', { name: 'Thử lại' }),
    ).toBeInTheDocument();

    // Mạng hồi phục + có giá trị mới -> bấm Thử lại trên từng widget để cập nhật sạch
    weatherFailMode = false;
    stocksFailMode = false;
    weatherTemp = 31;
    fptPrice = 141000;

    await act(async () => {
      fireEvent.click(within(weatherBody).getByRole('button', { name: 'Thử lại' }));
      fireEvent.click(within(stocksBody).getByRole('button', { name: 'Thử lại' }));
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(weatherBody).toHaveTextContent('31°C');
    expect(
      within(weatherBody).queryByRole('button', { name: 'Thử lại' }),
    ).not.toBeInTheDocument();

    expect(stocksBody).toHaveTextContent('141.000 đ');
    expect(
      within(stocksBody).queryByRole('button', { name: 'Thử lại' }),
    ).not.toBeInTheDocument();
  });
});
