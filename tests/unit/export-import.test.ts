import { describe, expect, it } from 'vitest';
import {
  MAX_DASHBOARD_IMPORT_BYTES,
  parseDashboardImport,
  serializeDashboardExport,
} from '@/lib/domain/export-import';
import {
  DASHBOARD_TEMPLATES,
  createDashboardFromTemplate,
} from '@/lib/domain/templates';
import {
  BreakpointSchema,
  DashboardDocumentSchema,
  MAX_WALLPAPER_STORAGE_CHARS,
  type GridLayoutItem,
} from '@/lib/schemas/dashboard';
import {
  EvnCalculatorConfigSchema,
  ExamCountdownConfigSchema,
  GoldPriceConfigSchema,
  PcPriceTrackerConfigSchema,
  PersonalMetricsConfigSchema,
  PetrolimexConfigSchema,
  StockWatchlistConfigSchema,
  WeatherConfigSchema,
  YoutubeMusicQueueConfigSchema,
  type WidgetType,
} from '@/lib/schemas/widgets';

function validateWidgetConfigStrict(type: WidgetType, config: unknown): boolean {
  switch (type) {
    case 'weather':
      return WeatherConfigSchema.safeParse(config).success;
    case 'gold-price':
      return GoldPriceConfigSchema.safeParse(config).success;
    case 'exam-countdown':
      return ExamCountdownConfigSchema.safeParse(config).success;
    case 'petrolimex':
      return PetrolimexConfigSchema.safeParse(config).success;
    case 'stock-watchlist':
      return StockWatchlistConfigSchema.safeParse(config).success;
    case 'evn-calculator':
      return EvnCalculatorConfigSchema.safeParse(config).success;
    case 'personal-metrics':
      return PersonalMetricsConfigSchema.safeParse(config).success;
    case 'pc-price-tracker':
      return PcPriceTrackerConfigSchema.safeParse(config).success;
    case 'yt-music-queue':
      return YoutubeMusicQueueConfigSchema.safeParse(config).success;
  }
}

function itemsOverlap(a: GridLayoutItem, b: GridLayoutItem): boolean {
  return !(
    a.x + a.w <= b.x ||
    b.x + b.w <= a.x ||
    a.y + a.h <= b.y ||
    b.y + b.h <= a.y
  );
}

