'use client';

import type { ImportSaveResult } from '@/lib/domain/contracts';
import dynamic from 'next/dynamic';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronsDownUp,
  ChevronsUpDown,
  Info,
  Minus,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { AccordionWidgetItem } from '@/components/hud/AccordionWidgetItem';
import {
  FocusOverlay,
  type FocusOverlayDeepWorkStatus,
} from '@/components/hud/FocusOverlay';
import { PanelBackdrop } from '@/components/hud/PanelBackdrop';
import { PomodoroBar } from '@/components/hud/PomodoroBar';
import { AmbientEffectLayer } from '@/components/hud/effects/AmbientEffectLayer';
import { HudFrameOverlay } from '@/components/hud/frames/HudFrameOverlay';
import { useDocumentVisible } from '@/hooks/useDocumentVisible';
import type { DashboardNotice } from '@/hooks/useDashboard';
import {
  getPersonalMetricsHudSummary,
  getWidgetSummaryText,
  type LiveSummaryTelemetry,
} from '@/lib/hud/summaries';
import { getWidgetDefinition } from '@/lib/registry/widget-registry';
import type { HudFocusSyncBridge } from '@/lib/registry/types';
import { PersonalMetricsRingsSummary } from '@/widgets/personal-metrics/PersonalMetricsWidget';
import type {
  AmbientEffectId,
  AppearanceAccentColor,
  AppearanceBgMode,
  CustomFramePlacement,
  DashboardAppearance,
  DashboardDocument,
  FocusClockStyle,
  HudDensity,
  HudFontPreset,
  HudFrameId,
  WidgetInstance,
} from '@/lib/schemas/dashboard';
import type { WidgetType } from '@/lib/schemas/widgets';

import type { SettingsTabId } from '@/components/hud/SettingsView';

const SettingsView = dynamic(
  () =>
    import('@/components/hud/SettingsView').then((mod) => mod.SettingsView),
  { ssr: false },
);

const OnboardingPanel = dynamic(
  () =>
    import('@/components/hud/OnboardingPanel').then(
      (mod) => mod.OnboardingPanel,
    ),
  { ssr: false },
);

