import { describe, expect, it } from 'vitest';
import {
  getWidgetDefinition,
  validateWidgetConfig,
  WIDGET_REGISTRY,
} from '@/lib/registry/widget-registry';
import { WidgetTypeSchema, type WidgetType } from '@/lib/schemas/widgets';

describe('WIDGET_REGISTRY', () => {
  const expectedTypes: WidgetType[] = [
    'weather',
    'gold-price',
    'exam-countdown',
    'petrolimex',
    'stock-watchlist',
    'evn-calculator',
    'personal-metrics',
    'pc-price-tracker',
    'yt-music-queue',
  ];

  it('đăng ký đủ toàn bộ 9 loại widget khớp với WidgetTypeSchema và hiển thị đầy đủ trong catalog kể cả RAM & Linh kiện', () => {
    expect(Object.keys(WIDGET_REGISTRY).sort()).toEqual([...expectedTypes].sort());
    for (const type of WidgetTypeSchema.options) {
      const def = getWidgetDefinition(type);
      expect(def).toBeDefined();
      expect(def.type).toBe(type);
      expect(def.title.length).toBeGreaterThan(0);
      expect(def.description.length).toBeGreaterThan(0);
      expect(def.defaultSize.w).toBeGreaterThanOrEqual(def.minSize.w);
      expect(def.defaultSize.h).toBeGreaterThanOrEqual(def.minSize.h);
    }
    expect(getWidgetDefinition('pc-price-tracker').hiddenFromCatalog).toBeUndefined();
    expect(getWidgetDefinition('pc-price-tracker').title).toBe('RAM & Linh kiện');
    expect(getWidgetDefinition('stock-watchlist').title).toBe('Chứng khoán');
    expect(getWidgetDefinition('petrolimex').title).toBe('Xăng dầu');
    expect(getWidgetDefinition('evn-calculator').title).toBe('Tiền điện EVN');
    expect(getWidgetDefinition('gold-price').hiddenFromCatalog).toBeUndefined();
    expect(getWidgetDefinition('stock-watchlist').hiddenFromCatalog).toBeUndefined();
  });

  it('mỗi widget đều có defaultConfig vượt qua configSchema.safeParse() và validateWidgetConfig()', () => {
    for (const type of expectedTypes) {
      const def = getWidgetDefinition(type);
      const defaults = def.defaultConfig();
      const parsed = def.configSchema.safeParse(defaults);
      expect(parsed.success).toBe(true);
      expect(validateWidgetConfig(type, defaults)).toBe(true);
    }
  });

  it('từ chối cấu hình không hợp lệ qua validateWidgetConfig()', () => {
    expect(validateWidgetConfig('weather', { cityId: '' })).toBe(false);
    expect(validateWidgetConfig('gold-price', { selectedBrand: 'invalid' })).toBe(false);
    expect(validateWidgetConfig('stock-watchlist', { symbols: [] })).toBe(false);
    expect(
      validateWidgetConfig('stock-watchlist', {
        symbols: ['^VNINDEX', 'FPT', 'VCB', 'HPG'],
      }),
    ).toBe(false);
    expect(validateWidgetConfig('evn-calculator', { kwh: -5, vatRate: 12 })).toBe(false);
    expect(validateWidgetConfig('petrolimex', { region: 3 })).toBe(false);
    expect(validateWidgetConfig('exam-countdown', { exams: 'invalid' })).toBe(false);
    expect(validateWidgetConfig('personal-metrics', { metrics: [{ id: '', name: '' }] })).toBe(false);
    expect(validateWidgetConfig('pc-price-tracker', { items: [{ id: '1', name: 'GPU', url: 'not-a-url' }] })).toBe(false);
    expect(validateWidgetConfig('yt-music-queue', { queue: [{ id: '1', videoId: 'bad', title: 'Test', thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }] })).toBe(false);
  });
});
