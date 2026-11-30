'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BackdropStage } from '@/components/hud/BackdropStage';
import { CornerHudPanel } from '@/components/hud/CornerHudPanel';
import type { FocusOverlayDeepWorkStatus } from '@/components/hud/FocusOverlay';
import { MiniPill } from '@/components/hud/MiniPill';
import { MusicPlayerProvider } from '@/components/hud/MusicPlayerProvider';
import { WallpaperCropperModal } from '@/components/hud/WallpaperCropperModal';
import { AddWidgetDrawer } from '@/components/layout/AddWidgetDrawer';
import { ExportImportModal } from '@/components/layout/ExportImportModal';
import { TemplatePickerModal } from '@/components/layout/TemplatePickerModal';
import { useDashboard } from '@/hooks/useDashboard';
import { usePomodoro } from '@/hooks/usePomodoro';
import {
  WIDGET_REFRESH_INTERVALS_MS,
  useWidgetQuery,
} from '@/hooks/useWidgetQuery';
import { VN_EXAM_PRESETS } from '@/lib/domain/exam';
import { findDeepWorkMetricIndex } from '@/lib/domain/metrics';
import { getCssVarsForAppearance } from '@/lib/hud/appearance';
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
import type { FocusClockStyle } from '@/lib/schemas/dashboard';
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

