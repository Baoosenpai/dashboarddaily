'use client';

import { useEffect, useMemo } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import {
  WIDGET_REFRESH_INTERVALS_MS,
  useWidgetQuery,
} from '@/hooks/useWidgetQuery';
import type { WidgetComponentProps } from '@/lib/registry/types';
import type { PetrolimexPayload } from '@/lib/schemas/api';
import type { PetrolimexConfig } from '@/lib/schemas/widgets';

function formatFuelPrice(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ/lít`;
}

export function PetrolimexWidget({
  config,
  onConfigChange,
}: WidgetComponentProps<PetrolimexConfig>) {
  const shell = useWidgetShell();
  const settingsOpen = shell?.settingsOpen ?? false;
  const registerRefresh = shell?.registerRefresh;

  const { data, meta, error, isLoading, refetch } =
    useWidgetQuery<PetrolimexPayload>({
      url: '/api/petrolimex',
      refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.petrolimex,
    });

  useEffect(() => {
    if (!registerRefresh) return;
    registerRefresh(refetch);
    return () => registerRefresh(null);
  }, [registerRefresh, refetch]);

  const pinnedSet = useMemo(
    () => new Set(config.pinnedCodes ?? []),
    [config.pinnedCodes],
  );

  const visibleItems = useMemo(() => {
    if (!data) return [];
    if (pinnedSet.size === 0) return data.items;
    const filtered = data.items.filter((item) => pinnedSet.has(item.code));
    return filtered.length > 0 ? filtered : data.items;
  }, [data, pinnedSet]);

  const togglePinCode = (code: string) => {
    const current = config.pinnedCodes ?? [];
    const exists = current.includes(code);
    const next = exists
      ? current.filter((c) => c !== code)
      : [...current, code];
    onConfigChange({
      ...config,
      pinnedCodes: next.length > 0 ? next : undefined,
    });
  };

  if (!data && isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="Đang tải giá xăng dầu Petrolimex"
        className="space-y-2.5 min-h-[180px]"
      >
        <div className="flex items-center justify-between">
          <div className="h-7 w-32 rounded bg-[var(--bg-subtle)]" />
          <div className="h-4 w-24 rounded bg-[var(--bg-subtle)]" />
        </div>
        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex justify-between py-2">
              <div className="h-3.5 w-36 rounded bg-[var(--bg-subtle)]" />
              <div className="h-3.5 w-16 rounded bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!data && error) {
    return (
      <div className="flex min-h-[180px] flex-col items-center justify-center gap-2.5 text-center">
        <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" strokeWidth={1.5} />
        <p className="max-w-xs text-xs text-[var(--text-secondary)]">{error}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Thử lại
        </button>
      </div>
    );
  }

  if (!data) {
    return <div className="min-h-[180px]" aria-hidden="true" />;
  }

  const isStaleData =
    Boolean(meta?.stale) ||
    meta?.source === 'stale-cache' ||
    meta?.source === 'seed-fallback' ||
    Boolean(error);

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Chọn vùng giá Petrolimex"
          className="inline-flex h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
        >
          {([1, 2] as const).map((region) => (
            <button
              key={region}
              type="button"
              onClick={() => onConfigChange({ ...config, region })}
              className={`rounded px-2.5 text-xs font-medium ${
                config.region === region
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Vùng {region}
            </button>
          ))}
        </div>

        <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
          Kỳ: {data.effectiveFrom}
        </span>
      </div>

      {isStaleData ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          <div className="min-w-0">
            <span className="font-semibold">
              {meta?.source === 'seed-fallback'
                ? 'Dữ liệu tham chiếu: '
                : 'Dữ liệu cũ: '}
            </span>
            <span className="break-words">
              {error ??
                meta?.warning ??
                'Không thể lấy bảng giá mới nhất từ Petrolimex.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="shrink-0 font-medium underline underline-offset-2"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {settingsOpen ? (
        <div className="space-y-1.5 border-b border-[var(--border-subtle)] pb-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Lọc mặt hàng hiển thị
            </span>
            {(config.pinnedCodes?.length ?? 0) > 0 ? (
              <button
                type="button"
                onClick={() => onConfigChange({ ...config, pinnedCodes: undefined })}
                className="text-xs text-[var(--accent-primary)] underline underline-offset-2"
              >
                Hiện tất cả
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {data.items.map((item) => {
              const selected = pinnedSet.has(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => togglePinCode(item.code)}
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                    selected
                      ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {visibleItems.length === 0 ? (
        <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 text-center">
          <p className="text-xs text-[var(--text-secondary)]">
            Không có mặt hàng nào được chọn.
          </p>
          <button
            type="button"
            onClick={() => onConfigChange({ ...config, pinnedCodes: undefined })}
            className="text-xs font-medium text-[var(--accent-primary)] underline"
          >
            Hiện tất cả mặt hàng
          </button>
        </div>
      ) : (
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-zinc-400">
              <th className="py-1.5 text-left font-medium">Mặt hàng</th>
              <th className="py-1.5 text-right font-medium">
                Đơn giá (đ/{data.unit})
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {visibleItems.map((item) => {
              const price = config.region === 2 ? item.zone2Price : item.zone1Price;
              return (
                <tr key={item.code}>
                  <td className="py-2 pr-2 font-medium text-[var(--text-primary)]">
                    {item.name}
                  </td>
                  <td className="tabular-nums whitespace-nowrap py-2 text-right font-semibold text-white">
                    {formatFuelPrice(price)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
