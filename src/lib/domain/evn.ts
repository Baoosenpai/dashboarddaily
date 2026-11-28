// Pre-worktree bootstrap stub — full implementation in Worktree A (Task A3)
import type { EvnCalculationResult, EvnTierRate } from '@/lib/domain/contracts';

export const EVN_5_TIER_RATES: readonly EvnTierRate[] = [
  { tier: 1, label: 'Bậc 1 (0–100 kWh)', minKwh: 0, maxKwh: 100, limitKwh: 100, unitPrice: 1901 },
  { tier: 2, label: 'Bậc 2 (101–200 kWh)', minKwh: 101, maxKwh: 200, limitKwh: 100, unitPrice: 2289 },
  { tier: 3, label: 'Bậc 3 (201–400 kWh)', minKwh: 201, maxKwh: 400, limitKwh: 200, unitPrice: 2894 },
  { tier: 4, label: 'Bậc 4 (401–700 kWh)', minKwh: 401, maxKwh: 700, limitKwh: 300, unitPrice: 3456 },
  { tier: 5, label: 'Bậc 5 (701+ kWh)', minKwh: 701, maxKwh: null, limitKwh: null, unitPrice: 3844 },
];

export function calculateEvn5Tier(kwh: number, vatRate: 8 | 10): EvnCalculationResult {
  const safeKwh = Number.isFinite(kwh) && kwh > 0 ? kwh : 0;
  return {
    totalKwh: safeKwh,
    vatRate,
    tiers: EVN_5_TIER_RATES.map((rate) => ({
      tier: rate.tier,
      label: rate.label,
      minKwh: rate.minKwh,
      maxKwh: rate.maxKwh,
      kwhUsed: 0,
      unitPrice: rate.unitPrice,
      subtotal: 0,
    })),
    subtotalBeforeVat: 0,
    vatAmount: 0,
    totalWithVat: 0,
    effectiveUnitPrice: 0,
  };
}
