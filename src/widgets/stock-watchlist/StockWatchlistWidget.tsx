'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Plus, RotateCcw, X } from 'lucide-react';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import {
  WIDGET_REFRESH_INTERVALS_MS,
  useWidgetQuery,
} from '@/hooks/useWidgetQuery';
import type { WidgetComponentProps } from '@/lib/registry/types';
import type { StockQuoteItem, StocksPayload } from '@/lib/schemas/api';
import {
  STOCK_PRESETS,
  StockWatchlistSymbolSchema,
  type StockWatchlistConfig,
} from '@/lib/schemas/widgets';

const MAX_SYMBOLS = 3;

function formatStockPrice(item: StockQuoteItem): string {
  if (item.currency.toUpperCase() === 'VND' && !item.symbol.startsWith('^')) {
    return `${new Intl.NumberFormat('vi-VN').format(Math.round(item.price))} đ`;
  }
  if (item.currency.toUpperCase() === 'VND') {
    return new Intl.NumberFormat('vi-VN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(item.price);
  }
  const symbolPrefix = item.currency.toUpperCase() === 'USD' ? '$' : `${item.currency} `;
  return `${symbolPrefix}${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(item.price)}`;
}

function formatStockDelta(item: StockQuoteItem): string {
  const sign = item.change > 0 ? '+' : '';
  const pctSign = item.changePercent > 0 ? '+' : '';
  const changeFormatted =
    item.currency.toUpperCase() === 'VND' && !item.symbol.startsWith('^')
      ? new Intl.NumberFormat('vi-VN').format(Math.round(item.change))
      : item.change.toFixed(2);
  return `${sign}${changeFormatted} (${pctSign}${item.changePercent.toFixed(2)}%)`;
}

export function StockWatchlistWidget({
  config,
  onConfigChange,
}: WidgetComponentProps<StockWatchlistConfig>) {
  const shell = useWidgetShell();
  const registerRefresh = shell?.registerRefresh;

  const [symbolInput, setSymbolInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [showChangeControls, setShowChangeControls] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const normalizedSymbols = useMemo(
    () => config.symbols.slice(0, MAX_SYMBOLS),
    [config.symbols],
  );

  const queryUrl = useMemo(() => {
    if (normalizedSymbols.length === 0) return null;
    const params = new URLSearchParams({
      symbols: normalizedSymbols.join(','),
    });
    return `/api/stocks?${params.toString()}`;
  }, [normalizedSymbols]);

  const { data, meta, error, isLoading, refetch } =
    useWidgetQuery<StocksPayload>({
      url: queryUrl,
      enabled: Boolean(queryUrl),
      refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.stocks,
    });

  useEffect(() => {
    if (!registerRefresh) return;
    registerRefresh(refetch);
    return () => registerRefresh(null);
  }, [registerRefresh, refetch]);

  const addSymbol = (raw: string) => {
    setInputError(null);
    const parsed = StockWatchlistSymbolSchema.safeParse(raw);
    if (!parsed.success) {
      setInputError('Mã không hợp lệ (dùng chữ/số hoặc ^VNINDEX, AAPL...).');
      inputRef.current?.focus();
      return;
    }

    const clean = parsed.data;
    if (normalizedSymbols.includes(clean)) {
      setInputError(`Mã ${clean} đã có trong danh sách.`);
      inputRef.current?.focus();
      return;
    }

    if (normalizedSymbols.length >= MAX_SYMBOLS) {
      setInputError(`Tối đa ${MAX_SYMBOLS} mã — hãy xóa bớt 1 mã trước khi thêm.`);
      return;
    }

    onConfigChange({
      ...config,
      symbols: [...normalizedSymbols, clean],
    });
    setSymbolInput('');
  };

  const removeSymbol = (symbol: string) => {
    setInputError(null);
    if (normalizedSymbols.length <= 1) {
      setInputError('Cần giữ tối thiểu 1 mã theo dõi.');
      return;
    }
    onConfigChange({
      ...config,
      symbols: normalizedSymbols.filter((item) => item !== symbol),
    });
  };

  const togglePreset = (preset: string) => {
    if (normalizedSymbols.includes(preset)) {
      removeSymbol(preset);
    } else {
      addSymbol(preset);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    addSymbol(symbolInput);
  };

  const quoteBySymbol = useMemo(() => {
    const map = new Map<string, StockQuoteItem>();
    for (const item of data?.items ?? []) {
      map.set(item.symbol, item);
    }
    return map;
  }, [data]);

  const isStale =
    Boolean(meta?.stale) || meta?.source === 'stale-cache' || Boolean(error);
  const atLimit = normalizedSymbols.length >= MAX_SYMBOLS;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Quote List */}
      {!data && isLoading ? (
        <div
          aria-busy="true"
          aria-label="Đang tải mã chứng khoán"
          className="space-y-2 min-h-[120px]"
        >
          {normalizedSymbols.map((sym) => (
            <div
              key={sym}
              className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)] last:border-b-0"
            >
              <div className="h-4 w-20 rounded bg-[var(--bg-subtle)]" />
              <div className="h-4 w-24 rounded bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </div>
      ) : !data && error ? (
        <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 text-center">
          <AlertCircle className="h-5 w-5 text-red-400" strokeWidth={1.5} />
          <p className="max-w-xs text-xs text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            Thử lại
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {normalizedSymbols.map((sym) => {
            const quote = quoteBySymbol.get(sym);
            const changeTone = !quote
              ? 'text-[var(--text-secondary)]'
              : quote.change > 0
                ? 'text-emerald-400'
                : quote.change < 0
                  ? 'text-red-400'
                  : 'text-[var(--text-secondary)]';

            return (
              <div
                key={sym}
                data-testid={`stock-row-${sym}`}
                className="flex items-center justify-between gap-2 py-2 first:pt-0.5 last:pb-0.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {sym}
                    </span>
                    {quote?.stale ? (
                      <span className="rounded border border-amber-800/70 bg-amber-950/50 px-1 py-0.5 text-[10px] font-medium text-amber-300">
                        Stale
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    {quote ? quote.shortName : 'Đang cập nhật...'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {quote ? (
                    <div className="text-right">
                      <div className="tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                        {formatStockPrice(quote)}
                      </div>
                      <div className={`tabular-nums text-[11px] font-medium ${changeTone}`}>
                        {formatStockDelta(quote)}
                      </div>
                    </div>
                  ) : (
                    <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                      --
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={normalizedSymbols.length <= 1}
                    onClick={() => removeSymbol(sym)}
                    aria-label={`Bỏ mã ${sym}`}
                    title={
                      normalizedSymbols.length <= 1
                        ? 'Cần giữ tối thiểu 1 mã'
                        : `Bỏ mã ${sym}`
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors disabled:opacity-30 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {data && (isStale || meta?.warning) ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-amber-900/60 bg-amber-950/40 px-2.5 py-1.5 text-xs text-amber-300">
          <span className="min-w-0 break-words">
            {error ??
              meta?.warning ??
              'Đang hiển thị dữ liệu chứng khoán lưu tạm.'}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="shrink-0 font-medium underline underline-offset-2"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {/* Preset Chips & Add Symbol Form (Hick's Law: collapse overload when 3/3 selected) */}
      {atLimit && !showChangeControls ? (
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
          <span className="text-[11px] text-[var(--text-secondary)]">
            Đang theo dõi đủ {MAX_SYMBOLS}/{MAX_SYMBOLS} mã
          </span>
          <button
            type="button"
            data-testid="stock-toggle-picker-btn"
            onClick={() => setShowChangeControls(true)}
            className="inline-flex min-h-[30px] items-center rounded-md border border-[var(--border-subtle)] bg-white/[0.04] px-2.5 text-[11px] font-medium text-[var(--text-primary)] transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)]"
          >
            Đổi mã ({normalizedSymbols.length}/{MAX_SYMBOLS})
          </button>
        </div>
      ) : (
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>Chọn nhanh (tối đa {MAX_SYMBOLS} mã)</span>
            <div className="flex items-center gap-2">
              <span className="tabular-nums font-medium">
                {normalizedSymbols.length}/{MAX_SYMBOLS} mã
              </span>
              {atLimit ? (
                <button
                  type="button"
                  onClick={() => setShowChangeControls(false)}
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  Thu gọn
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STOCK_PRESETS.map((preset) => {
              const active = normalizedSymbols.includes(preset);
              const disabled = !active && atLimit;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={disabled}
                  onClick={() => togglePreset(preset)}
                  className={`min-h-[30px] rounded border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-white/12 bg-white/[0.04] text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
            <label htmlFor="stock-symbol-input" className="sr-only">
              Thêm mã chứng khoán
            </label>
            <input
              ref={inputRef}
              id="stock-symbol-input"
              type="text"
              value={symbolInput}
              onChange={(event) => {
                setSymbolInput(event.target.value.toUpperCase());
                if (inputError) setInputError(null);
              }}
              placeholder={
                atLimit
                  ? 'Đã đủ 3 mã (xóa bớt để thêm)'
                  : 'VD: ^VNINDEX, FPT, AAPL, NVDA...'
              }
              disabled={atLimit}
              className="min-w-0 flex-1 rounded-md border border-white/12 bg-black/30 px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={atLimit || symbolInput.trim() === ''}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Thêm</span>
            </button>
          </form>

          {inputError ? (
            <p role="alert" className="text-[11px] text-red-400">
              {inputError}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
