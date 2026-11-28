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

export function useWidgetQuery<T>({
  url,
  enabled = true,
  loadingDelayMs = 200,
}: UseWidgetQueryOptions): UseWidgetQueryResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [meta, setMeta] = useState<WidgetQueryMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);

  const dataRef = useRef<T | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);

  const executeFetch = useCallback(
    (targetUrl: string): Promise<void> => {
      abortRef.current?.abort();
      if (delayTimerRef.current !== null) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      delayTimerRef.current = setTimeout(() => {
        if (requestSeqRef.current !== seq || controller.signal.aborted) return;
        setIsFetching(true);
        if (dataRef.current === null) {
          setIsLoading(true);
        } else {
          setIsRefreshing(true);
        }
      }, loadingDelayMs);

      return fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
        .then(async (response) => {
          const payload = (await response.json()) as
            | ApiSuccessResponse<T>
            | ApiErrorResponse;

          if (requestSeqRef.current !== seq || controller.signal.aborted) return;

          if (!response.ok || 'error' in payload) {
            const errObj = 'error' in payload ? payload.error : null;
            setError(
              errObj?.message ?? `Không thể tải dữ liệu (HTTP ${response.status}).`,
            );
            setErrorCode(errObj?.code ?? 'UPSTREAM_ERROR');
            return;
          }

          dataRef.current = payload.data;
          setData(payload.data);
          setMeta({
            updatedAt: payload.updatedAt,
            source: payload.source,
            stale: payload.stale,
            warning: payload.warning,
          });
          setError(null);
          setErrorCode(null);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (requestSeqRef.current !== seq) return;
          setError(
            err instanceof Error && err.message
              ? err.message
              : 'Lỗi kết nối máy chủ nội bộ.',
          );
          setErrorCode('UPSTREAM_ERROR');
        })
        .finally(() => {
          if (delayTimerRef.current !== null) {
            clearTimeout(delayTimerRef.current);
            delayTimerRef.current = null;
          }
          if (requestSeqRef.current === seq) {
            setIsFetching(false);
            setIsLoading(false);
            setIsRefreshing(false);
          }
        });
    },
    [loadingDelayMs],
  );

  useEffect(() => {
    if (!url || !enabled) {
      return;
    }
    void executeFetch(url);
    return () => {
      abortRef.current?.abort();
      if (delayTimerRef.current !== null) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
    };
  }, [url, enabled, executeFetch]);

  const refetch = useCallback(async () => {
    if (!url || !enabled) return;
    await executeFetch(url);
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
