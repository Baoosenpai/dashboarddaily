'use client';

import { useCallback, useMemo } from 'react';
import {
  ResponsiveGridLayout,
  useContainerWidth,
  verticalCompactor,
  type Layout,
  type LayoutItem,
  type ResponsiveLayouts as RglResponsiveLayouts,
} from 'react-grid-layout';
import { LayoutGrid, Plus } from 'lucide-react';
import { WidgetShell } from '@/components/grid/WidgetShell';
import { getWidgetDefinition } from '@/lib/registry/widget-registry';
import type {
  Breakpoint,
  DashboardDocument,
  GridLayoutItem,
  ResponsiveLayouts,
} from '@/lib/schemas/dashboard';
import type { WidgetType } from '@/lib/schemas/widgets';

const GRID_BREAKPOINTS: Record<Breakpoint, number> = {
  lg: 1200,
  md: 996,
  sm: 768,
  xs: 480,
  xxs: 0,
};

const GRID_COLS: Record<Breakpoint, number> = {
  lg: 12,
  md: 10,
  sm: 6,
  xs: 4,
  xxs: 2,
};

const BREAKPOINT_KEYS: readonly Breakpoint[] = ['lg', 'md', 'sm', 'xs', 'xxs'];

const REFRESHABLE_TYPES: ReadonlySet<WidgetType> = new Set([
  'weather',
  'petrolimex',
  'pc-price-tracker',
]);

const SETTINGS_TYPES: ReadonlySet<WidgetType> = new Set([
  'weather',
  'petrolimex',
  'exam-countdown',
  'personal-metrics',
  'pc-price-tracker',
]);

function normalizeLayoutItem(item: LayoutItem): GridLayoutItem {
  const normalized: GridLayoutItem = {
    i: item.i,
    x: Math.max(0, Math.round(item.x)),
    y: Math.max(0, Math.round(item.y)),
    w: Math.max(1, Math.round(item.w)),
    h: Math.max(1, Math.round(item.h)),
  };
  if (typeof item.minW === 'number' && item.minW >= 1) {
    normalized.minW = Math.round(item.minW);
  }
  if (typeof item.minH === 'number' && item.minH >= 1) {
    normalized.minH = Math.round(item.minH);
  }
  if (typeof item.maxW === 'number' && item.maxW >= 1) {
    normalized.maxW = Math.round(item.maxW);
  }
  if (typeof item.maxH === 'number' && item.maxH >= 1) {
    normalized.maxH = Math.round(item.maxH);
  }
  if (typeof item.static === 'boolean') {
    normalized.static = item.static;
  }
  return normalized;
}

export interface DashboardGridProps {
  document: DashboardDocument | null;
  isLoading: boolean;
  onLayoutsChange: (nextLayouts: ResponsiveLayouts) => void;
  onConfigChange: (instanceId: string, nextConfig: unknown) => void;
  onResetWidgetConfig: (instanceId: string) => void;
  onRemoveWidget: (instanceId: string) => void;
  onOpenAddWidget: () => void;
  onOpenTemplates: () => void;
}

