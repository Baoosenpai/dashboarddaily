'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Calculator, Check } from 'lucide-react';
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
  const [prevConfig, setPrevConfig] = useState(config);
  const [draftMode, setDraftMode] = useState<'total' | 'meter'>(
    config.inputMode,
  );
  const [draftKwhText, setDraftKwhText] = useState(String(config.kwh));
  const [draftMeterStartText, setDraftMeterStartText] = useState(
    String(config.meterStart),
  );
  const [draftMeterEndText, setDraftMeterEndText] = useState(
    String(config.meterEnd),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [justCalculated, setJustCalculated] = useState(false);

  const kwhInputRef = useRef<HTMLInputElement | null>(null);
  const meterStartRef = useRef<HTMLInputElement | null>(null);
  const meterEndRef = useRef<HTMLInputElement | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  // Sync draft fields when committed config changes externally (e.g. reset / template / import)
  if (
    prevConfig.inputMode !== config.inputMode ||
    prevConfig.kwh !== config.kwh ||
    prevConfig.meterStart !== config.meterStart ||
    prevConfig.meterEnd !== config.meterEnd
  ) {
    setPrevConfig(config);
    setDraftMode(config.inputMode);
    setDraftKwhText(String(config.kwh));
    setDraftMeterStartText(String(config.meterStart));
    setDraftMeterEndText(String(config.meterEnd));
    setValidationError(null);
    if (justCalculated) setJustCalculated(false);
  }

  const effectiveKwh = useMemo(() => {
    if (validationError) {
      return 0;
    }
    if (config.inputMode === 'meter') {
      return config.meterEnd >= config.meterStart
        ? config.meterEnd - config.meterStart
        : 0;
    }
    return config.kwh >= 0 ? config.kwh : 0;
  }, [
    validationError,
    config.inputMode,
    config.kwh,
    config.meterStart,
    config.meterEnd,
  ]);

  const result = useMemo(
    () => calculateEvn5Tier(effectiveKwh, config.vatRate),
    [effectiveKwh, config.vatRate],
  );

  const isDirty = useMemo(() => {
    if (draftMode !== config.inputMode) return true;
    if (draftMode === 'total') {
      return draftKwhText.trim() !== String(config.kwh);
    }
    return (
      draftMeterStartText.trim() !== String(config.meterStart) ||
      draftMeterEndText.trim() !== String(config.meterEnd)
    );
  }, [
    draftMode,
    draftKwhText,
    draftMeterStartText,
    draftMeterEndText,
    config.inputMode,
    config.kwh,
    config.meterStart,
    config.meterEnd,
  ]);

  const triggerConfirmedFeedback = () => {
    if (confirmTimerRef.current !== null) {
      clearTimeout(confirmTimerRef.current);
    }
    setJustCalculated(true);
    confirmTimerRef.current = setTimeout(() => {
      setJustCalculated(false);
      confirmTimerRef.current = null;
    }, 1200);
  };

  const clearConfirmedFeedback = () => {
    if (confirmTimerRef.current !== null) {
      clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
    if (justCalculated) {
      setJustCalculated(false);
    }
  };

  const handleCalculate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    if (draftMode === 'total') {
      const trimmed = draftKwhText.trim();
      const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
        setValidationError('Vui lòng nhập tổng số điện hợp lệ (0–1.000.000 số).');
        clearConfirmedFeedback();
        kwhInputRef.current?.focus();
        return;
      }
      const nextConfig: EvnCalculatorConfig = {
        ...config,
        inputMode: 'total',
        kwh: parsed,
      };
      setPrevConfig(nextConfig);
      onConfigChange(nextConfig);
      triggerConfirmedFeedback();
      return;
    }

    const startTrimmed = draftMeterStartText.trim();
    const endTrimmed = draftMeterEndText.trim();
    const startVal = startTrimmed === '' ? Number.NaN : Number(startTrimmed);
    const endVal = endTrimmed === '' ? Number.NaN : Number(endTrimmed);

    if (!Number.isFinite(startVal) || startVal < 0 || startVal > 10_000_000) {
      setValidationError('Chỉ số cũ không hợp lệ (0–10.000.000 số).');
      clearConfirmedFeedback();
      meterStartRef.current?.focus();
      return;
    }
    if (!Number.isFinite(endVal) || endVal < 0 || endVal > 10_000_000) {
      setValidationError('Chỉ số mới không hợp lệ (0–10.000.000 số).');
      clearConfirmedFeedback();
      meterEndRef.current?.focus();
      return;
    }
    if (endVal < startVal) {
      setValidationError('Chỉ số mới phải lớn hơn hoặc bằng chỉ số cũ.');
      clearConfirmedFeedback();
      meterEndRef.current?.focus();
      return;
    }

    const nextConfig: EvnCalculatorConfig = {
      ...config,
      inputMode: 'meter',
      meterStart: startVal,
      meterEnd: endVal,
    };
    setPrevConfig(nextConfig);
    onConfigChange(nextConfig);
    triggerConfirmedFeedback();
  };

  const kwhInputId = `evn-kwh-${instanceId}`;
  const meterStartId = `evn-start-${instanceId}`;
  const meterEndId = `evn-end-${instanceId}`;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Chế độ nhập điện năng"
          className="inline-flex h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
        >
          <button
            type="button"
            onClick={() => {
              setDraftMode('total');
              setValidationError(null);
              clearConfirmedFeedback();
            }}
            aria-pressed={draftMode === 'total'}
            className={`rounded px-2.5 text-xs font-medium transition-colors active:scale-[0.97] ${
              draftMode === 'total'
                ? 'bg-[var(--bg-surface)] text-white'
                : 'text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white'
            }`}
          >
            Tổng số điện
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftMode('meter');
              setValidationError(null);
              clearConfirmedFeedback();
            }}
            aria-pressed={draftMode === 'meter'}
            className={`rounded px-2.5 text-xs font-medium transition-colors active:scale-[0.97] ${
              draftMode === 'meter'
                ? 'bg-[var(--bg-surface)] text-white'
                : 'text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white'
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
              onClick={() => {
                const nextConfig = { ...config, vatRate: rate };
                setPrevConfig(nextConfig);
                onConfigChange(nextConfig);
              }}
              aria-pressed={config.vatRate === rate}
              className={`tabular-nums rounded px-2 text-xs font-medium transition-colors active:scale-[0.97] ${
                config.vatRate === rate
                  ? 'bg-[var(--bg-surface)] text-white'
                  : 'text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white'
              }`}
            >
              VAT {rate}%
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleCalculate} className="space-y-2">
        {draftMode === 'total' ? (
          <div>
            <label
              htmlFor={kwhInputId}
              className="mb-1 block text-xs font-medium text-zinc-400"
            >
              Tổng số điện (số)
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={kwhInputRef}
                id={kwhInputId}
                type="number"
                min={0}
                max={1_000_000}
                step="any"
                value={draftKwhText}
                onChange={(event) => {
                  setDraftKwhText(event.target.value);
                  if (validationError) setValidationError(null);
                  clearConfirmedFeedback();
                }}
                className="tabular-nums h-8 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm font-medium text-white"
              />
              <button
                type="submit"
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-[transform,background-color,color,opacity] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-90 ${
                  justCalculated
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                }`}
              >
                {justCalculated ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                    <span>Đã tính</span>
                  </>
                ) : (
                  <>
                    <Calculator className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Tính tiền điện</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor={meterStartId}
                  className="mb-1 block text-xs font-medium text-zinc-400"
                >
                  Chỉ số cũ (số)
                </label>
                <input
                  ref={meterStartRef}
                  id={meterStartId}
                  type="number"
                  min={0}
                  max={10_000_000}
                  step="any"
                  value={draftMeterStartText}
                  onChange={(event) => {
                    setDraftMeterStartText(event.target.value);
                    if (validationError) setValidationError(null);
                    clearConfirmedFeedback();
                  }}
                  className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label
                  htmlFor={meterEndId}
                  className="mb-1 block text-xs font-medium text-zinc-400"
                >
                  Chỉ số mới (số)
                </label>
                <input
                  ref={meterEndRef}
                  id={meterEndId}
                  type="number"
                  min={0}
                  max={10_000_000}
                  step="any"
                  value={draftMeterEndText}
                  onChange={(event) => {
                    setDraftMeterEndText(event.target.value);
                    if (validationError) setValidationError(null);
                    clearConfirmedFeedback();
                  }}
                  className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="tabular-nums text-xs text-zinc-400">
                Đã dùng:{' '}
                <span className="font-semibold text-white">
                  {formatNumber(effectiveKwh)} số
                </span>
              </p>
              <button
                type="submit"
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-[transform,background-color,color,opacity] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-90 ${
                  justCalculated
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                }`}
              >
                {justCalculated ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                    <span>Đã tính</span>
                  </>
                ) : (
                  <>
                    <Calculator className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Tính tiền điện</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {validationError ? (
          <p role="alert" className="text-xs text-red-400">
            {validationError}
          </p>
        ) : isDirty ? (
          <p className="text-[11px] text-zinc-400">
            Bấm &ldquo;Tính tiền điện&rdquo; hoặc nhấn Enter để cập nhật kết quả.
          </p>
        ) : null}
      </form>

      <div className="flex items-baseline justify-between gap-3 border-y border-[var(--border-subtle)] py-2.5">
        <div>
          <span className="block text-xs text-zinc-400">
            Tổng thanh toán (gồm VAT {result.vatRate}%)
          </span>
          <span
            data-testid="evn-total-amount"
            className="tabular-nums text-xl font-semibold tracking-tight text-white"
          >
            {formatVnd(result.totalWithVat)}
          </span>
          <span
            data-testid="evn-avg-unit-price"
            className="tabular-nums mt-0.5 block text-[11px] text-zinc-400"
          >
            Giá bình quân:{' '}
            <span className="font-medium text-zinc-200">
              {formatNumber(result.effectiveUnitPrice)} đ/số
            </span>
          </span>
        </div>

        <div className="text-right text-xs text-zinc-400">
          <div className="tabular-nums">
            Tiêu thụ: {formatNumber(result.totalKwh)} số
          </div>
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
          <tr className="border-b border-[var(--border-subtle)] text-[11px] text-zinc-400">
            <th className="py-1 text-left font-medium">Bậc thang</th>
            <th className="py-1 text-right font-medium whitespace-nowrap">Số điện</th>
            <th className="py-1 text-right font-medium whitespace-nowrap">Đơn giá</th>
            <th className="py-1 text-right font-medium whitespace-nowrap">Thành tiền</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {result.tiers.map((tier) => (
            <tr
              key={tier.tier}
              className={
                tier.kwhUsed > 0
                  ? 'text-[var(--text-primary)]'
                  : 'text-zinc-400 opacity-60'
              }
            >
              <td className="py-1.5 pr-2 font-medium">{tier.label}</td>
              <td className="tabular-nums whitespace-nowrap py-1.5 text-right">
                {formatNumber(tier.kwhUsed)} số
              </td>
              <td className="tabular-nums whitespace-nowrap py-1.5 pl-1.5 text-right text-[11px]">
                {formatNumber(tier.unitPrice)} đ/số
              </td>
              <td className="tabular-nums whitespace-nowrap py-1.5 pl-1.5 text-right font-medium">
                {formatVnd(tier.subtotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
