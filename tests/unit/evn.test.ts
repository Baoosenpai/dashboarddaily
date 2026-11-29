import { describe, expect, it } from 'vitest';
import { EVN_5_TIER_RATES, calculateEvn5Tier } from '@/lib/domain/evn';

describe('EVN 5-tier electricity calculator (QĐ 2892/QĐ-BCT - 01/11/2026)', () => {
  it('defines exact 5-tier unit prices with số labels', () => {
    expect(EVN_5_TIER_RATES.map((t) => t.unitPrice)).toEqual([
      1901, 2289, 2894, 3456, 3844,
    ]);
    expect(EVN_5_TIER_RATES.map((t) => t.label)).toEqual([
      'Bậc 1 (0–100 số)',
      'Bậc 2 (101–200 số)',
      'Bậc 3 (201–400 số)',
      'Bậc 4 (401–700 số)',
      'Bậc 5 (701+ số)',
    ]);
  });

  it('returns zero totals for 0, negative, or NaN kWh', () => {
    for (const input of [0, -15, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = calculateEvn5Tier(input, 8);
      expect(result.totalKwh).toBe(0);
      expect(result.subtotalBeforeVat).toBe(0);
      expect(result.vatAmount).toBe(0);
      expect(result.totalWithVat).toBe(0);
      expect(result.effectiveUnitPrice).toBe(0);
      expect(result.tiers.every((t) => t.kwhUsed === 0 && t.subtotal === 0)).toBe(
        true,
      );
    }
  });

  it('calculates exact boundary at 100 kWh with VAT 8% and 10%', () => {
    const res8 = calculateEvn5Tier(100, 8);
    expect(res8.tiers[0]?.kwhUsed).toBe(100);
    expect(res8.tiers[1]?.kwhUsed).toBe(0);
    expect(res8.subtotalBeforeVat).toBe(190_100);
    expect(res8.vatAmount).toBe(15_208);
    expect(res8.totalWithVat).toBe(205_308);
    expect(res8.effectiveUnitPrice).toBe(2053);

    const res10 = calculateEvn5Tier(100, 10);
    expect(res10.subtotalBeforeVat).toBe(190_100);
    expect(res10.vatAmount).toBe(19_010);
    expect(res10.totalWithVat).toBe(209_110);
    expect(res10.effectiveUnitPrice).toBe(2091);
  });

  it('crosses cleanly from tier 1 to tier 2 at 101 kWh', () => {
    const res = calculateEvn5Tier(101, 8);
    expect(res.tiers.map((t) => t.kwhUsed)).toEqual([100, 1, 0, 0, 0]);
    expect(res.subtotalBeforeVat).toBe(190_100 + 2289);
    expect(res.vatAmount).toBe(15_391);
    expect(res.totalWithVat).toBe(192_389 + 15_391);
  });

  it('calculates 250 kWh (default config) without float drift', () => {
    const res = calculateEvn5Tier(250, 8);
    expect(res.tiers.map((t) => t.kwhUsed)).toEqual([100, 100, 50, 0, 0]);
    expect(res.tiers.map((t) => t.subtotal)).toEqual([
      190_100, 228_900, 144_700, 0, 0,
    ]);
    expect(res.subtotalBeforeVat).toBe(563_700);
    expect(res.vatAmount).toBe(45_096);
    expect(res.totalWithVat).toBe(608_796);
  });

  it('calculates tier 3, tier 4, and tier 5 boundaries (400, 700, 701 kWh)', () => {
    const res400 = calculateEvn5Tier(400, 10);
    expect(res400.tiers.map((t) => t.kwhUsed)).toEqual([100, 100, 200, 0, 0]);
    expect(res400.subtotalBeforeVat).toBe(997_800);
    expect(res400.vatAmount).toBe(99_780);
    expect(res400.totalWithVat).toBe(1_097_580);

    const res700 = calculateEvn5Tier(700, 8);
    expect(res700.tiers.map((t) => t.kwhUsed)).toEqual([100, 100, 200, 300, 0]);
    expect(res700.subtotalBeforeVat).toBe(2_034_600);
    expect(res700.vatAmount).toBe(162_768);
    expect(res700.totalWithVat).toBe(2_197_368);

    const res701 = calculateEvn5Tier(701, 8);
    expect(res701.tiers.map((t) => t.kwhUsed)).toEqual([100, 100, 200, 300, 1]);
    expect(res701.subtotalBeforeVat).toBe(2_038_444);
    expect(res701.vatAmount).toBe(163_076);
    expect(res701.totalWithVat).toBe(2_201_520);
  });

  it('handles fractional kWh cleanly without floating-point accumulation error', () => {
    const res = calculateEvn5Tier(100.3, 8);
    expect(res.tiers[0]?.kwhUsed).toBe(100);
    expect(res.tiers[1]?.kwhUsed).toBe(0.3);
    expect(res.subtotalBeforeVat).toBe(190_100 + Math.round(0.3 * 2289));
  });
});
