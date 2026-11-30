import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WIDGET_REFRESH_INTERVALS_MS,
  clearWidgetQueryClientCache,
  useWidgetQuery,
} from '@/hooks/useWidgetQuery';

function setDocumentVisibilityState(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
}

describe('useWidgetQuery smart visibility-aware auto-refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearWidgetQueryClientCache();
    setDocumentVisibilityState('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setDocumentVisibilityState('visible');
    clearWidgetQueryClientCache();
  });

  it('defines expected widget refresh intervals', () => {
    expect(WIDGET_REFRESH_INTERVALS_MS).toEqual({
      stocks: 10 * 60 * 1000,
      gold: 15 * 60 * 1000,
      weather: 15 * 60 * 1000,
      petrolimex: 60 * 60 * 1000,
    });
  });

  it('silently refreshes on interval while tab is visible without triggering loading/refreshing flags', async () => {
    let callCount = 0;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => {
        callCount += 1;
        return new Response(
          JSON.stringify({
            data: { tick: callCount },
            updatedAt: new Date().toISOString(),
            source: 'live',
          }),
          { status: 200 },
        );
      });

    const { result, unmount } = renderHook(() =>
      useWidgetQuery<{ tick: number }>({
        url: '/api/gold',
        refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.gold,
      }),
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenLastCalledWith(
      '/api/gold',
      expect.objectContaining({
        method: 'GET',
        cache: 'no-store',
      }),
    );
    expect(result.current.data).toEqual({ tick: 1 });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isRefreshing).toBe(false);

    // Advance 1 full interval (15 min) while visible
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WIDGET_REFRESH_INTERVALS_MS.gold);
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenLastCalledWith(
      '/api/gold',
      expect.objectContaining({
        method: 'GET',
        cache: 'no-store',
      }),
    );
    expect(result.current.data).toEqual({ tick: 2 });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isRefreshing).toBe(false);

    // Advance another 15 min while visible
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WIDGET_REFRESH_INTERVALS_MS.gold);
    });

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(result.current.data).toEqual({ tick: 3 });

    unmount();
  });

  it('pauses interval refreshes while tab is hidden and refreshes once when returning visible after interval elapses', async () => {
    let callCount = 0;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => {
        callCount += 1;
        return new Response(
          JSON.stringify({
            data: { tick: callCount },
            updatedAt: new Date().toISOString(),
            source: 'live',
          }),
          { status: 200 },
        );
      });

    const intervalMs = WIDGET_REFRESH_INTERVALS_MS.stocks; // 10 min

    const { result, unmount } = renderHook(() =>
      useWidgetQuery<{ tick: number }>({
        url: '/api/stocks?symbols=FPT',
        refreshIntervalMs: intervalMs,
      }),
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.current.data).toEqual({ tick: 1 });

    // Switch tab to hidden and fast-forward 25 minutes (> 2 intervals)
    setDocumentVisibilityState('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(25 * 60 * 1000);
    });

    // Should NOT refresh while hidden
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.current.data).toEqual({ tick: 1 });

    // User returns to tab after 25 minutes -> overdue (>= 10m), triggers 1 refresh
    setDocumentVisibilityState('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual({ tick: 2 });

    // Briefly switch away (3m) and return (< 10m) -> should NOT re-fetch prematurely
    setDocumentVisibilityState('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(3 * 60 * 1000);
    });
    setDocumentVisibilityState('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    unmount();
  });

  it('preserves existing data on transient background refresh failure and cleans up timers/listeners on unmount or URL change', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: { value: 'initial' },
            updatedAt: new Date().toISOString(),
            source: 'live',
          }),
          { status: 200 },
        ),
      )
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: { value: 'updated-url' },
            updatedAt: new Date().toISOString(),
            source: 'live',
          }),
          { status: 200 },
        ),
      );

    const removeListenerSpy = vi.spyOn(document, 'removeEventListener');

    const { result, rerender, unmount } = renderHook(
      ({ url }: { url: string }) =>
        useWidgetQuery<{ value: string }>({
          url,
          refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.weather,
        }),
      { initialProps: { url: '/api/weather?lat=21.03&lon=105.85&days=3' } },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.data).toEqual({ value: 'initial' });

    // Background silent refresh fails -> keeps existing data intact without flashing error
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WIDGET_REFRESH_INTERVALS_MS.weather);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual({ value: 'initial' });
    expect(result.current.error).toBeNull();

    // Changing URL cleans up old interval/listener and fetches new URL
    rerender({ url: '/api/weather?lat=10.82&lon=106.63&days=3' });
    await act(async () => {
      await Promise.resolve();
    });
    expect(
      removeListenerSpy.mock.calls.some(([ev]) => ev === 'visibilitychange'),
    ).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(result.current.data).toEqual({ value: 'updated-url' });

    const callsBeforeUnmount = fetchSpy.mock.calls.length;
    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(fetchSpy).toHaveBeenCalledTimes(callsBeforeUnmount);
  });
});
