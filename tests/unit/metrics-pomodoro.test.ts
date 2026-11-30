import { describe, expect, it } from 'vitest';
import {
  applyPomodoroFocusToMetrics,
  applyWaterCupVolume,
  computeFocusDeltaForUnit,
  formatRemainingGoalText,
  getTodayVnDate,
  isWaterMetric,
} from '@/lib/domain/metrics';
import { PersonalMetricItemSchema } from '@/lib/schemas/widgets';

describe('Pomodoro Focus -> Deep Work & Water Cup domain helpers', () => {
  it('tương thích ngược PersonalMetricItemSchema khi thiếu cupVolumeMl và kiểm tra cupVolumeMl hợp lệ', () => {
    const legacy = PersonalMetricItemSchema.safeParse({
      id: 'water-ml',
      name: 'Uống nước',
      value: 1000,
      target: 2000,
      unit: 'ml',
      step: 250,
      history: [],
    });
    expect(legacy.success).toBe(true);
    if (legacy.success) {
      expect(legacy.data.cupVolumeMl).toBeUndefined();
    }

    const withCup = PersonalMetricItemSchema.safeParse({
      id: 'water-ml',
      name: 'Uống nước',
      value: 500,
      target: 2000,
      unit: 'ml',
      step: 300,
      cupVolumeMl: 300,
      history: [],
    });
    expect(withCup.success).toBe(true);

    const invalidCup = PersonalMetricItemSchema.safeParse({
      id: 'water-ml',
      name: 'Uống nước',
      value: 500,
      unit: 'ml',
      step: 250,
      cupVolumeMl: -50,
    });
    expect(invalidCup.success).toBe(false);
  });

  it('quy đổi chính xác số phút Focus theo đơn vị giờ và phút', () => {
    expect(computeFocusDeltaForUnit(25, 'giờ')).toBe(0.42);
    expect(computeFocusDeltaForUnit(30, 'giờ')).toBe(0.5);
    expect(computeFocusDeltaForUnit(25, 'phút')).toBe(25);
    expect(computeFocusDeltaForUnit(15, 'min')).toBe(15);
  });

  it('cộng Pomodoro vào chỉ số Deep Work (giờ hoặc phút) và cập nhật lịch sử hôm nay', () => {
    const fixedNow = new Date('2026-11-29T10:00:00+07:00');
    const today = getTodayVnDate(fixedNow);

    const resultHours = applyPomodoroFocusToMetrics(
      [
        {
          id: 'water-ml',
          name: 'Uống nước',
          value: 1500,
          target: 2000,
          unit: 'ml',
          step: 250,
          history: [],
        },
        {
          id: 'deep-work',
          name: 'Deep Work',
          value: 3,
          target: 6,
          unit: 'giờ',
          step: 1,
          history: [{ date: today, value: 3 }],
        },
      ],
      25,
      fixedNow,
    );

    expect(resultHours.updated).toBe(true);
    expect(resultHours.deltaAdded).toBe(0.42);
    expect(resultHours.matchedMetric?.value).toBe(3.42);
    expect(resultHours.matchedMetric?.history).toEqual([
      { date: today, value: 3.42 },
    ]);
    // Không đụng vào chỉ số Uống nước
    expect(resultHours.metrics[0]?.value).toBe(1500);

    const resultMinutes = applyPomodoroFocusToMetrics(
      [
        {
          id: 'custom-focus',
          name: 'Thời gian học sâu',
          value: 20,
          target: 120,
          unit: 'phút',
          step: 25,
          history: [],
        },
      ],
      25,
      fixedNow,
    );

    expect(resultMinutes.updated).toBe(true);
    expect(resultMinutes.deltaAdded).toBe(25);
    expect(resultMinutes.matchedMetric?.value).toBe(45);
    expect(resultMinutes.matchedMetric?.history).toEqual([
      { date: today, value: 45 },
    ]);
  });

  it('gán cupVolumeMl đồng bộ step và tự điền mục tiêu mặc định 2000 ml cho mục Uống nước', () => {
    const item = {
      id: 'water-ml',
      name: 'Uống nước',
      value: 0,
      unit: 'ml',
      step: 250,
      history: [],
    };
    expect(isWaterMetric(item)).toBe(true);

    const updated = applyWaterCupVolume(item, 350);
    expect(updated.cupVolumeMl).toBe(350);
    expect(updated.step).toBe(350);
    expect(updated.target).toBe(2000);
  });

  it('tính chính xác thông báo mục tiêu còn thiếu theo phút/ml và trả về null khi đã đủ >= 100%', () => {
    expect(
      formatRemainingGoalText({
        id: 'water-ml',
        name: 'Uống nước',
        value: 1500,
        target: 2000,
        unit: 'ml',
      }),
    ).toBe('Còn thiếu 500 ml');

    expect(
      formatRemainingGoalText({
        id: 'deep-work',
        name: 'Deep Work',
        value: 1.5,
        target: 3,
        unit: 'tiếng',
      }),
    ).toBe('Còn thiếu 90 phút nữa để đủ mục tiêu hôm nay');

    expect(
      formatRemainingGoalText({
        id: 'study-min',
        name: 'Tự học',
        value: 45,
        target: 90,
        unit: 'phút',
      }),
    ).toBe('Còn thiếu 45 phút nữa để đủ mục tiêu hôm nay');

    expect(
      formatRemainingGoalText({
        id: 'deep-work',
        name: 'Deep Work',
        value: 3,
        target: 3,
        unit: 'giờ',
      }),
    ).toBeNull();
  });
});
