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

export interface UseWidgetQueryOptions {
  url: string | null;
  enabled?: boolean;
  loadingDelayMs?: number;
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
    (targetUrl: string, force = false): Promise<void> => {
      const record = getOrCreateRecord(targetUrl);

      if (delayTimerRef.current !== null) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }

      if (record.inFlight && !force) {
        return record.inFlight;
      }

      delayTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        setIsFetching(true);
        if (record.data === null) {
          setIsLoading(true);
        } else {
          setIsRefreshing(true);
        }
      }, loadingDelayMs);

      const promise = fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      })
        .then(async (response) => {
          const payload = (await response.json()) as
            | ApiSuccessResponse<T>
            | ApiErrorResponse;

          if (!response.ok || 'error' in payload) {
            const errObj = 'error' in payload ? payload.error : null;
            record.error =
              errObj?.message ?? `Không thể tải dữ liệu (HTTP ${response.status}).`;
            record.errorCode = errObj?.code ?? 'UPSTREAM_ERROR';
            notifyRecordListeners(record);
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
          if (err instanceof DOMException && err.name === 'AbortError') return;
          record.error =
            err instanceof Error && err.message
              ? err.message
              : 'Lỗi kết nối máy chủ nội bộ.';
          record.errorCode = 'UPSTREAM_ERROR';
          notifyRecordListeners(record);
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

  const refetch = useCallback(async () => {
    if (!url || !enabled) return;
    await executeFetch(url, true);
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
