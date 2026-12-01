import { describe, expect, it } from 'vitest';
import {
  MAX_DAILY_HISTORY_DAYS,
  MAX_FREEZES_PER_MONTH,
  build28DayHeatmap,
  computeDailyScorePct,
  computeLastTimeStatus,
  computeStreakStats,
  freezeTodayInConfig,
  normalizePersonalMetricsConfig,
  pruneDailyHistory,
} from '@/lib/personal/metrics';
import {
  PersonalMetricsConfigSchema,
  type DailyMetricsEntry,
} from '@/lib/schemas/widgets';

describe('Personal Metrics domain calculations (score, streak, heatmap, last-time, backward compat)', () => {
  it('tương thích ngược PersonalMetricsConfigSchema với dữ liệu localStorage cũ và cắt tỉa tối đa 30 ngày lịch sử', () => {
    const legacyParsed = PersonalMetricsConfigSchema.safeParse({
      metrics: [
        {
          id: 'water-ml',
          name: 'Uống nước',
          value: 750,
          target: 2000,
          unit: 'ml',
          step: 250,
          history: [],
        },
      ],
    });
    expect(legacyParsed.success).toBe(true);
    if (legacyParsed.success) {
      expect(legacyParsed.data.dailyHistory).toEqual({});
      expect(legacyParsed.data.habits).toHaveLength(3);
      expect(legacyParsed.data.lastTimeItems).toHaveLength(3);
      expect(legacyParsed.data.activeSessionLabel).toBe('');
    }

    const oversized: Record<string, DailyMetricsEntry> = {};
    for (let day = 1; day <= 35; day += 1) {
      const dateKey =
        day <= 30
          ? `2026-11-${String(day).padStart(2, '0')}`
          : `2026-12-${String(day - 30).padStart(2, '0')}`;
      oversized[dateKey] = {
        deepWorkMinutes: 60,
        waterMl: 1000,
        habitsDone: 1,
        habitsTotal: 3,
      };
    }

    const pruned = pruneDailyHistory(oversized);
    const keys = Object.keys(pruned);
    expect(keys).toHaveLength(MAX_DAILY_HISTORY_DAYS);
    expect(keys[0]).toBe('2026-11-06');
    expect(keys[keys.length - 1]).toBe('2026-12-05');
  });

  it('computeDailyScorePct tính đúng các mốc 0%, 50%, 100% và clamp tối đa 100% khi vượt mục tiêu', () => {
    const targets = { deepWorkTargetMinutes: 240, waterTargetMl: 2000 };

    expect(computeDailyScorePct(null, targets)).toBe(0);
    expect(
      computeDailyScorePct(
        { deepWorkMinutes: 0, waterMl: 0, habitsDone: 0, habitsTotal: 3 },
        targets,
      ),
    ).toBe(0);

    expect(
      computeDailyScorePct(
        { deepWorkMinutes: 120, waterMl: 1000, habitsDone: 1, habitsTotal: 2 },
        targets,
      ),
    ).toBe(50);

    expect(
      computeDailyScorePct(
        { deepWorkMinutes: 240, waterMl: 2000, habitsDone: 3, habitsTotal: 3 },
        targets,
      ),
    ).toBe(100);

    // Vượt mục tiêu nhiều lần vẫn phải clamp tại 100%, không bù sang phần khác quá mức
    expect(
      computeDailyScorePct(
        { deepWorkMinutes: 720, waterMl: 8000, habitsDone: 5, habitsTotal: 3 },
        targets,
      ),
    ).toBe(100);
  });

  it('computeStreakStats tính chuỗi liên tiếp, giữ chuỗi khi có ngày frozen: true và chặn vượt quá 2 freeze/tháng', () => {
    const targets = { deepWorkTargetMinutes: 240, waterTargetMl: 2000 };
    const dailyHistory: Record<string, DailyMetricsEntry> = {
      '2026-11-28': {
        deepWorkMinutes: 120,
        waterMl: 1000,
        habitsDone: 1,
        habitsTotal: 3,
      },
      '2026-11-29': {
        deepWorkMinutes: 0,
        waterMl: 0,
        habitsDone: 0,
        habitsTotal: 3,
        frozen: true,
      },
      '2026-11-30': {
        deepWorkMinutes: 180,
        waterMl: 1500,
        habitsDone: 2,
        habitsTotal: 3,
      },
      '2026-12-01': {
        deepWorkMinutes: 240,
        waterMl: 2000,
        habitsDone: 3,
        habitsTotal: 3,
      },
    };

    const stats = computeStreakStats(dailyHistory, '2026-12-01', targets);
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(3);
    expect(stats.freezesUsedThisMonth).toBe(0);
    expect(stats.remainingFreezesThisMonth).toBe(MAX_FREEZES_PER_MONTH);

    // Thử đóng băng 2 lần hợp lệ trong tháng 12 và lần thứ 3 phải bị chặn
    const historyDecFreezes: Record<string, DailyMetricsEntry> = {
      '2026-12-01': { deepWorkMinutes: 120, waterMl: 1000, habitsDone: 1, habitsTotal: 3 },
      '2026-12-02': {
        deepWorkMinutes: 0,
        waterMl: 0,
        habitsDone: 0,
        habitsTotal: 3,
        frozen: true,
      },
      '2026-12-03': { deepWorkMinutes: 120, waterMl: 1000, habitsDone: 1, habitsTotal: 3 },
      '2026-12-04': {
        deepWorkMinutes: 0,
        waterMl: 0,
        habitsDone: 0,
        habitsTotal: 3,
        frozen: true,
      },
      '2026-12-05': {
        deepWorkMinutes: 0,
        waterMl: 0,
        habitsDone: 0,
        habitsTotal: 3,
        frozen: true,
      },
      '2026-12-06': { deepWorkMinutes: 120, waterMl: 1000, habitsDone: 1, habitsTotal: 3 },
    };

    const cappedStats = computeStreakStats(
      historyDecFreezes,
      '2026-12-06',
      targets,
    );
    expect(cappedStats.freezesUsedThisMonth).toBe(2);
    expect(cappedStats.remainingFreezesThisMonth).toBe(0);
    // Ngày 12-05 là freeze thứ 3 nên bị xem là đứt chuỗi -> currentStreak = 1, longestStreak = 2
    expect(cappedStats.currentStreak).toBe(1);
    expect(cappedStats.longestStreak).toBe(2);

    // Helper UI freezeTodayInConfig cũng chặn lượt thứ 3 trong tháng
    const cfgWithTwoFreezes = normalizePersonalMetricsConfig({
      metrics: [],
      dailyHistory: {
        '2026-12-02': { deepWorkMinutes: 0, waterMl: 0, habitsDone: 0, habitsTotal: 3, frozen: true },
        '2026-12-04': { deepWorkMinutes: 0, waterMl: 0, habitsDone: 0, habitsTotal: 3, frozen: true },
      },
    });
    const thirdAttempt = freezeTodayInConfig(cfgWithTwoFreezes, '2026-12-07');
    expect(thirdAttempt.updated).toBe(false);
    expect(thirdAttempt.reason).toBe('limit-reached');
    expect(thirdAttempt.config.dailyHistory['2026-12-07']).toBeUndefined();
  });

  it('build28DayHeatmap trả đúng 28 ngày liên tiếp theo thứ tự và phân mức 0-3 chính xác', () => {
    const targets = { deepWorkTargetMinutes: 240, waterTargetMl: 2000 };
    const dailyHistory: Record<string, DailyMetricsEntry> = {
      '2026-11-28': { deepWorkMinutes: 0, waterMl: 0, habitsDone: 0, habitsTotal: 3 }, // 0% -> 0
      '2026-11-29': { deepWorkMinutes: 60, waterMl: 500, habitsDone: 0, habitsTotal: 3 }, // 17% -> 1
      '2026-11-30': { deepWorkMinutes: 120, waterMl: 1500, habitsDone: 2, habitsTotal: 3 }, // 64% -> 2
      '2026-12-01': { deepWorkMinutes: 240, waterMl: 1800, habitsDone: 3, habitsTotal: 3, frozen: true }, // 97% -> 3
    };

    const cells = build28DayHeatmap(dailyHistory, '2026-12-01', targets);
    expect(cells).toHaveLength(28);
    expect(cells[0]?.dateKey).toBe('2026-11-04');
    expect(cells[27]?.dateKey).toBe('2026-12-01');

    const byDate = new Map(cells.map((cell) => [cell.dateKey, cell]));
    expect(byDate.get('2026-11-28')?.level).toBe(0);
    expect(byDate.get('2026-11-29')?.level).toBe(1);
    expect(byDate.get('2026-11-30')?.level).toBe(2);
    expect(byDate.get('2026-12-01')?.level).toBe(3);
    expect(byDate.get('2026-12-01')?.frozen).toBe(true);
  });

  it('computeLastTimeStatus tính đúng daysAgo và cờ overdue khi daysAgo >= intervalDays', () => {
    const nowMs = Date.parse('2026-12-01T10:00:00.000Z');

    expect(
      computeLastTimeStatus({ intervalDays: 14, lastDoneAt: null }, nowMs),
    ).toEqual({ daysAgo: null, overdue: false });

    expect(
      computeLastTimeStatus(
        { intervalDays: 14, lastDoneAt: '2026-11-26T10:00:00.000Z' },
        nowMs,
      ),
    ).toEqual({ daysAgo: 5, overdue: false });

    expect(
      computeLastTimeStatus(
        { intervalDays: 14, lastDoneAt: '2026-11-17T10:00:00.000Z' },
        nowMs,
      ),
    ).toEqual({ daysAgo: 14, overdue: true });

    expect(
      computeLastTimeStatus(
        { intervalDays: 30, lastDoneAt: '2026-10-20' },
        nowMs,
      ),
    ).toEqual({ daysAgo: 42, overdue: true });
  });
});
