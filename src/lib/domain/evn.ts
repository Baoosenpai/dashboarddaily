import type {
  EvnCalculationResult,
  EvnTierBreakdown,
  EvnTierRate,
} from '@/lib/domain/contracts';

/**
 * Biểu giá bán lẻ điện sinh hoạt 5 bậc theo Quyết định 2892/QĐ-BCT (áp dụng từ 01/11/2026).
 */
export const EVN_5_TIER_RATES: readonly EvnTierRate[] = [
  { tier: 1, label: 'Bậc 1 (0–100 kWh)', minKwh: 0, maxKwh: 100, limitKwh: 100, unitPrice: 1901 },
  { tier: 2, label: 'Bậc 2 (101–200 kWh)', minKwh: 101, maxKwh: 200, limitKwh: 100, unitPrice: 2289 },
  { tier: 3, label: 'Bậc 3 (201–400 kWh)', minKwh: 201, maxKwh: 400, limitKwh: 200, unitPrice: 2894 },
  { tier: 4, label: 'Bậc 4 (401–700 kWh)', minKwh: 401, maxKwh: 700, limitKwh: 300, unitPrice: 3456 },
  { tier: 5, label: 'Bậc 5 (701+ kWh)', minKwh: 701, maxKwh: null, limitKwh: null, unitPrice: 3844 },
];

const KWH_PRECISION_SCALE = 1_000_000;

function roundKwh(value: number): number {
  return Math.round(value * KWH_PRECISION_SCALE) / KWH_PRECISION_SCALE;
}

export function calculateEvn5Tier(
  kwh: number,
  vatRate: 8 | 10,
): EvnCalculationResult {
  const safeKwh = Number.isFinite(kwh) && kwh > 0 ? roundKwh(kwh) : 0;
  let remaining = safeKwh;
  let subtotalBeforeVat = 0;

  const tiers: EvnTierBreakdown[] = EVN_5_TIER_RATES.map((rate) => {
    const kwhUsed =
      remaining <= 0
        ? 0
        : rate.limitKwh === null
          ? remaining
          : Math.min(remaining, rate.limitKwh);

    const roundedKwhUsed = roundKwh(kwhUsed);
    remaining = Math.max(0, roundKwh(remaining - roundedKwhUsed));

    const subtotal = Math.round(roundedKwhUsed * rate.unitPrice);
    subtotalBeforeVat += subtotal;

    return {
      tier: rate.tier,
      label: rate.label,
      minKwh: rate.minKwh,
      maxKwh: rate.maxKwh,
      kwhUsed: roundedKwhUsed,
      unitPrice: rate.unitPrice,
      subtotal,
    };
  });

  // Nhân trước bằng số nguyên để tránh sai số dấu phẩy động (VD: * 0.08)
  const vatAmount = Math.floor((subtotalBeforeVat * vatRate + 50) / 100);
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
