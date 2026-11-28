'use client';

import { useEffect, useMemo } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import { useWidgetQuery } from '@/hooks/useWidgetQuery';
import type { WidgetComponentProps } from '@/lib/registry/types';
import type { GoldBrandId, GoldPayload } from '@/lib/schemas/api';
import type { GoldPriceConfig } from '@/lib/schemas/widgets';

const BRAND_TABS: ReadonlyArray<{ id: 'all' | GoldBrandId; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'btmh', label: 'BT Mạnh Hải' },
  { id: 'btmc', label: 'BT Minh Châu' },
  { id: 'sjc', label: 'SJC' },
];

function formatVndGold(amount: number | null): string {
  if (amount === null) return '--';
  return new Intl.NumberFormat('vi-VN').format(amount);
}

function formatUsdSpot(price: number): string {
  return `$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price)}`;
}

function formatSignedPercent(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '--';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function GoldPriceWidget({
  config,
  onConfigChange,
}: WidgetComponentProps<GoldPriceConfig>) {
  const shell = useWidgetShell();
  const registerRefresh = shell?.registerRefresh;

  const { data, meta, error, isLoading, refetch } = useWidgetQuery<GoldPayload>({
    url: '/api/gold',
  });

  useEffect(() => {
    if (!registerRefresh) return;
    registerRefresh(refetch);
    return () => registerRefresh(null);
  }, [registerRefresh, refetch]);

  const visibleBrands = useMemo(() => {
    if (!data) return [];
    if (config.selectedBrand === 'all') return data.brands;
    const matched = data.brands.filter((b) => b.brandId === config.selectedBrand);
    return matched.length > 0 ? matched : data.brands;
  }, [data, config.selectedBrand]);

  if (!data && isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="Đang tải giá vàng"
        className="min-h-[180px] space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <div className="h-5 w-36 rounded bg-[var(--bg-subtle)]" />
          <div className="h-5 w-16 rounded bg-[var(--bg-subtle)]" />
        </div>
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-10 rounded bg-[var(--bg-subtle)]" />
          ))}
        </div>
      </div>
    );
  }

  if (!data && error) {
    return (
      <div className="flex min-h-[180px] flex-col items-center justify-center gap-2.5 text-center">
        <AlertCircle className="h-5 w-5 text-red-400" strokeWidth={1.5} />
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

  const isGlobalStale =
    Boolean(meta?.stale) ||
    meta?.source === 'stale-cache' ||
    meta?.source === 'seed-fallback' ||
    Boolean(error);

  const pct = data.world.changePercent;
  const pctTone =
    pct === null
      ? 'text-[var(--text-secondary)]'
      : pct > 0
        ? 'text-emerald-400'
        : pct < 0
          ? 'text-red-400'
          : 'text-[var(--text-secondary)]';

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      {/* World Spot XAU/USD Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Thế giới (XAU/USD)
          </span>
          {data.world.stale ? (
            <span className="rounded border border-amber-800/70 bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
              Lưu tạm
            </span>
          ) : null}
        </div>
        <div className="flex items-baseline gap-2">
          <span className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
            {formatUsdSpot(data.world.priceUsd)}
          </span>
          <span className={`tabular-nums text-xs font-semibold ${pctTone}`}>
            {formatSignedPercent(pct)}
          </span>
        </div>
      </div>

      {isGlobalStale ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-amber-900/60 bg-amber-950/40 px-2.5 py-1.5 text-xs text-amber-300">
          <div className="min-w-0">
            <span className="font-semibold">
              {meta?.source === 'seed-fallback'
                ? 'Dữ liệu tham chiếu: '
                : 'Dữ liệu lưu tạm: '}
            </span>
            <span className="break-words">
              {error ??
                meta?.warning ??
                'Đang hiển thị bảng giá vàng lưu tạm gần nhất.'}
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

      {/* Brand Tabs */}
      <div
        role="tablist"
        aria-label="Chọn thương hiệu vàng"
        className="grid grid-cols-4 gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
      >
        {BRAND_TABS.map((tab) => {
          const active = config.selectedBrand === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onConfigChange({ ...config, selectedBrand: tab.id })}
              className={`truncate rounded px-1.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Brand Price Blocks */}
      <div className="divide-y divide-[var(--border-subtle)]">
        {visibleBrands.map((brand) => (
          <div key={brand.brandId} className="py-2 first:pt-0.5 last:pb-0">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <h3 className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {brand.brandName}
                </h3>
                {brand.stale ? (
                  <span className="shrink-0 rounded border border-amber-800/70 bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                    Stale
                  </span>
                ) : null}
              </div>
              <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">
                {brand.unit}
              </span>
            </div>

            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-[var(--text-secondary)]">
                  <th className="py-1 text-left font-medium">Loại vàng</th>
                  <th className="py-1 text-right font-medium">Mua vào</th>
                  <th className="py-1 text-right font-medium">Bán ra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {brand.items.slice(0, 4).map((row) => (
                  <tr key={row.name}>
                    <td className="max-w-[165px] truncate py-1.5 pr-2 text-[var(--text-primary)]" title={row.name}>
                      {row.name}
                    </td>
                    <td className="tabular-nums py-1.5 pl-2 text-right font-medium text-[var(--text-primary)]">
                      {formatVndGold(row.buyPrice)}
                    </td>
                    <td className="tabular-nums py-1.5 pl-2 text-right font-semibold text-[var(--text-primary)]">
                      {formatVndGold(row.sellPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
