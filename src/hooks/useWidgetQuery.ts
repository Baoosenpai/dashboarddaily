'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ApiErrorCode,
  ApiErrorResponse,
  ApiSource,
  ApiSuccessResponse,
} from '@/lib/schemas/api';

export interface WidgetQueryMeta {
  updatedAt: string;
  source: ApiSource;
  stale?: boolean;
  warning?: string;
}

export const WIDGET_REFRESH_INTERVALS_MS = {
  stocks: 10 * 60 * 1000,
  gold: 15 * 60 * 1000,
  weather: 15 * 60 * 1000,
  petrolimex: 60 * 60 * 1000,
} as const;

export interface UseWidgetQueryOptions {
  url: string | null;
  enabled?: boolean;
  loadingDelayMs?: number;
  refreshIntervalMs?: number;
}

export interface UseWidgetQueryResult<T> {
  data: T | null;
  meta: WidgetQueryMeta | null;
  error: string | null;
  errorCode: ApiErrorCode | null;
  isLoading: boolean;
  isRefreshing: boolean;
  isFetching: boolean;
  refetch: () => Promise<void>;
}

interface SharedQueryRecord {
  data: unknown;
  meta: WidgetQueryMeta | null;
  error: string | null;
  errorCode: ApiErrorCode | null;
  lastFetchedAt: number | null;
  inFlight: Promise<void> | null;
  listeners: Set<() => void>;
}

const sharedQueryStore = new Map<string, SharedQueryRecord>();

function getOrCreateRecord(url: string): SharedQueryRecord {
  const existing = sharedQueryStore.get(url);
  if (existing) return existing;
  const created: SharedQueryRecord = {
    data: null,
    meta: null,
    error: null,
    errorCode: null,
    lastFetchedAt: null,
    inFlight: null,
    listeners: new Set(),
  };
  sharedQueryStore.set(url, created);
  return created;
}

function notifyRecordListeners(record: SharedQueryRecord): void {
  for (const listener of record.listeners) {
    listener();
  }
}

export function clearWidgetQueryClientCache(): void {
  sharedQueryStore.clear();
}