describe('Templates & Export/Import validation', () => {
  it('builds valid non-overlapping templates for student-study and it-life across all breakpoints', () => {
    expect(DASHBOARD_TEMPLATES).toHaveLength(2);

    const colsByBreakpoint = {
      lg: 12,
      md: 10,
      sm: 6,
      xs: 4,
      xxs: 2,
    } as const;

    for (const template of DASHBOARD_TEMPLATES) {
      const doc = createDashboardFromTemplate(template.id);
      expect(DashboardDocumentSchema.safeParse(doc).success).toBe(true);

      for (const widget of Object.values(doc.widgets)) {
        expect(validateWidgetConfigStrict(widget.type, widget.config)).toBe(
          true,
        );
      }

      for (const bp of BreakpointSchema.options) {
        const items = doc.layouts[bp];
        expect(items.length).toBe(Object.keys(doc.widgets).length);

        for (let i = 0; i < items.length; i += 1) {
          const itemA = items[i]!;
          expect(itemA.x + itemA.w).toBeLessThanOrEqual(colsByBreakpoint[bp]);
          expect(doc.widgets[itemA.i]).toBeDefined();

          for (let j = i + 1; j < items.length; j += 1) {
            const itemB = items[j]!;
            expect(itemsOverlap(itemA, itemB)).toBe(false);
          }
        }
      }
    }
  });

  it('round-trips DashboardDocument via serializeDashboardExport & parseDashboardImport', () => {
    const original = createDashboardFromTemplate('student-study');
    const serialized = serializeDashboardExport(original);
    const result = parseDashboardImport(serialized, validateWidgetConfigStrict);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.document.id).toBe(original.id);
      expect(Object.keys(result.document.widgets)).toEqual(
        Object.keys(original.widgets),
      );
      expect(result.warnings).toEqual([]);
    }
  });

  it('round-trips a backup with both custom images at the schema limit', () => {
    const original = createDashboardFromTemplate('it-life');
    const prefix = 'data:image/png;base64,';
    const image = prefix + 'A'.repeat(MAX_WALLPAPER_STORAGE_CHARS - prefix.length);
    const document = DashboardDocumentSchema.parse({
      ...original,
      appearance: {
        ...original.appearance,
        customWallpaperDataUrl: image,
        customFrameDataUrl: image,
      },
    });
    const serialized = serializeDashboardExport(document);
    expect(new TextEncoder().encode(serialized).byteLength).toBeGreaterThan(512 * 1024);
    expect(parseDashboardImport(serialized, validateWidgetConfigStrict)).toMatchObject({
      ok: true,
      document,
    });
  });

  it('supports direct DashboardDocument JSON fallback without envelope', () => {
    const doc = createDashboardFromTemplate('it-life');
    const result = parseDashboardImport(
      JSON.stringify(doc),
      validateWidgetConfigStrict,
    );
    expect(result.ok).toBe(true);
  });

  it('rejects oversized files, malformed JSON, wrong schemaVersion, and invalid widget configs', () => {
    const oversized = JSON.stringify({
      schemaVersion: 1,
      padding: 'x'.repeat(MAX_DASHBOARD_IMPORT_BYTES + 100),
    });
    expect(parseDashboardImport(oversized, validateWidgetConfigStrict)).toMatchObject({
      ok: false,
    });

    expect(
      parseDashboardImport('{ invalid json', validateWidgetConfigStrict),
    ).toMatchObject({ ok: false });

    const docV2 = {
      ...createDashboardFromTemplate('student-study'),
      schemaVersion: 2,
    };
    const v2Result = parseDashboardImport(
      JSON.stringify(docV2),
      validateWidgetConfigStrict,
    );
    expect(v2Result.ok).toBe(false);
    if (!v2Result.ok) {
      expect(v2Result.error).toContain('schemaVersion');
    }

    const badWidgetDoc = createDashboardFromTemplate('student-study');
    badWidgetDoc.widgets['w-evn-1']!.config = { kwh: -500, vatRate: 99 };
    const badWidgetRes = parseDashboardImport(
      JSON.stringify(badWidgetDoc),
      validateWidgetConfigStrict,
    );
    expect(badWidgetRes.ok).toBe(false);

    // Rejects stock-watchlist with > 3 symbols
    expect(
      validateWidgetConfigStrict('stock-watchlist', {
        symbols: ['^VNINDEX', 'FPT', 'VCB', 'HPG'],
      }),
    ).toBe(false);
  });

  it('drops dangling layout entries with a warning', () => {
    const doc = createDashboardFromTemplate('student-study');
    doc.layouts.lg.push({ i: 'non-existent-widget', x: 6, y: 4, w: 3, h: 3 });

    const res = parseDashboardImport(
      serializeDashboardExport(doc),
      validateWidgetConfigStrict,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(
        res.document.layouts.lg.some((item) => item.i === 'non-existent-widget'),
      ).toBe(false);
      expect(res.warnings.length).toBeGreaterThan(0);
    }
  });

  it('migrates legacy focusClockStyle values on JSON import (chill/modern/clean -> water, classic -> dark)', () => {
    const cases: Array<[string, 'water' | 'dark' | 'fire']> = [
      ['chill', 'water'],
      ['modern', 'water'],
      ['clean', 'water'],
      ['classic', 'dark'],
      ['water', 'water'],
      ['dark', 'dark'],
      ['fire', 'fire'],
    ];

    for (const [legacyStyle, expectedStyle] of cases) {
      const base = createDashboardFromTemplate('student-study');
      const rawJson = JSON.stringify({
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        app: 'vn-life-dashboard',
        document: {
          ...base,
          appearance: {
            ...base.appearance,
            focusClockStyle: legacyStyle,
          },
        },
      });

      const imported = parseDashboardImport(rawJson, validateWidgetConfigStrict);
      expect(imported.ok).toBe(true);
      if (imported.ok) {
        expect(imported.document.appearance?.focusClockStyle).toBe(expectedStyle);
      }
    }
  });
});
