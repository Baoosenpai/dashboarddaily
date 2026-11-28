'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronsDownUp,
  ChevronsUpDown,
  Info,
  Minus,
  Plus,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { AccordionWidgetItem } from '@/components/hud/AccordionWidgetItem';
import { CustomizerTray } from '@/components/hud/CustomizerTray';
import { OnboardingPanel } from '@/components/hud/OnboardingPanel';
import { PomodoroBar } from '@/components/hud/PomodoroBar';
import type { DashboardNotice } from '@/hooks/useDashboard';
import {
  getWidgetSummaryText,
  type LiveSummaryTelemetry,
} from '@/lib/hud/summaries';
import { getWidgetDefinition } from '@/lib/registry/widget-registry';
import type {
  AppearanceAccentColor,
  AppearanceBgMode,
  DashboardAppearance,
  DashboardDocument,
  WidgetInstance,
} from '@/lib/schemas/dashboard';
import type { WidgetType } from '@/lib/schemas/widgets';

const REFRESHABLE_TYPES: ReadonlySet<WidgetType> = new Set([
  'weather',
  'gold-price',
  'petrolimex',
  'stock-watchlist',
  'pc-price-tracker',
]);

const SETTINGS_TYPES: ReadonlySet<WidgetType> = new Set([
  'weather',
  'petrolimex',
  'exam-countdown',
  'personal-metrics',
  'pc-price-tracker',
]);

function formatVnHeaderParts(nowMs: number | null): {
  time: string;
  date: string;
} {
  if (nowMs === null) {
    return { time: '--:--', date: '--/--' };
  }
  const dateObj = new Date(nowMs);
  const time = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(dateObj);
  const date = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(dateObj);
  return { time, date };
}

export interface CornerHudPanelProps {
  open: boolean;
  document: DashboardDocument | null;
  appearance: DashboardAppearance;
  hasCustomWallpaper: boolean;
  isLoading: boolean;
  notice: DashboardNotice | null;
  telemetry: LiveSummaryTelemetry;
  pomodoro: {
    formattedTime: string;
    durationMinutes: number;
    isRunning: boolean;
    progressRatio: number;
    showProgress: boolean;
    canDecrease: boolean;
    canIncrease: boolean;
    onDecrease: () => void;
    onIncrease: () => void;
    onToggleRun: () => void;
    onReset: () => void;
  };
  onCollapseToPill: () => void;
  onDismissNotice: () => void;
  onUndoLastAction: () => void;
  onConfigChange: (instanceId: string, nextConfig: unknown) => void;
  onResetWidgetConfig: (instanceId: string) => void;
  onRemoveWidget: (instanceId: string) => void;
  onBgModeChange: (mode: AppearanceBgMode) => void;
  onUploadWallpaper: (file: File) => void;
  onClearWallpaper: () => void;
  onGlassAlphaChange: (alpha: number) => void;
  onGlassBlurChange: (blur: number) => void;
  onAccentChange: (accent: AppearanceAccentColor) => void;
  onMoveWidget: (instanceId: string, direction: 'up' | 'down') => void;
  onToggleVisibility: (instanceId: string) => void;
  onCompleteOnboarding: (selectedTypes: WidgetType[]) => void;
  onOpenAddWidget: () => void;
  onOpenTemplates: () => void;
  onOpenExportImport: () => void;
}