export function useWidgetQuery<T>({
  url,
  enabled = true,
  loadingDelayMs = 200,
  refreshIntervalMs,
}: UseWidgetQueryOptions): UseWidgetQueryResult<T> {
  const initialRecord = url ? sharedQueryStore.get(url) : undefined;

  const [data, setData] = useState<T | null>(
    () => (initialRecord?.data as T | null) ?? null,
  );
  const [meta, setMeta] = useState<WidgetQueryMeta | null>(
    () => initialRecord?.meta ?? null,
  );
  const [error, setError] = useState<string | null>(
    () => initialRecord?.error ?? null,
  );
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(
    () => initialRecord?.errorCode ?? null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);

  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const syncFromStore = useCallback((targetUrl: string) => {
    const rec = sharedQueryStore.get(targetUrl);
    if (!rec || !mountedRef.current) return;
    setData((rec.data as T | null) ?? null);
    setMeta(rec.meta);
    setError(rec.error);
    setErrorCode(rec.errorCode);
  }, []);

  const executeFetch = useCallback(
    (
      targetUrl: string,
      options?: { force?: boolean; silent?: boolean },
    ): Promise<void> => {
      const force = options?.force ?? false;
      const silent = options?.silent ?? false;
      const record = getOrCreateRecord(targetUrl);

      if (delayTimerRef.current !== null) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }

      if (record.inFlight && (!force || silent)) {
        return record.inFlight;
      }

      record.lastFetchedAt = Date.now();

      if (!silent) {
        delayTimerRef.current = setTimeout(() => {
          if (!mountedRef.current) return;
          setIsFetching(true);
          if (record.data === null) {
            setIsLoading(true);
          } else {
            setIsRefreshing(true);
          }
        }, loadingDelayMs);
      }

      const promise = fetch(targetUrl, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      })
        .then(async (response) => {
          const payload = (await response.json()) as
            | ApiSuccessResponse<T>
            | ApiErrorResponse;

          if (!response.ok || 'error' in payload) {
            const errObj = 'error' in payload ? payload.error : null;
            const errMsg =
              errObj?.message ?? `Không thể tải dữ liệu (HTTP ${response.status}).`;
            if (!silent || record.data === null) {
              record.error = errMsg;
              record.errorCode = errObj?.code ?? 'UPSTREAM_ERROR';
              notifyRecordListeners(record);
            } else {
              record.meta = {
                updatedAt: record.meta?.updatedAt ?? new Date().toISOString(),
                source: record.meta?.source ?? 'stale-cache',
                stale: true,
                warning: errMsg,
              };
              notifyRecordListeners(record);
            }
            return;
          }

          record.data = payload.data;
          record.meta = {
            updatedAt: payload.updatedAt,
            source: payload.source,
            stale: payload.stale,
            warning: payload.warning,
          };
          record.error = null;
          record.errorCode = null;
          notifyRecordListeners(record);
        })
        .catch((err: unknown) => {
          const isAbort = err instanceof DOMException && err.name === 'AbortError';
          const errMsg = isAbort
            ? 'Hết thời gian chờ phản hồi từ máy chủ.'
            : err instanceof Error && err.message
              ? err.message
              : 'Lỗi kết nối máy chủ nội bộ.';

          if (!silent || record.data === null) {
            record.error = errMsg;
            record.errorCode = isAbort ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR';
            notifyRecordListeners(record);
          } else {
            record.meta = {
              updatedAt: record.meta?.updatedAt ?? new Date().toISOString(),
              source: record.meta?.source ?? 'stale-cache',
              stale: true,
              warning: errMsg,
            };
            notifyRecordListeners(record);
          }
        })
        .finally(() => {
          record.inFlight = null;
          if (delayTimerRef.current !== null) {
            clearTimeout(delayTimerRef.current);
            delayTimerRef.current = null;
          }
          if (mountedRef.current) {
            setIsFetching(false);
            setIsLoading(false);
            setIsRefreshing(false);
          }
        });

      record.inFlight = promise;
      return promise;
    },
    [loadingDelayMs],
  );

  useEffect(() => {
    if (!url || !enabled) {
      return;
    }

    const record = getOrCreateRecord(url);
    const onUpdate = () => syncFromStore(url);
    record.listeners.add(onUpdate);
    syncFromStore(url);

    if (record.data === null) {
      void executeFetch(url);
    }

    return () => {
      record.listeners.delete(onUpdate);
      if (delayTimerRef.current !== null) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
    };
  }, [url, enabled, executeFetch, syncFromStore]);

  // Smart visibility-aware auto-refresh
  useEffect(() => {
    if (
      !url ||
      !enabled ||
      typeof refreshIntervalMs !== 'number' ||
      !Number.isFinite(refreshIntervalMs) ||
      refreshIntervalMs <= 0
    ) {
      return;
    }

    const triggerSilentRefreshIfDue = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState !== 'visible'
      ) {
        return;
      }
      const record = sharedQueryStore.get(url);
      if (record?.inFlight) {
        return;
      }
      const lastAt = record?.lastFetchedAt ?? null;
      if (lastAt !== null && Date.now() - lastAt < refreshIntervalMs) {
        return;
      }
      void executeFetch(url, { force: true, silent: true });
    };

    const intervalId = setInterval(triggerSilentRefreshIfDue, refreshIntervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentRefreshIfDue();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [url, enabled, refreshIntervalMs, executeFetch]);

  const refetch = useCallback(async () => {
    if (!url || !enabled) return;
    await executeFetch(url, { force: true, silent: false });
  }, [url, enabled, executeFetch]);

  return {
    data,
    meta,
    error,
    errorCode,
    isLoading,
    isRefreshing,
    isFetching,
    refetch,
  };
}
