import { z } from 'zod';
import { WidgetTypeSchema } from './widgets';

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
  layouts: ResponsiveLayoutsSchema,
  widgets: z.record(z.string(), WidgetInstanceSchema),
});
export type DashboardDocument = z.infer<typeof DashboardDocumentSchema>;

export const DashboardExportEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  app: z.literal('vn-life-dashboard'),
  document: DashboardDocumentSchema,
});
export type DashboardExportEnvelope = z.infer<typeof DashboardExportEnvelopeSchema>;
