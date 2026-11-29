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

export const AppearanceAccentColorSchema = z.enum([
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#fb7185',
  '#f4f4f5',
]);
export type AppearanceAccentColor = z.infer<typeof AppearanceAccentColorSchema>;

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
  glassAlpha: z.number().min(0.45).max(0.92).default(0.72),
  glassBlur: z.number().min(8).max(36).default(26),
  accentColor: AppearanceAccentColorSchema.default('#38bdf8'),
  widgetOrder: z.array(z.string().min(1)).default([]),
  hiddenWidgetIds: z.array(z.string().min(1)).default([]),
});
export type DashboardAppearance = z.infer<typeof DashboardAppearanceSchema>;

export const DEFAULT_DASHBOARD_APPEARANCE: DashboardAppearance = {
  bgMode: 'wallpaper',
  customWallpaperDataUrl: null,
  glassAlpha: 0.72,
  glassBlur: 26,
  accentColor: '#38bdf8',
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
