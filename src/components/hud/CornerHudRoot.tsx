'use client';

import dynamic from 'next/dynamic';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { BackdropStage } from '@/components/hud/BackdropStage';
import { CornerHudPanel } from '@/components/hud/CornerHudPanel';
import type { FocusOverlayDeepWorkStatus } from '@/components/hud/FocusOverlay';
import { MiniPill } from '@/components/hud/MiniPill';
import { MusicPlayerProvider } from '@/components/hud/MusicPlayerProvider';
import {
  PomodoroProvider,
  usePomodoroControl,
} from '@/components/hud/PomodoroProvider';
import { useDashboard } from '@/hooks/useDashboard';
import { useDocumentVisible } from '@/hooks/useDocumentVisible';
import {
  WIDGET_REFRESH_INTERVALS_MS,
  useWidgetQuery,
} from '@/hooks/useWidgetQuery';
import { VN_EXAM_PRESETS } from '@/lib/domain/exam';
import { findDeepWorkMetricIndex } from '@/lib/domain/metrics';
import { getCssVarsForAppearance } from '@/lib/hud/appearance';
import {
  getLocalDateKey,
  normalizePersonalMetricsConfig,
} from '@/lib/personal/metrics';
import {
  extractRon95Price,
  formatExamCountdownShort,
  formatGoldDomesticSummary,
  type LiveSummaryTelemetry,
} from '@/lib/hud/summaries';
import type {
  GoldPayload,
  PetrolimexPayload,
  StocksPayload,
  WeatherPayload,
} from '@/lib/schemas/api';
import type {
  AmbientEffectId,
  AppearanceAccentColor,
  AppearanceBgMode,
  CustomFramePlacement,
  FocusClockStyle,
  HudDensity,
  HudFontPreset,
  HudFrameId,
} from '@/lib/schemas/dashboard';
import {
  ExamCountdownConfigSchema,
  GoldPriceConfigSchema,
  PersonalMetricsConfigSchema,
  PetrolimexConfigSchema,
  StockWatchlistConfigSchema,
  WeatherConfigSchema,
  YoutubeMusicQueueConfigSchema,
  type YoutubeMusicQueueConfig,
} from '@/lib/schemas/widgets';

const WallpaperCropperModal = dynamic(
  () =>
    import('@/components/hud/WallpaperCropperModal').then(
      (mod) => mod.WallpaperCropperModal,
    ),
  { ssr: false },
);

const AddWidgetDrawer = dynamic(
  () =>
    import('@/components/layout/AddWidgetDrawer').then(
      (mod) => mod.AddWidgetDrawer,
    ),
  { ssr: false },
);

const TemplatePickerModal = dynamic(
  () =>
    import('@/components/layout/TemplatePickerModal').then(
      (mod) => mod.TemplatePickerModal,
    ),
  { ssr: false },
);

const ExportImportModal = dynamic(
  () =>
    import('@/components/layout/ExportImportModal').then(
      (mod) => mod.ExportImportModal,
    ),
  { ssr: false },
);

export type HudDisplayMode = 'standalone' | 'embed';

export interface CornerHudRootProps {
  defaultOpen?: boolean;
  mode?: HudDisplayMode;
}

function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toUpperCase();
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if (target.isContentEditable || target.contentEditable === 'true') {
    return true;
  }
  return Boolean(
    target.closest('[contenteditable="true"], [contenteditable=""]'),
  );
}

type DashboardHookState = ReturnType<typeof useDashboard>;

interface CornerHudWorkspaceProps {
  defaultOpen: boolean;
  mode: HudDisplayMode;
  dashboard: DashboardHookState;
}

