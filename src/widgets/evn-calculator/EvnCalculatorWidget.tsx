'use client';

import { useMemo } from 'react';
import { calculateEvn5Tier } from '@/lib/domain/evn';
import type { WidgetComponentProps } from '@/lib/registry/types';
import type { EvnCalculatorConfig } from '@/lib/schemas/widgets';

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

function formatNumber(num: number): string {
  return new Intl.NumberFormat('vi-VN').format(num);
}

export function EvnCalculatorWidget({
  instanceId,
  config,
  onConfigChange,
}: WidgetComponentProps<EvnCalculatorConfig>) {
  const meterError =
    config.inputMode === 'meter' && config.meterEnd < config.meterStart
      ? 'Chỉ số cuối phải lớn hơn hoặc bằng chỉ số đầu.'
      : null;

  const effectiveKwh = useMemo(() => {
    if (config.inputMode === 'meter') {
      return config.meterEnd >= config.meterStart
        ? config.meterEnd - config.meterStart
        : 0;
    }
    return config.kwh >= 0 ? config.kwh : 0;
  }, [config.inputMode, config.kwh, config.meterStart, config.meterEnd]);

  const result = useMemo(
    () => calculateEvn5Tier(effectiveKwh, config.vatRate),
    [effectiveKwh, config.vatRate],
  );

  const kwhInputId = `evn-kwh-${instanceId}`;
  const meterStartId = `evn-start-${instanceId}`;
  const meterEndId = `evn-end-${instanceId}`;

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Chế độ nhập điện năng"
          className="inline-flex h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
        >
          <button
            type="button"
            onClick={() => onConfigChange({ ...config, inputMode: 'total' })}
            aria-pressed={config.inputMode === 'total'}
            className={`rounded px-2.5 text-xs font-medium ${
              config.inputMode === 'total'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Tổng kWh
          </button>
          <button
            type="button"
            onClick={() => onConfigChange({ ...config, inputMode: 'meter' })}
            aria-pressed={config.inputMode === 'meter'}
            className={`rounded px-2.5 text-xs font-medium ${
              config.inputMode === 'meter'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Chỉ số công tơ
          </button>
        </div>

        <div
          role="group"
          aria-label="Thuế suất VAT"
          className="inline-flex h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
        >
          {([8, 10] as const).map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => onConfigChange({ ...config, vatRate: rate })}
              aria-pressed={config.vatRate === rate}
              className={`tabular-nums rounded px-2 text-xs font-medium ${
                config.vatRate === rate
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              VAT {rate}%
            </button>
          ))}
        </div>
      </div>

      {config.inputMode === 'total' ? (
        <div>
          <label
            htmlFor={kwhInputId}
            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Sản lượng điện tiêu thụ (kWh)
          </label>
          <input
            id={kwhInputId}
            type="number"
            min={0}
            max={1_000_000}
            step={1}
            value={config.kwh}
            onChange={(event) => {
              const val = Number(event.target.value);
              onConfigChange({
                ...config,
                kwh: Number.isFinite(val) && val >= 0 ? Math.min(val, 1_000_000) : 0,
              });
            }}
            className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm font-medium text-[var(--text-primary)]"
          />
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor={meterStartId}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Chỉ số đầu (kWh)
              </label>
              <input
                id={meterStartId}
                type="number"
                min={0}
                max={10_000_000}
                value={config.meterStart}
                onChange={(event) => {
                  const val = Number(event.target.value);
                  onConfigChange({
                    ...config,
                    meterStart:
                      Number.isFinite(val) && val >= 0 ? Math.min(val, 10_000_000) : 0,
                  });
                }}
                className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={meterEndId}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Chỉ số cuối (kWh)
              </label>
              <input
                id={meterEndId}
                type="number"
                min={0}
                max={10_000_000}
                value={config.meterEnd}
                onChange={(event) => {
                  const val = Number(event.target.value);
                  onConfigChange({
                    ...config,
                    meterEnd:
                      Number.isFinite(val) && val >= 0 ? Math.min(val, 10_000_000) : 0,
                  });
                }}
                className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          {meterError ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {meterError}
            </p>
          ) : (
            <p className="tabular-nums text-xs text-[var(--text-secondary)]">
              Sản lượng tính toán: <span className="font-semibold text-[var(--text-primary)]">{formatNumber(effectiveKwh)} kWh</span>
            </p>
          )}
        </div>
      )}

      <div className="flex items-baseline justify-between gap-3 border-y border-[var(--border-subtle)] py-2.5">
        <div>
          <span className="block text-xs text-[var(--text-secondary)]">
            Tổng thanh toán (gồm VAT {result.vatRate}%)
          </span>
          <span
            data-testid="evn-total-amount"
            className="tabular-nums text-xl font-semibold tracking-tight text-[var(--text-primary)]"
          >
            {formatVnd(result.totalWithVat)}
          </span>
        </div>

        <div className="text-right text-xs text-[var(--text-secondary)]">
          <div className="tabular-nums">
            Trước thuế: {formatVnd(result.subtotalBeforeVat)}
          </div>
          <div className="tabular-nums">
            VAT ({result.vatRate}%): {formatVnd(result.vatAmount)}
          </div>
        </div>
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
            <th className="py-1 text-left font-medium">Bậc thang</th>
            <th className="py-1 text-right font-medium">kWh</th>
            <th className="hidden py-1 text-right font-medium @xs:table-cell">Đơn giá</th>
            <th className="py-1 text-right font-medium">Thành tiền</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {result.tiers.map((tier) => (
            <tr
              key={tier.tier}
              className={
                tier.kwhUsed > 0
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] opacity-60'
              }
            >
              <td className="py-1.5 pr-2 font-medium">{tier.label}</td>
              <td className="tabular-nums py-1.5 text-right">
                {formatNumber(tier.kwhUsed)}
              </td>
              <td className="tabular-nums hidden py-1.5 text-right @xs:table-cell">
                {formatNumber(tier.unitPrice)}
              </td>
              <td className="tabular-nums py-1.5 text-right font-medium">
                {formatVnd(tier.subtotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
