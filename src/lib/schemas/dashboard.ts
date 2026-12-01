import { z } from 'zod';
import { isSafeRasterDataUrl } from '@/lib/security/validators';
import { WidgetTypeSchema } from './widgets';

export const MAX_WALLPAPER_STORAGE_CHARS = 350_000;

export const BreakpointSchema = z.enum(['lg', 'md', 'sm', 'xs', 'xxs']);
export type Breakpoint = z.infer<typeof BreakpointSchema>;

export const GridLayoutItemSchema = z.object({
  i: z.string().min(1),
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1),
  h: z.number().int().min(1),
  minW: z.number().int().min(1).optional(),
  minH: z.number().int().min(1).optional(),
  maxW: z.number().int().min(1).optional(),
  maxH: z.number().int().min(1).optional(),
  static: z.boolean().optional(),
});
export type GridLayoutItem = z.infer<typeof GridLayoutItemSchema>;

export const ResponsiveLayoutsSchema = z.object({
  lg: z.array(GridLayoutItemSchema).default([]),
  md: z.array(GridLayoutItemSchema).default([]),
  sm: z.array(GridLayoutItemSchema).default([]),
  xs: z.array(GridLayoutItemSchema).default([]),
  xxs: z.array(GridLayoutItemSchema).default([]),
});
export type ResponsiveLayouts = z.infer<typeof ResponsiveLayoutsSchema>;

export const AppearanceBgModeSchema = z.enum([
  'wallpaper',
  'acrylic',
  'midnight',
]);
export type AppearanceBgMode = z.infer<typeof AppearanceBgModeSchema>;

export const AppearanceAccentColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Mã màu nhấn phải là hex #RRGGBB hợp lệ.');
export type AppearanceAccentColor = z.infer<typeof AppearanceAccentColorSchema>;

export const HudFrameIdSchema = z.enum([
  'none',
  'cat-bsh',
  'cat-tabby',
  'cat-duo',
  'meo-8-be',
  'onepiece',
  'spiderman',
  'silver-rose',
  'cyber-hud',
  'sakura-dusk',
  'custom',
]);
export type HudFrameId = z.infer<typeof HudFrameIdSchema>;

export const CustomFramePlacementSchema = z.enum([
  'topOverlay',
  'bottomOverlay',
  'fullOverlay',
]);
export type CustomFramePlacement = z.infer<typeof CustomFramePlacementSchema>;

export const AmbientEffectIdSchema = z.enum([
  'none',
  'petals',
  'fireflies',
  'starlight',
  'shimmer',
]);
export type AmbientEffectId = z.infer<typeof AmbientEffectIdSchema>;

export const HudFontPresetSchema = z.enum(['sans', 'mono', 'rounded']);
export type HudFontPreset = z.infer<typeof HudFontPresetSchema>;

export const HudDensitySchema = z.enum(['compact', 'balanced', 'comfortable']);
export type HudDensity = z.infer<typeof HudDensitySchema>;

export function normalizeFocusClockStyle(value: unknown): unknown {
  if (value === 'chill' || value === 'modern' || value === 'clean') {
    return 'water';
  }
  if (value === 'classic') {
    return 'dark';
  }
  return value;
}

export const FocusClockStyleSchema = z.preprocess(
  normalizeFocusClockStyle,
  z.enum(['water', 'dark', 'fire']),
);
export type FocusClockStyle = z.infer<typeof FocusClockStyleSchema>;

export const DashboardAppearanceSchema = z.object({
  bgMode: AppearanceBgModeSchema.default('wallpaper'),
  customWallpaperDataUrl: z
    .string()
    .max(MAX_WALLPAPER_STORAGE_CHARS)
    .refine((val) => isSafeRasterDataUrl(val), {
      message:
        'Ảnh nền phải là Data URL ảnh raster hợp lệ (PNG, JPG, WebP, GIF hoặc AVIF).',
    })
    .nullable()
    .default(null),
  wallpaperScrim: z.number().min(0).max(0.8).default(0.2),
  glassAlpha: z.number().min(0).max(0.92).default(0.45),
  glassBlur: z.number().min(0).max(36).default(8),
  accentColor: AppearanceAccentColorSchema.default('#38bdf8'),
  frameId: HudFrameIdSchema.default('none'),
  customFrameDataUrl: z
    .string()
    .max(MAX_WALLPAPER_STORAGE_CHARS)
    .refine((val) => isSafeRasterDataUrl(val), {
      message:
        'Ảnh khung phải là Data URL ảnh raster hợp lệ (PNG, JPG, WebP, GIF hoặc AVIF).',
    })
    .nullable()
    .default(null),
  customFramePlacement: CustomFramePlacementSchema.default('topOverlay'),
  ambientEffect: AmbientEffectIdSchema.default('none'),
  batterySaver: z.boolean().default(false),
  headerGreeting: z.string().max(48).default(''),
  showHeaderGreeting: z.boolean().default(true),
  fontPreset: HudFontPresetSchema.default('sans'),
  density: HudDensitySchema.default('comfortable'),
  focusClockStyle: FocusClockStyleSchema.default('water'),
  widgetOrder: z.array(z.string().min(1)).default([]),
  hiddenWidgetIds: z.array(z.string().min(1)).default([]),
});
export type DashboardAppearance = z.infer<typeof DashboardAppearanceSchema>;

export const DEFAULT_DASHBOARD_APPEARANCE: DashboardAppearance = {
  bgMode: 'wallpaper',
  customWallpaperDataUrl: null,
  wallpaperScrim: 0.2,
  glassAlpha: 0.45,
  glassBlur: 8,
  accentColor: '#38bdf8',
  frameId: 'none',
  customFrameDataUrl: null,
  customFramePlacement: 'topOverlay',
  ambientEffect: 'none',
  batterySaver: false,
  headerGreeting: '',
  showHeaderGreeting: true,
  fontPreset: 'sans',
  density: 'comfortable',
  focusClockStyle: 'water',
  widgetOrder: [],
  hiddenWidgetIds: [],
};

export const WidgetInstanceSchema = z.object({
  instanceId: z.string().min(1),
  type: WidgetTypeSchema,
  title: z.string().max(80).optional(),
  config: z.record(z.string(), z.unknown()),
});
export type WidgetInstance = z.infer<typeof WidgetInstanceSchema>;

export const DashboardDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  updatedAt: z.string(), // ISO-8601
  hasCompletedOnboarding: z.boolean().optional(),
  layouts: ResponsiveLayoutsSchema,
  widgets: z.record(z.string(), WidgetInstanceSchema),
  appearance: DashboardAppearanceSchema.optional(),
});
export type DashboardDocument = z.infer<typeof DashboardDocumentSchema>;

export const DashboardExportEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  app: z.literal('vn-life-dashboard'),
  document: DashboardDocumentSchema,
});
export type DashboardExportEnvelope = z.infer<typeof DashboardExportEnvelopeSchema>;