const REFRESHABLE_TYPES: ReadonlySet<WidgetType> = new Set([
  'weather',
  'gold-price',
  'petrolimex',
  'stock-watchlist',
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

const DISTRACTION_WIDGET_TYPES = new Set<string>([
  'gold-price',
  'petrolimex',
  'stock-watchlist',
]);

function ExpandedWidgetBody({
  instance,
  onConfigChange,
  focusSync,
  onNotify,
}: {
  instance: WidgetInstance;
  onConfigChange: (instanceId: string, nextConfig: unknown) => void;
  focusSync?: HudFocusSyncBridge;
  onNotify?: (message: string) => void;
}) {
  const def = getWidgetDefinition(instance.type);
  const parsed = useMemo(
    () => def.configSchema.safeParse(instance.config),
    [def, instance.config],
  );
  const resolvedConfig = useMemo(
    () => (parsed.success ? parsed.data : def.defaultConfig()),
    [parsed, def],
  );
  const handleWidgetConfigChange = useCallback(
    (next: unknown) => onConfigChange(instance.instanceId, next),
    [onConfigChange, instance.instanceId],
  );

  const WidgetComponent = def.Component;

  return (
    <WidgetComponent
      instanceId={instance.instanceId}
      config={resolvedConfig}
      isExpanded={true}
      onConfigChange={handleWidgetConfigChange}
      focusSync={focusSync}
      onNotify={onNotify}
    />
  );
}

interface MemoizedWidgetRowProps {
  instance: WidgetInstance;
  summaryText: string;
  metricsNowMs?: number | null;
  isExpanded: boolean;
  density: HudDensity;
  focusSync?: HudFocusSyncBridge;
  onNotify?: (message: string) => void;
  onToggleExpand: (instanceId: string) => void;
  onHideWidget: (instanceId: string) => void;
  onResetConfig: (instanceId: string) => void;
  onConfigChange: (instanceId: string, nextConfig: unknown) => void;
}

const MemoizedWidgetRow = memo(function MemoizedWidgetRow({
  instance,
  summaryText,
  metricsNowMs,
  isExpanded,
  density,
  focusSync,
  onNotify,
  onToggleExpand,
  onHideWidget,
  onResetConfig,
  onConfigChange,
}: MemoizedWidgetRowProps) {
  const def = getWidgetDefinition(instance.type);
  const livePomodoroSummary =
    instance.type === 'personal-metrics' && Boolean(focusSync?.isRunning);
  const metricsSummary = useMemo(
    () =>
      instance.type === 'personal-metrics'
        ? getPersonalMetricsHudSummary(
            instance.config,
            metricsNowMs !== null && metricsNowMs !== undefined
              ? new Date(metricsNowMs)
              : new Date(),
          )
        : null,
    [instance.type, instance.config, metricsNowMs],
  );

  return (
    <AccordionWidgetItem
      instanceId={instance.instanceId}
      title={instance.title ?? def.title}
      iconName={def.iconName}
      summaryText={summaryText}
      summaryVisual={
        metricsSummary ? (
          <PersonalMetricsRingsSummary summary={metricsSummary} />
        ) : undefined
      }
      livePomodoroSummary={livePomodoroSummary}
      isExpanded={isExpanded}
      density={density}
      supportsRefresh={REFRESHABLE_TYPES.has(instance.type)}
      supportsSettings={true}
      onToggleExpand={onToggleExpand}
      onHide={onHideWidget}
      onResetConfig={onResetConfig}
    >
      {isExpanded ? (
        <ExpandedWidgetBody
          instance={instance}
          onConfigChange={onConfigChange}
          focusSync={focusSync}
          onNotify={onNotify}
        />
      ) : null}
    </AccordionWidgetItem>
  );
});

export interface CornerHudPanelProps {
  mode?: 'standalone' | 'embed';
  open: boolean;
  document: DashboardDocument | null;
  appearance: DashboardAppearance;
  wallpaperUrl: string | null;
  hasCustomWallpaper: boolean;
  isLoading: boolean;
  notice: DashboardNotice | null;
  telemetry: LiveSummaryTelemetry;
  focusOverlayPhase?: 'closed' | 'open' | 'closing';
  deepWorkStatus?: FocusOverlayDeepWorkStatus | null;
  focusSessionLabel?: string;
  onFocusSessionLabelChange?: (label: string) => void;
  pomodoro: {
    formattedTime?: string;
    secondsLeft?: number;
    durationMinutes: number;
    isRunning: boolean;
    sessionsCompletedToday?: number;
    progressRatio?: number;
    showProgress: boolean;
    canDecrease: boolean;
    canIncrease: boolean;
    onDecrease: () => void;
    onIncrease: () => void;
    onToggleRun: () => void;
    onToggleFromOverlay?: () => void;
    onStartFocus: () => void;
    onReset: () => void;
  };
  onExitFocusOverlay?: () => void;
  onFocusClockStyleChange?: (style: FocusClockStyle) => void;
  onCollapseToPill: () => void;
  onNotify?: (message: string) => void;
  onDismissNotice: () => void;
  onUndoLastAction: () => void;
  onConfigChange: (instanceId: string, nextConfig: unknown) => void;
  onResetWidgetConfig: (instanceId: string) => void;
  onHideWidget: (instanceId: string) => void;
  isModalBlocking?: boolean;
  onBgModeChange: (mode: AppearanceBgMode) => void;
  onUploadWallpaper: (file: File) => void;
  onClearWallpaper: () => void;
  onWallpaperScrimChange: (scrim: number) => void;
  onGlassAlphaChange: (alpha: number) => void;
  onGlassBlurChange: (blur: number) => void;
  onAccentChange: (accent: AppearanceAccentColor) => void;
  onFrameChange: (frameId: HudFrameId) => void;
  onUploadCustomFrame: (file: File) => void;
  onCustomFramePlacementChange: (placement: CustomFramePlacement) => void;
  onClearCustomFrame: () => void;
  onAmbientEffectChange: (effect: AmbientEffectId) => void;
  onBatterySaverChange: (enabled: boolean) => void;
  onHeaderGreetingChange: (greeting: string) => void;
  onShowHeaderGreetingChange: (show: boolean) => void;
  onFontPresetChange: (fontPreset: HudFontPreset) => void;
  onDensityChange: (density: HudDensity) => void;
  onMoveWidget: (instanceId: string, direction: 'up' | 'down') => void;
  onToggleVisibility: (instanceId: string) => void;
  onEnableCatalogWidget: (type: WidgetType) => void;
  onCompleteOnboarding: (selectedTypes: WidgetType[]) => void;
  onImportDocument: (doc: DashboardDocument) => Promise<ImportSaveResult>;
  onReopenOnboarding: () => void;
  onResetToDefault: () => Promise<void> | void;
}

export const CornerHudPanel = memo(function CornerHudPanel({
  mode = 'standalone',
  open,
  document,
  appearance,
  wallpaperUrl,
  hasCustomWallpaper,
  isLoading,
  notice,
  telemetry,
  focusOverlayPhase = 'closed',
  deepWorkStatus = null,
  focusSessionLabel = '',
  onFocusSessionLabelChange,
  pomodoro,
  onExitFocusOverlay,
  onFocusClockStyleChange,
  onCollapseToPill,
  onNotify,
  onDismissNotice,
  onUndoLastAction,
  onConfigChange,
  onResetWidgetConfig,
  onHideWidget,
  isModalBlocking = false,
  onBgModeChange,
  onUploadWallpaper,
  onClearWallpaper,
  onWallpaperScrimChange,
  onGlassAlphaChange,
  onGlassBlurChange,
  onAccentChange,
  onFrameChange,
  onUploadCustomFrame,
  onCustomFramePlacementChange,
  onClearCustomFrame,
  onAmbientEffectChange,
  onBatterySaverChange,
  onHeaderGreetingChange,
  onShowHeaderGreetingChange,
  onFontPresetChange,
  onDensityChange,
  onMoveWidget,
  onToggleVisibility,
  onEnableCatalogWidget,
  onCompleteOnboarding,
  onImportDocument,
  onReopenOnboarding,
  onResetToDefault,
}: CornerHudPanelProps) {
  const isDocVisible = useDocumentVisible();
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] =
    useState<SettingsTabId>('appearance');
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [headerNowMs, setHeaderNowMs] = useState<number | null>(null);
  const [focusMiniPlayerHidden, setFocusMiniPlayerHidden] = useState(false);

  useEffect(() => {
    if (!isDocVisible) return undefined;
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
  }, [isDocVisible]);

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

  const handleToggleAll = useCallback(() => {
    if (visibleWidgets.length === 0) return;
    const nextState = !allExpanded;
    const nextMap: Record<string, boolean> = {};
    for (const item of visibleWidgets) {
      nextMap[item.instanceId] = nextState;
    }
    setExpandedMap(nextMap);
  }, [visibleWidgets, allExpanded]);

  const handleToggleItem = useCallback((instanceId: string) => {
    setExpandedMap((prev) => ({
      ...prev,
      [instanceId]: !prev[instanceId],
    }));
  }, []);

  const handleToggleCustomizer = useCallback(() => {
    setSettingsInitialTab('appearance');
    setCustomizerOpen((prev) => !prev);
  }, []);

  const handleOpenSettingsWidgets = useCallback(() => {
    setSettingsInitialTab('widgets');
    setCustomizerOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setCustomizerOpen(false);
  }, []);

  const handleFocusClockStyle = useCallback(
    (style: FocusClockStyle) => {
      onFocusClockStyleChange?.(style);
    },
    [onFocusClockStyleChange],
  );

  const handleFocusExit = useCallback(() => {
    onExitFocusOverlay?.();
  }, [onExitFocusOverlay]);

  const totalWidgetCount = document ? Object.keys(document.widgets).length : 0;
  const isOnboarding = Boolean(
    document && document.hasCompletedOnboarding === false,
  );
  const isSettingsActive =
    !isOnboarding &&
    customizerOpen &&
    focusOverlayPhase === 'closed' &&
    Boolean(document);
  const isHudContentObscured =
    focusOverlayPhase !== 'closed' || isSettingsActive;
  const headerParts = formatVnHeaderParts(headerNowMs);
  const trimmedGreeting = appearance.headerGreeting.trim();
  const hasVisibleGreeting =
    appearance.showHeaderGreeting && trimmedGreeting.length > 0;
  const isEmbed = mode === 'embed';
  const isStickerPackFrame =
    appearance.frameId === 'meo-8-be' ||
    appearance.frameId === 'onepiece' ||
    appearance.frameId === 'spiderman';
  const isSimpleCatFrame =
    appearance.frameId === 'cat-bsh' ||
    appearance.frameId === 'cat-tabby' ||
    appearance.frameId === 'cat-duo';
  const isCatFrameEmbed = isEmbed && (isSimpleCatFrame || isStickerPackFrame);
  const frameTopInsetClass = isEmbed
    ? isStickerPackFrame
      ? 'pt-[74px]'
      : isSimpleCatFrame
        ? 'pt-[64px]'
        : ''
    : '';
  const frameBottomInsetClass = isStickerPackFrame
    ? isEmbed
      ? 'pb-[68px]'
      : 'max-[559px]:pb-[58px]'
    : '';
  const frameInsetClass = [frameTopInsetClass, frameBottomInsetClass]
    .filter(Boolean)
    .join(' ');
  const standalonePositionClass = isStickerPackFrame
    ? appearance.frameId === 'spiderman'
      ? 'right-3 bottom-[60px] max-h-[calc(100dvh-136px)] w-[calc(100vw-24px)] min-[560px]:right-[82px] min-[560px]:bottom-[74px] min-[560px]:max-h-[calc(100dvh-210px)] sm:w-[432px]'
      : 'right-3 bottom-[60px] max-h-[calc(100dvh-136px)] w-[calc(100vw-24px)] min-[560px]:right-[82px] min-[560px]:bottom-[72px] min-[560px]:max-h-[calc(100dvh-176px)] sm:w-[432px]'
    : 'right-3 bottom-[60px] max-h-[calc(100dvh-80px)] w-[calc(100vw-24px)] sm:right-5 sm:bottom-[64px] sm:w-[432px]';

  const needsTextShadow = hasCustomWallpaper || appearance.glassAlpha < 0.55;
  const shouldPauseAnimations = !open || !isDocVisible;

  const personalMetricsFocusSync = useMemo<HudFocusSyncBridge>(
    () => ({
      isRunning: pomodoro.isRunning,
      durationMinutes: pomodoro.durationMinutes,
      sessionsCompletedToday: pomodoro.sessionsCompletedToday,
      startFocus: pomodoro.onStartFocus,
    }),
    [
      pomodoro.isRunning,
      pomodoro.durationMinutes,
      pomodoro.sessionsCompletedToday,
      pomodoro.onStartFocus,
    ],
  );

  return (
    <aside
      id="corner-hud-panel"
      data-testid="corner-hud-panel"
      data-mode={mode}
      data-cat-embed={isCatFrameEmbed ? 'true' : 'false'}
      data-font={appearance.fontPreset}
      data-density={appearance.density}
      style={{ fontFamily: 'var(--hud-font)' }}
      aria-label="Bảng điều khiển Corner HUD"
      aria-hidden={!open}
      inert={!open ? true : undefined}
      className={`${
        isEmbed
          ? 'glass-panel relative flex h-[100dvh] w-full flex-col overflow-hidden rounded-none border-0 shadow-none'
          : `glass-panel hud-motion fixed ${standalonePositionClass} z-40 flex origin-bottom-right flex-col overflow-visible rounded-2xl transition-[opacity,transform] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
              open
                ? 'translate-y-0 scale-100 opacity-100'
                : 'pointer-events-none translate-y-3 scale-[0.98] opacity-0'
            }`
      }${shouldPauseAnimations ? ' hud-paused-animations' : ''}`}
    >
      {/* Inner Clipped Glass & Wallpaper Shell (z-10 keeps side cats z-0 strictly behind panel body) */}
      <div
        className={`relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden ${
          isEmbed ? 'rounded-none' : 'rounded-2xl'
        }`}
      >
        <PanelBackdrop
          bgMode={appearance.bgMode}
          wallpaperUrl={wallpaperUrl}
          isEmbed={isEmbed}
        />

        <div
          data-testid="corner-hud-surface"
          data-text-shadow={needsTextShadow ? 'true' : 'false'}
          style={
            needsTextShadow
              ? { textShadow: '0 1px 3px rgba(0, 0, 0, 0.78)' }
              : undefined
          }
          className={`glass-panel-surface relative z-10 flex min-h-0 flex-1 flex-col ${
            isEmbed ? 'rounded-none border-0 shadow-none' : 'rounded-2xl'
          } ${frameInsetClass}`}
        >
          {/* Header */}
          <header
            data-testid="hud-panel-header"
            aria-hidden={isSettingsActive || undefined}
            inert={isSettingsActive ? true : undefined}
            className={`shrink-0 border-b border-white/12 px-3.5 py-2.5 transition-opacity duration-300 ${
              isCatFrameEmbed ? 'border-t' : ''
            } ${
              isHudContentObscured
                ? 'opacity-0 pointer-events-none select-none'
                : ''
            }`}
          >
            {hasVisibleGreeting ? (
              <p
                data-testid="hud-header-greeting"
                className="mb-1 truncate text-[11px] font-medium text-[var(--accent)]"
              >
                {trimmedGreeting}
              </p>
            ) : null}

            <div className="flex items-center justify-between gap-2">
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
                      onClick={handleToggleCustomizer}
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

                {!isEmbed ? (
                  <button
                    type="button"
                    onClick={onCollapseToPill}
                    aria-label="Thu gọn về Mini Pill"
                    title="Thu gọn về Mini Pill (Alt + D)"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/12 bg-white/[0.04] text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.08] [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
                  >
                    <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>
            </div>
          </header>

          {/* Notice Banner (Absolute Floating Entrance Toast + Undo CTA to prevent layout shift) */}
          {notice ? (
            <div
              key={`${notice.tone}:${notice.message}`}
              role={notice.tone === 'error' ? 'alert' : 'status'}
              data-testid="hud-toast-banner"
              className={`hud-toast-enter pointer-events-auto absolute inset-x-2.5 top-2 z-30 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs backdrop-blur-md shadow-[0_8px_22px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.16)] ${
                notice.tone === 'error'
                  ? 'border-red-500/40 bg-red-950/75 text-red-100'
                  : notice.tone === 'warning'
                    ? 'border-amber-500/40 bg-amber-950/75 text-amber-100'
                    : 'border-white/15 bg-zinc-900/85 text-[#fafafa]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                {notice.tone === 'warning' || notice.tone === 'error' ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                ) : (
                  <Info
                    className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                    strokeWidth={1.75}
                  />
                )}
                <span className="truncate font-medium">{notice.message}</span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {notice.canUndo ? (
                  <button
                    type="button"
                    onClick={onUndoLastAction}
                    className="inline-flex items-center gap-1 rounded-lg border border-[color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color-mix(in_srgb,var(--accent)_18%,rgba(255,255,255,0.06))] px-2 py-0.5 text-[11px] font-semibold text-white transition-[transform,background-color,border-color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[color-mix(in_srgb,var(--accent)_28%,rgba(255,255,255,0.1))]"
                  >
                    <Undo2 className="h-3 w-3" strokeWidth={1.75} />
                    <span>Hoàn tác</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={onDismissNotice}
                  aria-label="Đóng thông báo"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-md text-zinc-400 transition-[color,background-color] duration-[150ms] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          ) : null}

          {/* Scrollable Body: Onboarding OR Accordion Stack (smoothly hidden when SettingsView or FocusOverlay is active) */}
          <div
            data-testid="hud-panel-body"
            aria-hidden={isSettingsActive || undefined}
            inert={isSettingsActive ? true : undefined}
            className={`thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain transition-opacity duration-300 ${
              isHudContentObscured
                ? 'opacity-0 pointer-events-none select-none'
                : ''
            }`}
          >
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
                    ? 'Tất cả widget hiện đang được ẩn trong Cài đặt.'
                    : 'Chưa có widget nào trên Corner HUD.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenSettingsWidgets}
                    className="inline-flex h-7 items-center rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
                  >
                    Bật widget trong Cài đặt
                  </button>
                </div>
              </div>
            ) : (
              <div aria-label="Danh sách widget">
                {visibleWidgets.map((instance) => {
                  const isDimmedInFocus =
                    pomodoro.isRunning && DISTRACTION_WIDGET_TYPES.has(instance.type);
                  const isPersonalMetrics = instance.type === 'personal-metrics';
                  return (
                    <div
                      key={instance.instanceId}
                      data-widget-type={instance.type}
                      data-focus-dimmed={isDimmedInFocus ? 'true' : undefined}
                      className={
                        isDimmedInFocus
                          ? 'opacity-55 transition-opacity duration-200 focus-within:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-100'
                          : 'transition-opacity duration-200'
                      }
                    >
                      <MemoizedWidgetRow
                        instance={instance}
                        summaryText={getWidgetSummaryText(instance, telemetry)}
                        metricsNowMs={isPersonalMetrics ? telemetry.nowMs : undefined}
                        isExpanded={Boolean(expandedMap[instance.instanceId])}
                        density={appearance.density}
                        focusSync={
                          isPersonalMetrics ? personalMetricsFocusSync : undefined
                        }
                        onNotify={isPersonalMetrics ? onNotify : undefined}
                        onToggleExpand={handleToggleItem}
                        onHideWidget={onHideWidget}
                        onResetConfig={onResetWidgetConfig}
                        onConfigChange={onConfigChange}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pinned Pomodoro Focus Bar (faded out visually when SettingsView or FocusOverlay covers HUD) */}
          <div
            data-testid="hud-pomodoro-wrapper"
            aria-hidden={isSettingsActive || undefined}
            inert={isSettingsActive ? true : undefined}
            className={`shrink-0 transition-opacity duration-300 ${
              isHudContentObscured
                ? 'opacity-0 pointer-events-none select-none'
                : ''
            }`}
          >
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
          </div>

          {/* Standalone Settings Screen inside HUD frame */}
          {isSettingsActive && document ? (
            <SettingsView
              document={document}
              appearance={appearance}
              wallpaperUrl={wallpaperUrl}
              hasCustomWallpaper={hasCustomWallpaper}
              isCatFrameEmbed={isCatFrameEmbed}
              frameInsetClass={frameInsetClass}
              initialTab={settingsInitialTab}
              isModalBlocking={isModalBlocking}
              onClose={handleCloseSettings}
              onNotify={onNotify}
              onBgModeChange={onBgModeChange}
              onUploadWallpaper={onUploadWallpaper}
              onClearWallpaper={onClearWallpaper}
              onWallpaperScrimChange={onWallpaperScrimChange}
              onGlassAlphaChange={onGlassAlphaChange}
              onGlassBlurChange={onGlassBlurChange}
              onAccentChange={onAccentChange}
              onFrameChange={onFrameChange}
              onUploadCustomFrame={onUploadCustomFrame}
              onCustomFramePlacementChange={onCustomFramePlacementChange}
              onClearCustomFrame={onClearCustomFrame}
              onFocusClockStyleChange={handleFocusClockStyle}
              onAmbientEffectChange={onAmbientEffectChange}
              onBatterySaverChange={onBatterySaverChange}
              onHeaderGreetingChange={onHeaderGreetingChange}
              onShowHeaderGreetingChange={onShowHeaderGreetingChange}
              onFontPresetChange={onFontPresetChange}
              onDensityChange={onDensityChange}
              onMoveWidget={onMoveWidget}
              onToggleVisibility={onToggleVisibility}
              onEnableCatalogWidget={onEnableCatalogWidget}
              onImportDocument={onImportDocument}
              onReopenOnboarding={onReopenOnboarding}
              onResetToDefault={onResetToDefault}
            />
          ) : null}

          {/* Ocean Wave Focus Mode Overlay inside HUD glass container */}
          <FocusOverlay
            phase={focusOverlayPhase}
            clockStyle={appearance.focusClockStyle}
            formattedTime={pomodoro.formattedTime}
            secondsLeft={pomodoro.secondsLeft}
            durationMinutes={pomodoro.durationMinutes}
            isRunning={pomodoro.isRunning}
            progressRatio={pomodoro.progressRatio}
            canDecrease={pomodoro.canDecrease}
            canIncrease={pomodoro.canIncrease}
            deepWorkStatus={deepWorkStatus}
            sessionLabel={focusSessionLabel}
            sessionsCompletedToday={pomodoro.sessionsCompletedToday ?? 0}
            onSessionLabelChange={onFocusSessionLabelChange}
            miniPlayerHidden={focusMiniPlayerHidden}
            onMiniPlayerHiddenChange={setFocusMiniPlayerHidden}
            frameTopInsetClass={frameTopInsetClass}
            frameBottomInsetClass={frameBottomInsetClass}
            onClockStyleChange={handleFocusClockStyle}
            onToggleRun={pomodoro.onToggleFromOverlay ?? pomodoro.onToggleRun}
            onReset={pomodoro.onReset}
            onDecrease={pomodoro.onDecrease}
            onIncrease={pomodoro.onIncrease}
            onExit={handleFocusExit}
          />
        </div>

        {/* GPU-only Ambient Effect Overlay inside panel bounds (auto-faded & paused while Ocean Focus Mode is open) */}
        <AmbientEffectLayer
          effect={appearance.ambientEffect}
          active={open && focusOverlayPhase === 'closed'}
          batterySaver={appearance.batterySaver}
          hiddenForFocus={focusOverlayPhase !== 'closed'}
        />
      </div>

      {/* Unclipped Discord-style Frame Overlay (cat toppers protrude cleanly above top rim) */}
      <HudFrameOverlay
        frameId={appearance.frameId}
        customFrameDataUrl={appearance.customFrameDataUrl}
        customFramePlacement={appearance.customFramePlacement}
        isEmbed={isEmbed}
      />
    </aside>
  );
});