export function CornerHudRoot({
  defaultOpen = true,
  mode = 'standalone',
}: CornerHudRootProps) {
  const isEmbed = mode === 'embed';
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
    logPomodoroFocusSession,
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
  } = useDashboard({ mode });

  const [panelOpen, setPanelOpen] = useState(defaultOpen);
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [exportImportOpen, setExportImportOpen] = useState(false);
  const [cropperSourceUrl, setCropperSourceUrl] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [focusOverlayPhase, setFocusOverlayPhase] = useState<
    'closed' | 'open' | 'closing'
  >('closed');
  const closeFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const pomodoro = usePomodoro({
    onComplete: logPomodoroFocusSession,
  });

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
    if (!pomodoro.isRunning) {
      openFocusOverlay();
      pomodoro.toggleRun();
    } else {
      pomodoro.toggleRun();
      closeFocusOverlay();
    }
  }, [pomodoro, openFocusOverlay, closeFocusOverlay]);

  const handleStartFocusFromWidget = useCallback(() => {
    openFocusOverlay();
    pomodoro.startFocus();
  }, [pomodoro, openFocusOverlay]);

  const handleExitFocusOverlay = useCallback(() => {
    if (pomodoro.isRunning) {
      pomodoro.pause();
    }
    closeFocusOverlay();
  }, [pomodoro, closeFocusOverlay]);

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
    if (metricsWidget) {
      const mParsed = PersonalMetricsConfigSchema.safeParse(metricsWidget.config);
      if (mParsed.success) {
        const dwIdx = findDeepWorkMetricIndex(mParsed.data.metrics);
        if (dwIdx !== -1) {
          const dw = mParsed.data.metrics[dwIdx]!;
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
      musicWidgetId: musicWidget?.instanceId ?? null,
      persistedMusicConfig: nextMusicConfig,
    };
  }, [document]);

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
      pomodoro: pomodoro.isRunning
        ? {
            isRunning: true,
            formattedTime: pomodoro.formattedTime,
          }
        : undefined,
      nowMs,
    }),
    [
      weatherQuery.data,
      petrolimexQuery.data,
      goldQuery.data,
      stocksQuery.data,
      pomodoro.isRunning,
      pomodoro.formattedTime,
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

  const effectivePanelOpen = isEmbed ? true : panelOpen;

  return (
    <main
      aria-label="VN Corner HUD"
      data-mode={mode}
      style={cssVars}
      className={
        isEmbed
          ? 'relative h-dvh w-full overflow-hidden bg-[#09090b]'
          : 'relative min-h-dvh w-full overflow-x-clip'
      }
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
          pomodoro={{
            formattedTime: pomodoro.formattedTime,
            secondsLeft: pomodoro.secondsLeft,
            durationMinutes: pomodoro.durationMinutes,
            isRunning: pomodoro.isRunning,
            progressRatio: pomodoro.progressRatio,
            showProgress: pomodoro.showProgress,
            canDecrease: pomodoro.canDecrease,
            canIncrease: pomodoro.canIncrease,
            onDecrease: pomodoro.decreaseDuration,
            onIncrease: pomodoro.increaseDuration,
            onToggleRun: handlePomodoroToggleSwitch,
            onToggleFromOverlay: pomodoro.toggleRun,
            onStartFocus: handleStartFocusFromWidget,
            onReset: pomodoro.reset,
          }}
          onExitFocusOverlay={handleExitFocusOverlay}
          onFocusClockStyleChange={handleFocusClockStyleChange}
          onCollapseToPill={() => setPanelOpen(false)}
          onNotify={(msg) => notify(msg)}
          onDismissNotice={dismissNotice}
          onUndoLastAction={undoLastAction}
          onConfigChange={updateWidgetConfig}
          onResetWidgetConfig={resetWidgetConfig}
          onHideWidget={hideWidget}
          onRemoveWidget={removeWidget}
          onApplyPreset={applyAppearancePreset}
          onBgModeChange={(bgMode) => updateAppearance({ bgMode }, true)}
          onUploadWallpaper={(file) => void handleSelectWallpaperFile(file)}
          onClearWallpaper={clearCustomWallpaper}
          onWallpaperScrimChange={(wallpaperScrim) =>
            updateAppearance({ wallpaperScrim })
          }
          onGlassAlphaChange={(glassAlpha) => updateAppearance({ glassAlpha })}
          onGlassBlurChange={(glassBlur) => updateAppearance({ glassBlur })}
          onAccentChange={(accentColor) => updateAppearance({ accentColor }, true)}
          onFrameChange={(frameId) => updateAppearance({ frameId }, true)}
          onUploadCustomFrame={(file) => void uploadCustomFrameFile(file)}
          onCustomFramePlacementChange={(customFramePlacement) =>
            updateAppearance({ customFramePlacement }, true)
          }
          onClearCustomFrame={() =>
            updateAppearance({ frameId: 'none', customFrameDataUrl: null }, true)
          }
          onAmbientEffectChange={(ambientEffect) =>
            updateAppearance({ ambientEffect }, true)
          }
          onBatterySaverChange={(batterySaver) =>
            updateAppearance({ batterySaver }, true)
          }
          onHeaderGreetingChange={(headerGreeting) =>
            updateAppearance({ headerGreeting })
          }
          onShowHeaderGreetingChange={(showHeaderGreeting) =>
            updateAppearance({ showHeaderGreeting }, true)
          }
          onFontPresetChange={(fontPreset) => updateAppearance({ fontPreset }, true)}
          onDensityChange={(density) => updateAppearance({ density }, true)}
          onMoveWidget={moveWidgetOrder}
          onToggleVisibility={toggleWidgetVisibility}
          onCompleteOnboarding={completeOnboarding}
          onOpenAddWidget={() => setAddDrawerOpen(true)}
          onOpenTemplates={() => setTemplateModalOpen(true)}
          onOpenExportImport={() => setExportImportOpen(true)}
        />

        {!isEmbed ? (
          <MiniPill
            panelOpen={panelOpen}
            temperatureText={pillTempText}
            fuelText={pillFuelText}
            tertiaryText={pillTertiaryText}
            focusText={pomodoro.isRunning ? pomodoro.formattedTime : null}
            onTogglePanel={() => setPanelOpen((prev) => !prev)}
          />
        ) : null}

        <WallpaperCropperModal
          open={Boolean(cropperSourceUrl)}
          sourceUrl={cropperSourceUrl}
          initialScrim={appearance.wallpaperScrim}
          onClose={handleCloseCropper}
          onApply={handleApplyCrop}
        />

        <AddWidgetDrawer
          open={addDrawerOpen}
          widgets={document?.widgets ?? {}}
          onClose={() => setAddDrawerOpen(false)}
          onAddWidget={addWidget}
        />

        <TemplatePickerModal
          open={templateModalOpen}
          onClose={() => setTemplateModalOpen(false)}
          onApplyTemplate={applyTemplate}
        />

        <ExportImportModal
          open={exportImportOpen}
          document={document}
          onClose={() => setExportImportOpen(false)}
          onImportDocument={importDocument}
        />
      </MusicPlayerProvider>
    </main>
  );
}