export function DashboardGrid({
  document,
  isLoading,
  onLayoutsChange,
  onConfigChange,
  onResetWidgetConfig,
  onRemoveWidget,
  onOpenAddWidget,
  onOpenTemplates,
}: DashboardGridProps) {
  const { width, containerRef, mounted } = useContainerWidth({
    measureBeforeMount: true,
    initialWidth: 1200,
  });

  const widgetList = useMemo(
    () => (document ? Object.values(document.widgets) : []),
    [document],
  );

  const rglLayouts = useMemo<RglResponsiveLayouts<Breakpoint>>(() => {
    if (!document) {
      return { lg: [], md: [], sm: [], xs: [], xxs: [] };
    }
    return {
      lg: document.layouts.lg,
      md: document.layouts.md,
      sm: document.layouts.sm,
      xs: document.layouts.xs,
      xxs: document.layouts.xxs,
    };
  }, [document]);

  const handleLayoutChange = useCallback(
    (_currentLayout: Layout, allLayouts: RglResponsiveLayouts<string>) => {
      if (!document) return;
      const next: ResponsiveLayouts = {
        lg: document.layouts.lg,
        md: document.layouts.md,
        sm: document.layouts.sm,
        xs: document.layouts.xs,
        xxs: document.layouts.xxs,
      };
      for (const bp of BREAKPOINT_KEYS) {
        const bpLayout = allLayouts[bp];
        if (bpLayout) {
          next[bp] = bpLayout.map(normalizeLayoutItem);
        }
      }
      onLayoutsChange(next);
    },
    [document, onLayoutsChange],
  );

  return (
    <div ref={containerRef} className="w-full min-w-0">
      {!mounted || isLoading || !document ? (
        <div
          aria-busy="true"
          aria-label="Đang tải lưới dashboard"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2, 3, 4, 5].map((slot) => (
            <div
              key={slot}
              className="h-64 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
            >
              <div className="h-4 w-32 rounded bg-[var(--bg-subtle)]" />
              <div className="mt-4 h-8 w-24 rounded bg-[var(--bg-subtle)]" />
              <div className="mt-4 space-y-2">
                <div className="h-3 w-full rounded bg-[var(--bg-subtle)]" />
                <div className="h-3 w-5/6 rounded bg-[var(--bg-subtle)]" />
              </div>
            </div>
          ))}
        </div>
      ) : widgetList.length === 0 ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <LayoutGrid
            className="h-7 w-7 text-[var(--text-secondary)]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <h2 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
            Chưa có widget nào trên bảng điều khiển
          </h2>
          <p className="mt-1 max-w-md text-sm text-[var(--text-secondary)]">
            Thêm widget bạn quan tâm hoặc áp dụng nhanh một trong hai mẫu có sẵn.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenAddWidget}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3.5 py-2 text-sm font-medium text-white transition-transform active:scale-[0.97]"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              Thêm widget
            </button>
            <button
              type="button"
              onClick={onOpenTemplates}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-transform active:scale-[0.97]"
            >
              Chọn mẫu có sẵn
            </button>
          </div>
        </div>
      ) : (
        <ResponsiveGridLayout
          width={width > 0 ? width : 1200}
          breakpoints={GRID_BREAKPOINTS}
          cols={GRID_COLS}
          layouts={rglLayouts}
          rowHeight={76}
          margin={[16, 16]}
          containerPadding={[0, 0]}
          compactor={verticalCompactor}
          dragConfig={{
            enabled: true,
            handle: '.widget-drag-handle',
            cancel: 'button,input,select,textarea,a,[data-no-drag]',
            bounded: false,
            threshold: 3,
            allowMobileScroll: true,
          }}
          resizeConfig={{
            enabled: true,
            handles: ['se'],
          }}
          onLayoutChange={handleLayoutChange}
        >
          {widgetList.map((instance) => {
            const def = getWidgetDefinition(instance.type);
            const parsed = def.configSchema.safeParse(instance.config);
            const resolvedConfig = parsed.success ? parsed.data : def.defaultConfig();
            const WidgetComponent = def.Component;

            return (
              <div key={instance.instanceId} className="min-w-0">
                <WidgetShell
                  title={instance.title ?? def.title}
                  iconName={def.iconName}
                  supportsRefresh={REFRESHABLE_TYPES.has(instance.type)}
                  supportsSettings={SETTINGS_TYPES.has(instance.type)}
                  onRemove={() => onRemoveWidget(instance.instanceId)}
                  onResetConfig={() => onResetWidgetConfig(instance.instanceId)}
                >
                  <WidgetComponent
                    instanceId={instance.instanceId}
                    config={resolvedConfig}
                    onConfigChange={(next) => onConfigChange(instance.instanceId, next)}
                  />
                </WidgetShell>
              </div>
            );
          })}
        </ResponsiveGridLayout>
      )}
    </div>
  );
}