function CornerHudWorkspace({
  defaultOpen,
  mode,
  dashboard,
}: CornerHudWorkspaceProps) {
  const isEmbed = mode === 'embed';
  const isDocVisible = useDocumentVisible();
  const {
    document,
    appearance,
    effectiveWallpaperUrl,
    isLoading,
    notice,
    notify,
    dismissNotice,
    undoLastAction,
    addWidget,
    removeWidget,
    hideWidget,
    updateWidgetConfig,
    resetWidgetConfig,
    applyTemplate,
    completeOnboarding,
    importDocument,
    updateAppearance,
    applyAppearancePreset,
    validateAndPrepareWallpaperCrop,
    applyCroppedWallpaper,
    clearCustomWallpaper,
    uploadCustomFrameFile,
    moveWidgetOrder,
    toggleWidgetVisibility,
  } = dashboard;

    const {
    durationMinutes: pomodoroDurationMinutes,
    isRunning: pomodoroIsRunning,
    completedCycleCount: pomodoroCompletedCycleCount,
    showProgress: pomodoroShowProgress,
    canDecrease: pomodoroCanDecrease,
    canIncrease: pomodoroCanIncrease,
    decreaseDuration: pomodoroDecrease,
    increaseDuration: pomodoroIncrease,
    toggleRun: pomodoroToggleRun,
    startFocus: pomodoroStartFocus,
    pause: pomodoroPause,
    reset: pomodoroReset,
  } = usePomodoroControl();

  const [panelOpen, setPanelOpen] = useState(defaultOpen);
  const [fallbackSessionLabel, setFallbackSessionLabel] = useState('');
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [exportImportOpen, setExportImportOpen] = useState(false);
  const [cropperSourceUrl, setCropperSourceUrl] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [focusOverlayPhase, setFocusOverlayPhase] = useState<
    'closed' | 'open' | 'closing'
  >('closed');
  const closeFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPomodoroRunningRef = useRef(pomodoroIsRunning);

  useEffect(() => {
    isPomodoroRunningRef.current = pomodoroIsRunning;
  }, [pomodoroIsRunning]);

  useEffect(() => {
    return () => {
      if (closeFocusTimerRef.current !== null) {
        clearTimeout(closeFocusTimerRef.current);
      }
    };
  }, []);

  const handleCloseCropper = useCallback(() => {
    setCropperSourceUrl((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, []);

  const handleSelectWallpaperFile = useCallback(
    async (file: File) => {
      const nextUrl = await validateAndPrepareWallpaperCrop(file);
      if (!nextUrl) return;
      setCropperSourceUrl((prev) => {
        if (prev) {
          URL.revokeObjectURL(prev);
        }
        return nextUrl;
      });
    },
    [validateAndPrepareWallpaperCrop],
  );

  const handleApplyCrop = useCallback(
    (croppedDataUrl: string, scrim: number) => {
      applyCroppedWallpaper(croppedDataUrl, scrim);
      handleCloseCropper();
    },
    [applyCroppedWallpaper, handleCloseCropper],
  );

  useEffect(() => {
    return () => {
      if (cropperSourceUrl) {
        URL.revokeObjectURL(cropperSourceUrl);
      }
    };
  }, [cropperSourceUrl]);

  const openFocusOverlay = useCallback(() => {
    if (closeFocusTimerRef.current !== null) {
      clearTimeout(closeFocusTimerRef.current);
      closeFocusTimerRef.current = null;
    }
    setFocusOverlayPhase('open');
  }, []);

  const closeFocusOverlay = useCallback(() => {
    if (closeFocusTimerRef.current !== null) {
      clearTimeout(closeFocusTimerRef.current);
      closeFocusTimerRef.current = null;
    }
    setFocusOverlayPhase((prev) => {
      if (prev === 'closed') return 'closed';
      return 'closing';
    });
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delayMs = reducedMotion ? 140 : 450;
    closeFocusTimerRef.current = setTimeout(() => {
      closeFocusTimerRef.current = null;
      setFocusOverlayPhase('closed');
    }, delayMs);
  }, []);

  const handlePomodoroToggleSwitch = useCallback(() => {
    if (!isPomodoroRunningRef.current) {
      openFocusOverlay();
      pomodoroToggleRun();
    } else {
      pomodoroToggleRun();
      closeFocusOverlay();
    }
  }, [pomodoroToggleRun, openFocusOverlay, closeFocusOverlay]);

  const handleStartFocusFromWidget = useCallback(() => {
    openFocusOverlay();
    pomodoroStartFocus();
  }, [pomodoroStartFocus, openFocusOverlay]);

  const handleExitFocusOverlay = useCallback(() => {
    if (isPomodoroRunningRef.current) {
      pomodoroPause();
    }
    closeFocusOverlay();
  }, [pomodoroPause, closeFocusOverlay]);

  const handleFocusClockStyleChange = useCallback(
    (focusClockStyle: FocusClockStyle) => {
      updateAppearance({ focusClockStyle }, true);
    },
    [updateAppearance],
  );

  // Global Alt + D keyboard shortcut (ignored in embed mode or while typing/editing in form fields)
  useEffect(() => {
    if (isEmbed) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableShortcutTarget(event.target)) {
        return;
      }
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        (event.code === 'KeyD' || event.key.toLowerCase() === 'd')
      ) {
        event.preventDefault();
        setPanelOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEmbed]);

  // Periodic clock for exam countdown summary (hydrated safely post-mount)
  useEffect(() => {
    const initTimer = setTimeout(() => {
      setNowMs(Date.now());
    }, 0);
    const timer = setInterval(() => {
      if (typeof window !== 'undefined' && window.document.hidden) return;
      setNowMs(Date.now());
    }, 60_000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, []);

  // Resolve active widget configs for shared live telemetry + Mini Pill
  const {
    weatherUrl,
    weatherUnit,
    examsList,
    petrolimexRegion,
    hasGoldWidget,
    goldBrand,
    hasExamWidget,
    stocksUrl,
    deepWorkStatus,
    metricsWidgetId,
    metricsConfigSnapshot,
    metricsSessionLabel,
    metricsSessionsToday,
    musicWidgetId,
    persistedMusicConfig,
  } = useMemo(() => {
    const widgets = document ? Object.values(document.widgets) : [];
    const weatherWidget = widgets.find((w) => w.type === 'weather');
    const examWidget = widgets.find((w) => w.type === 'exam-countdown');
    const fuelWidget = widgets.find((w) => w.type === 'petrolimex');
    const goldWidget = widgets.find((w) => w.type === 'gold-price');
    const stocksWidget = widgets.find((w) => w.type === 'stock-watchlist');
    const metricsWidget = widgets.find((w) => w.type === 'personal-metrics');
    const musicWidget = widgets.find((w) => w.type === 'yt-music-queue');

    const wParsed = weatherWidget
      ? WeatherConfigSchema.safeParse(weatherWidget.config)
      : null;
    const lat = wParsed?.success ? wParsed.data.lat : 21.0285;
    const lon = wParsed?.success ? wParsed.data.lon : 105.8542;
    const days = wParsed?.success ? wParsed.data.forecastDays : 3;
    const unit = wParsed?.success ? wParsed.data.unit : 'celsius';

    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      days: String(days),
    });

    const eParsed = examWidget
      ? ExamCountdownConfigSchema.safeParse(examWidget.config)
      : null;
    const exams = eParsed?.success ? eParsed.data.exams : VN_EXAM_PRESETS;

    const pParsed = fuelWidget
      ? PetrolimexConfigSchema.safeParse(fuelWidget.config)
      : null;
    const region = pParsed?.success ? pParsed.data.region : 1;

    const sParsed = stocksWidget
      ? StockWatchlistConfigSchema.safeParse(stocksWidget.config)
      : null;
    const stockSymbols = sParsed?.success
      ? sParsed.data.symbols
      : stocksWidget
        ? ['^VNINDEX', 'FPT', 'VCB']
        : [];
    const nextStocksUrl =
      stockSymbols.length > 0
        ? `/api/stocks?${new URLSearchParams({
            symbols: stockSymbols.join(','),
          }).toString()}`
        : null;

    const gParsed = goldWidget
      ? GoldPriceConfigSchema.safeParse(goldWidget.config)
      : null;
    const selectedGoldBrand = gParsed?.success ? gParsed.data.selectedBrand : 'all';

    let nextDeepWork: FocusOverlayDeepWorkStatus | null = null;
    let nextMetricsConfig: ReturnType<typeof normalizePersonalMetricsConfig> | null =
      null;
    let nextSessionLabel = '';
    let nextSessionsToday = 0;
    if (metricsWidget) {
      const mParsed = PersonalMetricsConfigSchema.safeParse(metricsWidget.config);
      if (mParsed.success) {
        const normalizedMetrics = normalizePersonalMetricsConfig(mParsed.data);
        nextMetricsConfig = normalizedMetrics;
        nextSessionLabel = normalizedMetrics.activeSessionLabel;
        const todayKey = getLocalDateKey(
          nowMs !== null ? new Date(nowMs) : new Date(),
        );
        nextSessionsToday =
          normalizedMetrics.dailyHistory[todayKey]?.sessions?.length ?? 0;

        const dwIdx = findDeepWorkMetricIndex(normalizedMetrics.metrics);
        if (dwIdx !== -1) {
          const dw = normalizedMetrics.metrics[dwIdx]!;
          nextDeepWork = {
            name: dw.name,
            value: dw.value,
            target: dw.target,
            unit: dw.unit,
          };
        }
      }
    }

    let nextMusicConfig: YoutubeMusicQueueConfig | null = null;
    if (musicWidget) {
      const muParsed = YoutubeMusicQueueConfigSchema.safeParse(musicWidget.config);
      nextMusicConfig = muParsed.success
        ? muParsed.data
        : {
            queue: [],
            currentIndex: 0,
            volume: 70,
            loopMode: 'off',
            shuffle: false,
          };
    }

    return {
      weatherUrl: `/api/weather?${params.toString()}`,
      weatherUnit: unit as 'celsius' | 'fahrenheit',
      examsList: exams,
      petrolimexRegion: region as 1 | 2,
      hasGoldWidget: Boolean(goldWidget),
      goldBrand: selectedGoldBrand,
      hasExamWidget: Boolean(examWidget),
      stocksUrl: nextStocksUrl,
      deepWorkStatus: nextDeepWork,
      metricsWidgetId: metricsWidget?.instanceId ?? null,
      metricsConfigSnapshot: nextMetricsConfig,
      metricsSessionLabel: nextSessionLabel,
      metricsSessionsToday: nextSessionsToday,
      musicWidgetId: musicWidget?.instanceId ?? null,
      persistedMusicConfig: nextMusicConfig,
    };
  }, [document, nowMs]);

  const handleFocusSessionLabelChange = useCallback(
    (label: string) => {
      const safeLabel = label.slice(0, 60);
      if (metricsWidgetId && metricsConfigSnapshot) {
        updateWidgetConfig(metricsWidgetId, {
          ...metricsConfigSnapshot,
          activeSessionLabel: safeLabel,
        });
      } else {
        setFallbackSessionLabel(safeLabel);
      }
    },
    [metricsWidgetId, metricsConfigSnapshot, updateWidgetConfig],
  );

  const handlePersistMusicConfig = useCallback(
    (nextConfig: YoutubeMusicQueueConfig) => {
      if (musicWidgetId) {
        updateWidgetConfig(musicWidgetId, nextConfig);
      } else {
        addWidget('yt-music-queue', nextConfig as Record<string, unknown>);
      }
    },
    [musicWidgetId, updateWidgetConfig, addWidget],
  );

  const weatherQuery = useWidgetQuery<WeatherPayload>({
    url: weatherUrl,
    enabled: Boolean(document),
    refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.weather,
  });

  const petrolimexQuery = useWidgetQuery<PetrolimexPayload>({
    url: '/api/petrolimex',
    enabled: Boolean(document),
    refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.petrolimex,
  });

  const goldQuery = useWidgetQuery<GoldPayload>({
    url: '/api/gold',
    enabled: Boolean(document) && (hasGoldWidget || !hasExamWidget),
    refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.gold,
  });

  const stocksQuery = useWidgetQuery<StocksPayload>({
    url: stocksUrl,
    enabled: Boolean(document && stocksUrl),
    refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.stocks,
  });

  const telemetry: LiveSummaryTelemetry = useMemo(
    () => ({
      weather: weatherQuery.data,
      petrolimex: petrolimexQuery.data,
      gold: goldQuery.data,
      stocks: stocksQuery.data,
      pomodoro: pomodoroIsRunning ? { isRunning: true } : undefined,
      nowMs,
    }),
    [
      weatherQuery.data,
      petrolimexQuery.data,
      goldQuery.data,
      stocksQuery.data,
      pomodoroIsRunning,
      nowMs,
    ],
  );

  // Mini Pill live 1-line summary
  const pillTempText = useMemo(() => {
    const c = weatherQuery.data?.current?.temperature;
    if (typeof c !== 'number' || Number.isNaN(c)) {
      return weatherUnit === 'fahrenheit' ? '--°F' : '--°C';
    }
    const val =
      weatherUnit === 'fahrenheit' ? Math.round((c * 9) / 5 + 32) : Math.round(c);
    return `${val}°${weatherUnit === 'fahrenheit' ? 'F' : 'C'}`;
  }, [weatherQuery.data, weatherUnit]);

  const pillFuelText = useMemo(() => {
    const price = extractRon95Price(
      petrolimexQuery.data,
      petrolimexRegion === 2 ? 1 : petrolimexRegion, // Mini Pill prioritizes E10 RON95 Vùng 1
    );
    return price !== null
      ? `E10 ${new Intl.NumberFormat('vi-VN').format(price)} đ/lít`
      : 'E10 -- đ/lít';
  }, [petrolimexQuery.data, petrolimexRegion]);

  const pillTertiaryText = useMemo(() => {
    if (hasGoldWidget || (!hasExamWidget && goldQuery.data)) {
      return formatGoldDomesticSummary(goldQuery.data, goldBrand);
    }
    return formatExamCountdownShort(examsList, nowMs);
  }, [hasGoldWidget, hasExamWidget, goldQuery.data, goldBrand, examsList, nowMs]);

  const cssVars = useMemo(
    () => getCssVarsForAppearance(appearance) as CSSProperties,
    [appearance],
  );

  const effectiveSessionLabel = metricsWidgetId
    ? metricsSessionLabel
    : fallbackSessionLabel;
  const effectiveSessionsToday = metricsWidgetId
    ? metricsSessionsToday
    : pomodoroCompletedCycleCount;

  const stablePomodoroProp = useMemo(
    () => ({
      durationMinutes: pomodoroDurationMinutes,
      isRunning: pomodoroIsRunning,
      sessionsCompletedToday: effectiveSessionsToday,
      showProgress: pomodoroShowProgress,
      canDecrease: pomodoroCanDecrease,
      canIncrease: pomodoroCanIncrease,
      onDecrease: pomodoroDecrease,
      onIncrease: pomodoroIncrease,
      onToggleRun: handlePomodoroToggleSwitch,
      onToggleFromOverlay: pomodoroToggleRun,
      onStartFocus: handleStartFocusFromWidget,
      onReset: pomodoroReset,
    }),
    [
      pomodoroDurationMinutes,
      pomodoroIsRunning,
      effectiveSessionsToday,
      pomodoroShowProgress,
      pomodoroCanDecrease,
      pomodoroCanIncrease,
      pomodoroDecrease,
      pomodoroIncrease,
      handlePomodoroToggleSwitch,
      pomodoroToggleRun,
      handleStartFocusFromWidget,
      pomodoroReset,
    ],
  );

  const handleCollapseToPill = useCallback(() => {
    setPanelOpen(false);
  }, []);

  const handleTogglePanel = useCallback(() => {
    setPanelOpen((prev) => !prev);
  }, []);

  const handleNotifyPanel = useCallback(
    (msg: string) => {
      notify(msg);
    },
    [notify],
  );

  const handleBgModeChange = useCallback(
    (bgMode: AppearanceBgMode) => {
      updateAppearance({ bgMode }, true);
    },
    [updateAppearance],
  );

  const handleUploadWallpaper = useCallback(
    (file: File) => {
      void handleSelectWallpaperFile(file);
    },
    [handleSelectWallpaperFile],
  );

  const handleWallpaperScrimChange = useCallback(
    (wallpaperScrim: number) => {
      updateAppearance({ wallpaperScrim });
    },
    [updateAppearance],
  );

  const handleGlassAlphaChange = useCallback(
    (glassAlpha: number) => {
      updateAppearance({ glassAlpha });
    },
    [updateAppearance],
  );

  const handleGlassBlurChange = useCallback(
    (glassBlur: number) => {
      updateAppearance({ glassBlur });
    },
    [updateAppearance],
  );

  const handleAccentChange = useCallback(
    (accentColor: AppearanceAccentColor) => {
      updateAppearance({ accentColor }, true);
    },
    [updateAppearance],
  );

  const handleFrameChange = useCallback(
    (frameId: HudFrameId) => {
      updateAppearance({ frameId }, true);
    },
    [updateAppearance],
  );

  const handleUploadCustomFrame = useCallback(
    (file: File) => {
      void uploadCustomFrameFile(file);
    },
    [uploadCustomFrameFile],
  );

  const handleCustomFramePlacementChange = useCallback(
    (customFramePlacement: CustomFramePlacement) => {
      updateAppearance({ customFramePlacement }, true);
    },
    [updateAppearance],
  );

  const handleClearCustomFrame = useCallback(() => {
    updateAppearance({ frameId: 'none', customFrameDataUrl: null }, true);
  }, [updateAppearance]);

  const handleAmbientEffectChange = useCallback(
    (ambientEffect: AmbientEffectId) => {
      updateAppearance({ ambientEffect }, true);
    },
    [updateAppearance],
  );

  const handleBatterySaverChange = useCallback(
    (batterySaver: boolean) => {
      updateAppearance({ batterySaver }, true);
    },
    [updateAppearance],
  );

  const handleHeaderGreetingChange = useCallback(
    (headerGreeting: string) => {
      updateAppearance({ headerGreeting });
    },
    [updateAppearance],
  );

  const handleShowHeaderGreetingChange = useCallback(
    (showHeaderGreeting: boolean) => {
      updateAppearance({ showHeaderGreeting }, true);
    },
    [updateAppearance],
  );

  const handleFontPresetChange = useCallback(
    (fontPreset: HudFontPreset) => {
      updateAppearance({ fontPreset }, true);
    },
    [updateAppearance],
  );

  const handleDensityChange = useCallback(
    (density: HudDensity) => {
      updateAppearance({ density }, true);
    },
    [updateAppearance],
  );

  const handleOpenAddWidget = useCallback(() => {
    setAddDrawerOpen(true);
  }, []);

  const handleCloseAddWidget = useCallback(() => {
    setAddDrawerOpen(false);
  }, []);

  const handleOpenTemplates = useCallback(() => {
    setTemplateModalOpen(true);
  }, []);

  const handleCloseTemplates = useCallback(() => {
    setTemplateModalOpen(false);
  }, []);

  const handleOpenExportImport = useCallback(() => {
    setExportImportOpen(true);
  }, []);

  const handleCloseExportImport = useCallback(() => {
    setExportImportOpen(false);
  }, []);

  const effectivePanelOpen = isEmbed ? true : panelOpen;

  return (
    <main
      aria-label="VN Corner HUD"
      data-mode={mode}
      style={cssVars}
      className={`${
        isEmbed
          ? 'relative h-dvh w-full overflow-hidden bg-[#09090b]'
          : 'relative min-h-dvh w-full overflow-x-clip'
      }${!isDocVisible ? ' hud-paused-animations' : ''}`}
    >
      {!isEmbed ? <BackdropStage /> : null}

      <MusicPlayerProvider
        persistedConfig={persistedMusicConfig}
        onPersistConfig={handlePersistMusicConfig}
        onNotify={notify}
      >
        <CornerHudPanel
          mode={mode}
          open={effectivePanelOpen}
          document={document}
          appearance={appearance}
          wallpaperUrl={effectiveWallpaperUrl}
          hasCustomWallpaper={Boolean(effectiveWallpaperUrl)}
          isLoading={isLoading}
          notice={notice}
          telemetry={telemetry}
          focusOverlayPhase={focusOverlayPhase}
          deepWorkStatus={deepWorkStatus}
          focusSessionLabel={effectiveSessionLabel}
          onFocusSessionLabelChange={handleFocusSessionLabelChange}
          pomodoro={stablePomodoroProp}
          onExitFocusOverlay={handleExitFocusOverlay}
          onFocusClockStyleChange={handleFocusClockStyleChange}
          onCollapseToPill={handleCollapseToPill}
          onNotify={handleNotifyPanel}
          onDismissNotice={dismissNotice}
          onUndoLastAction={undoLastAction}
          onConfigChange={updateWidgetConfig}
          onResetWidgetConfig={resetWidgetConfig}
          onHideWidget={hideWidget}
          onRemoveWidget={removeWidget}
          onApplyPreset={applyAppearancePreset}
          onBgModeChange={handleBgModeChange}
          onUploadWallpaper={handleUploadWallpaper}
          onClearWallpaper={clearCustomWallpaper}
          onWallpaperScrimChange={handleWallpaperScrimChange}
          onGlassAlphaChange={handleGlassAlphaChange}
          onGlassBlurChange={handleGlassBlurChange}
          onAccentChange={handleAccentChange}
          onFrameChange={handleFrameChange}
          onUploadCustomFrame={handleUploadCustomFrame}
          onCustomFramePlacementChange={handleCustomFramePlacementChange}
          onClearCustomFrame={handleClearCustomFrame}
          onAmbientEffectChange={handleAmbientEffectChange}
          onBatterySaverChange={handleBatterySaverChange}
          onHeaderGreetingChange={handleHeaderGreetingChange}
          onShowHeaderGreetingChange={handleShowHeaderGreetingChange}
          onFontPresetChange={handleFontPresetChange}
          onDensityChange={handleDensityChange}
          onMoveWidget={moveWidgetOrder}
          onToggleVisibility={toggleWidgetVisibility}
          onCompleteOnboarding={completeOnboarding}
          onOpenAddWidget={handleOpenAddWidget}
          onOpenTemplates={handleOpenTemplates}
          onOpenExportImport={handleOpenExportImport}
        />

        {!isEmbed ? (
          <MiniPill
            panelOpen={panelOpen}
            temperatureText={pillTempText}
            fuelText={pillFuelText}
            tertiaryText={pillTertiaryText}
            isFocusRunning={pomodoroIsRunning}
            onTogglePanel={handleTogglePanel}
          />
        ) : null}

        {cropperSourceUrl ? (
          <WallpaperCropperModal
            open={true}
            sourceUrl={cropperSourceUrl}
            initialScrim={appearance.wallpaperScrim}
            onClose={handleCloseCropper}
            onApply={handleApplyCrop}
          />
        ) : null}

        {addDrawerOpen ? (
          <AddWidgetDrawer
            open={true}
            widgets={document?.widgets ?? {}}
            onClose={handleCloseAddWidget}
            onAddWidget={addWidget}
          />
        ) : null}

        {templateModalOpen ? (
          <TemplatePickerModal
            open={true}
            onClose={handleCloseTemplates}
            onApplyTemplate={applyTemplate}
          />
        ) : null}

        {exportImportOpen ? (
          <ExportImportModal
            open={true}
            document={document}
            onClose={handleCloseExportImport}
            onImportDocument={importDocument}
          />
        ) : null}
      </MusicPlayerProvider>
    </main>
  );
}

export function CornerHudRoot({
  defaultOpen = true,
  mode = 'standalone',
}: CornerHudRootProps) {
  const dashboard = useDashboard({ mode });

  return (
    <PomodoroProvider onComplete={dashboard.logPomodoroFocusSession}>
      <CornerHudWorkspace
        defaultOpen={defaultOpen}
        mode={mode}
        dashboard={dashboard}
      />
    </PomodoroProvider>
  );
}