export function CornerHudPanel({
  open,
  document,
  appearance,
  hasCustomWallpaper,
  isLoading,
  notice,
  telemetry,
  pomodoro,
  onCollapseToPill,
  onDismissNotice,
  onUndoLastAction,
  onConfigChange,
  onResetWidgetConfig,
  onRemoveWidget,
  onBgModeChange,
  onUploadWallpaper,
  onClearWallpaper,
  onGlassAlphaChange,
  onGlassBlurChange,
  onAccentChange,
  onMoveWidget,
  onToggleVisibility,
  onCompleteOnboarding,
  onOpenAddWidget,
  onOpenTemplates,
  onOpenExportImport,
}: CornerHudPanelProps) {
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [headerNowMs, setHeaderNowMs] = useState<number | null>(null);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      setHeaderNowMs(Date.now());
    }, 0);
    const timer = setInterval(() => {
      setHeaderNowMs(Date.now());
    }, 30_000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, []);

  const visibleWidgets = useMemo<WidgetInstance[]>(() => {
    if (!document) return [];
    const hiddenSet = new Set(appearance.hiddenWidgetIds);
    const ordered: WidgetInstance[] = [];
    for (const id of appearance.widgetOrder) {
      if (hiddenSet.has(id)) continue;
      const widget = document.widgets[id];
      if (widget) {
        ordered.push(widget);
      }
    }
    return ordered;
  }, [document, appearance.widgetOrder, appearance.hiddenWidgetIds]);

  const allExpanded =
    visibleWidgets.length > 0 &&
    visibleWidgets.every((item) => Boolean(expandedMap[item.instanceId]));

  const handleToggleAll = () => {
    if (visibleWidgets.length === 0) return;
    const nextState = !allExpanded;
    const nextMap: Record<string, boolean> = {};
    for (const item of visibleWidgets) {
      nextMap[item.instanceId] = nextState;
    }
    setExpandedMap(nextMap);
  };

  const handleToggleItem = (instanceId: string) => {
    setExpandedMap((prev) => ({
      ...prev,
      [instanceId]: !prev[instanceId],
    }));
  };

  const totalWidgetCount = document ? Object.keys(document.widgets).length : 0;
  const isOnboarding = Boolean(
    document && document.hasCompletedOnboarding === false,
  );
  const headerParts = formatVnHeaderParts(headerNowMs);

  return (
    <aside
      id="corner-hud-panel"
      data-testid="corner-hud-panel"
      aria-label="Bảng điều khiển Corner HUD"
      aria-hidden={!open}
      inert={!open ? true : undefined}
      className={`glass-panel hud-motion fixed right-3 bottom-[60px] z-40 flex max-h-[calc(100dvh-80px)] w-[calc(100vw-24px)] origin-bottom-right flex-col overflow-hidden rounded-2xl transition-[opacity,transform] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] sm:right-5 sm:bottom-[64px] sm:w-[432px] ${
        open
          ? 'translate-y-0 scale-100 opacity-100'
          : 'pointer-events-none translate-y-3 scale-[0.98] opacity-0'
      }`}
    >
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/12 px-3.5 py-2.5">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1
            data-testid="hud-header-clock"
            className="tabular-nums text-lg font-bold tracking-tight text-white leading-none"
          >
            {headerParts.time}
          </h1>
          <span
            data-testid="hud-header-date"
            className="truncate text-xs text-zinc-400"
          >
            {headerParts.date}
          </span>
          <span
            data-testid="active-widget-count"
            className="tabular-nums shrink-0 self-center rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-zinc-400"
          >
            {isOnboarding ? 'Thiết lập' : `${visibleWidgets.length} bật`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!isOnboarding ? (
            <>
              <button
                type="button"
                aria-expanded={customizerOpen}
                onClick={() => setCustomizerOpen((prev) => !prev)}
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-[transform,background-color,border-color,color] duration-[150ms] active:scale-[0.97] ${
                  customizerOpen
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-white'
                    : 'border-white/12 bg-white/[0.04] text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.08] [@media(hover:hover)_and_(pointer:fine)]:hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Tùy biến</span>
              </button>

              <button
                type="button"
                disabled={visibleWidgets.length === 0}
                onClick={handleToggleAll}
                aria-expanded={allExpanded}
                aria-label={allExpanded ? 'Thu gọn tất cả thẻ' : 'Mở tất cả thẻ'}
                title={allExpanded ? 'Thu gọn tất cả thẻ' : 'Mở tất cả thẻ'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/12 bg-white/[0.04] text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-40 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.08] [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
              >
                {allExpanded ? (
                  <ChevronsDownUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                ) : (
                  <ChevronsUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                )}
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={onCollapseToPill}
            aria-label="Thu gọn về Mini Pill"
            title="Thu gọn về Mini Pill (Alt + D)"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/12 bg-white/[0.04] text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.08] [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* Notice Banner */}
      {notice ? (
        <div
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`flex shrink-0 items-center justify-between gap-2 border-b px-3.5 py-2 text-xs ${
            notice.tone === 'error'
              ? 'border-red-900/60 bg-red-950/50 text-red-200'
              : notice.tone === 'warning'
                ? 'border-amber-900/60 bg-amber-950/50 text-amber-200'
                : 'border-white/10 bg-white/[0.04] text-[#fafafa]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {notice.tone === 'warning' || notice.tone === 'error' ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            ) : (
              <Info
                className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                strokeWidth={1.5}
              />
            )}
            <span className="truncate">{notice.message}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {notice.canUndo ? (
              <button
                type="button"
                onClick={onUndoLastAction}
                className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/10 px-1.5 py-0.5 text-[11px] font-medium text-[#fafafa]"
              >
                <Undo2 className="h-3 w-3" strokeWidth={1.5} />
                <span>Hoàn tác</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="Đóng thông báo"
              className="inline-flex h-5 w-5 items-center justify-center rounded opacity-75 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      ) : null}

      {/* Scrollable Body: Onboarding OR Customizer + Accordion Stack */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {!isOnboarding && customizerOpen && document ? (
          <CustomizerTray
            appearance={appearance}
            widgets={document.widgets}
            hasCustomWallpaper={hasCustomWallpaper}
            onBgModeChange={onBgModeChange}
            onUploadWallpaper={onUploadWallpaper}
            onClearWallpaper={onClearWallpaper}
            onGlassAlphaChange={onGlassAlphaChange}
            onGlassBlurChange={onGlassBlurChange}
            onAccentChange={onAccentChange}
            onMoveWidget={onMoveWidget}
            onToggleVisibility={onToggleVisibility}
            onOpenAddWidget={onOpenAddWidget}
            onOpenTemplates={onOpenTemplates}
            onOpenExportImport={onOpenExportImport}
          />
        ) : null}

        {isLoading || !document ? (
          <div
            aria-busy="true"
            aria-label="Đang tải widget"
            className="divide-y divide-white/10"
          >
            {[0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="flex items-center justify-between px-3.5 py-3"
              >
                <div className="h-3.5 w-32 rounded bg-white/10" />
                <div className="h-3.5 w-16 rounded bg-white/10" />
              </div>
            ))}
          </div>
        ) : isOnboarding ? (
          <OnboardingPanel onCompleteOnboarding={onCompleteOnboarding} />
        ) : visibleWidgets.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-10 text-center">
            <p className="text-xs text-[var(--text-secondary)]">
              {totalWidgetCount > 0
                ? 'Tất cả widget hiện đang được ẩn trong mục Tùy biến.'
                : 'Chưa có widget nào trên Corner HUD.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {totalWidgetCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(true)}
                  className="inline-flex h-7 items-center rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-xs font-medium text-[#fafafa]"
                >
                  Mở Tùy biến
                </button>
              ) : null}
              <button
                type="button"
                onClick={onOpenAddWidget}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Thêm widget</span>
              </button>
            </div>
          </div>
        ) : (
          <div aria-label="Danh sách widget">
            {visibleWidgets.map((instance) => {
              const def = getWidgetDefinition(instance.type);
              const parsed = def.configSchema.safeParse(instance.config);
              const resolvedConfig = parsed.success
                ? parsed.data
                : def.defaultConfig();
              const WidgetComponent = def.Component;
              const summaryText = getWidgetSummaryText(instance, telemetry);

              return (
                <AccordionWidgetItem
                  key={instance.instanceId}
                  instanceId={instance.instanceId}
                  title={instance.title ?? def.title}
                  iconName={def.iconName}
                  summaryText={summaryText}
                  isExpanded={Boolean(expandedMap[instance.instanceId])}
                  supportsRefresh={REFRESHABLE_TYPES.has(instance.type)}
                  supportsSettings={SETTINGS_TYPES.has(instance.type)}
                  onToggleExpand={() => handleToggleItem(instance.instanceId)}
                  onRemove={() => onRemoveWidget(instance.instanceId)}
                  onResetConfig={() => onResetWidgetConfig(instance.instanceId)}
                >
                  <WidgetComponent
                    instanceId={instance.instanceId}
                    config={resolvedConfig}
                    onConfigChange={(next) =>
                      onConfigChange(instance.instanceId, next)
                    }
                  />
                </AccordionWidgetItem>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Pomodoro Focus Bar */}
      <PomodoroBar
        formattedTime={pomodoro.formattedTime}
        durationMinutes={pomodoro.durationMinutes}
        isRunning={pomodoro.isRunning}
        progressRatio={pomodoro.progressRatio}
        showProgress={pomodoro.showProgress}
        canDecrease={pomodoro.canDecrease}
        canIncrease={pomodoro.canIncrease}
        onDecrease={pomodoro.onDecrease}
        onIncrease={pomodoro.onIncrease}
        onToggleRun={pomodoro.onToggleRun}
        onReset={pomodoro.onReset}
      />
    </aside>
  );
}
