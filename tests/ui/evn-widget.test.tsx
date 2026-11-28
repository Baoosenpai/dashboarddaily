import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EvnCalculationResult, EvnTierRate } from '@/lib/domain/contracts';
import type { EvnCalculatorConfig } from '@/lib/schemas/widgets';

vi.mock('@/lib/domain/evn', () => {
  const EVN_5_TIER_RATES: readonly EvnTierRate[] = [
    { tier: 1, label: 'Bậc 1 (0–100 kWh)', minKwh: 0, maxKwh: 100, limitKwh: 100, unitPrice: 1901 },
    { tier: 2, label: 'Bậc 2 (101–200 kWh)', minKwh: 101, maxKwh: 200, limitKwh: 100, unitPrice: 2289 },
    { tier: 3, label: 'Bậc 3 (201–400 kWh)', minKwh: 201, maxKwh: 400, limitKwh: 200, unitPrice: 2894 },
    { tier: 4, label: 'Bậc 4 (401–700 kWh)', minKwh: 401, maxKwh: 700, limitKwh: 300, unitPrice: 3456 },
    { tier: 5, label: 'Bậc 5 (701+ kWh)', minKwh: 701, maxKwh: null, limitKwh: null, unitPrice: 3844 },
  ];

  function calculateEvn5Tier(kwh: number, vatRate: 8 | 10): EvnCalculationResult {
    const safeKwh = Number.isFinite(kwh) && kwh > 0 ? Math.round(kwh) : 0;
    let remaining = safeKwh;
    const tiers = EVN_5_TIER_RATES.map((rate) => {
      const kwhUsed =
        rate.limitKwh === null ? remaining : Math.min(remaining, rate.limitKwh);
      remaining = Math.max(0, remaining - kwhUsed);
      const subtotal = kwhUsed * rate.unitPrice;
      return {
        tier: rate.tier,
        label: rate.label,
        minKwh: rate.minKwh,
        maxKwh: rate.maxKwh,
        kwhUsed,
        unitPrice: rate.unitPrice,
        subtotal,
      };
    });

    const subtotalBeforeVat = tiers.reduce((sum, t) => sum + t.subtotal, 0);
    const vatAmount = Math.round((subtotalBeforeVat * vatRate) / 100);
    const totalWithVat = subtotalBeforeVat + vatAmount;
    const effectiveUnitPrice =
      safeKwh > 0 ? Math.round(totalWithVat / safeKwh) : 0;

    return {
      totalKwh: safeKwh,
      vatRate,
      tiers,
      subtotalBeforeVat,
      vatAmount,
      totalWithVat,
      effectiveUnitPrice,
    };
  }

  return { EVN_5_TIER_RATES, calculateEvn5Tier };
});

import { EvnCalculatorWidget } from '@/widgets/evn-calculator/EvnCalculatorWidget';

afterEach(() => {
  cleanup();
});

function StatefulEvnHarness({
  initialConfig,
}: {
  initialConfig?: Partial<EvnCalculatorConfig>;
}) {
  const [config, setConfig] = useState<EvnCalculatorConfig>({
    inputMode: 'total',
    kwh: 250,
    meterStart: 0,
    meterEnd: 250,
    vatRate: 8,
    ...initialConfig,
  });

  return (
    <EvnCalculatorWidget
      instanceId="evn-test"
      config={config}
      onConfigChange={setConfig}
    />
  );
}

describe('EvnCalculatorWidget', () => {
  it('tính đúng 250 kWh theo biểu giá 5 bậc 01/11/2026 và cập nhật khi đổi VAT 8% <-> 10%', () => {
    render(<StatefulEvnHarness />);

    // 100*1901 + 100*2289 + 50*2894 = 563.700; VAT 8% = 45.096; Tổng = 608.796 đ
    expect(screen.getByText('608.796 đ')).toBeInTheDocument();
    expect(screen.getByText(/Trước thuế: 563\.700 đ/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'VAT 10%' }));

    // VAT 10% = 56.370; Tổng = 620.070 đ
    expect(screen.getByText('620.070 đ')).toBeInTheDocument();
    expect(screen.getByText(/VAT \(10%\): 56\.370 đ/)).toBeInTheDocument();
  });

  it('cập nhật khi đổi tổng kWh và báo lỗi khi chỉ số công tơ cuối nhỏ hơn đầu', () => {
    render(<StatefulEvnHarness />);

    const kwhInput = screen.getByLabelText(/Sản lượng điện tiêu thụ/i);
    fireEvent.change(kwhInput, { target: { value: '100' } });

    // 100 * 1901 = 190.100; VAT 8% = 15.208; Tổng = 205.308 đ
    expect(screen.getByText('205.308 đ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Chỉ số công tơ' }));

    const startInput = screen.getByLabelText(/Chỉ số đầu/i);
    const endInput = screen.getByLabelText(/Chỉ số cuối/i);

    fireEvent.change(startInput, { target: { value: '1200' } });
    fireEvent.change(endInput, { target: { value: '1150' } });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Chỉ số cuối phải lớn hơn hoặc bằng chỉ số đầu.',
    );
    expect(screen.getByTestId('evn-total-amount')).toHaveTextContent('0 đ');

    fireEvent.change(endInput, { target: { value: '1300' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('evn-total-amount')).toHaveTextContent('205.308 đ');
  });
});
