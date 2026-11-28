'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { BackdropStage } from '@/components/hud/BackdropStage';
import { CornerHudPanel } from '@/components/hud/CornerHudPanel';
import { MiniPill } from '@/components/hud/MiniPill';
import { AddWidgetDrawer } from '@/components/layout/AddWidgetDrawer';
import { ExportImportModal } from '@/components/layout/ExportImportModal';
import { TemplatePickerModal } from '@/components/layout/TemplatePickerModal';
import { useDashboard } from '@/hooks/useDashboard';
import { usePomodoro } from '@/hooks/usePomodoro';
import { useWidgetQuery } from '@/hooks/useWidgetQuery';
import { VN_EXAM_PRESETS } from '@/lib/domain/exam';
import { getCssVarsForAppearance } from '@/lib/hud/appearance';
import {
  extractRon95Price,
  formatExamCountdownShort,
  type LiveSummaryTelemetry,
} from '@/lib/hud/summaries';
import type { PetrolimexPayload, WeatherPayload } from '@/lib/schemas/api';
import {
  ExamCountdownConfigSchema,
  PetrolimexConfigSchema,
  WeatherConfigSchema,
} from '@/lib/schemas/widgets';

export interface CornerHudRootProps {
  defaultOpen?: boolean;
}

export function CornerHudRoot({ defaultOpen = true }: CornerHudRootProps) {
  const {
    document,
    appearance,
    effectiveWallpaperUrl,
    isLoading,
    notice,
    dismissNotice,
    undoLastAction,
    addWidget,
    removeWidget,
    updateWidgetConfig,
    resetWidgetConfig,
    applyTemplate,
    importDocument,
    updateAppearance,
    setCustomWallpaperFile,
    clearCustomWallpaper,
    moveWidgetOrder,
    toggleWidgetVisibility,
  } = useDashboard();

  const [panelOpen, setPanelOpen] = useState(defaultOpen);
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [exportImportOpen, setExportImportOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const pomodoro = usePomodoro();

  // Global Alt + D keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        event.key.toLowerCase() === 'd'
      ) {
        event.preventDefault();
        setPanelOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Periodic clock for exam countdown summary
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  // Resolve active weather, exam, and petrolimex configs for shared live telemetry + Mini Pill
  const { weatherUrl, weatherUnit, examsList, petrolimexRegion } = useMemo(() => {
    const widgets = document ? Object.values(document.widgets) : [];
    const weatherWidget = widgets.find((w) => w.type === 'weather');
    const examWidget = widgets.find((w) => w.type === 'exam-countdown');
    const fuelWidget = widgets.find((w) => w.type === 'petrolimex');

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

    return {
      weatherUrl: `/api/weather?${params.toString()}`,
      weatherUnit: unit as 'celsius' | 'fahrenheit',
      examsList: exams,
      petrolimexRegion: region as 1 | 2,
    };
  }, [document]);

  const weatherQuery = useWidgetQuery<WeatherPayload>({
    url: weatherUrl,
    enabled: Boolean(document),
  });

  const petrolimexQuery = useWidgetQuery<PetrolimexPayload>({
    url: '/api/petrolimex',
    enabled: Boolean(document),
  });

  const telemetry: LiveSummaryTelemetry = useMemo(
    () => ({
      weather: weatherQuery.data,
      petrolimex: petrolimexQuery.data,
      nowMs,
    }),
    [weatherQuery.data, petrolimexQuery.data, nowMs],
  );

  // Mini Pill live 1-line summary
  const pillTempText = useMemo(() => {
    if (!weatherQuery.data) {
      return weatherUnit === 'fahrenheit' ? '--°F' : '--°C';
    }
    const c = weatherQuery.data.current.temperature;
    const val =
      weatherUnit === 'fahrenheit' ? Math.round((c * 9) / 5 + 32) : Math.round(c);
    return `${val}°${weatherUnit === 'fahrenheit' ? 'F' : 'C'}`;
  }, [weatherQuery.data, weatherUnit]);

  const pillExamText = useMemo(
    () => formatExamCountdownShort(examsList, nowMs),
    [examsList, nowMs],
  );

  const pillFuelText = useMemo(() => {
    const price = extractRon95Price(
      petrolimexQuery.data,
      petrolimexRegion === 2 ? 1 : petrolimexRegion, // Mini Pill prioritizes RON95 Vùng 1 per spec
    );
    return price !== null
      ? `${new Intl.NumberFormat('vi-VN').format(price)} đ`
      : '-- đ';
  }, [petrolimexQuery.data, petrolimexRegion]);

  const cssVars = useMemo(
    () => getCssVarsForAppearance(appearance) as CSSProperties,
    [appearance],
  );

  return (
    <main
      aria-label="VN Corner HUD"
      style={cssVars}
      className="relative min-h-dvh w-full overflow-x-clip"
    >
      <BackdropStage
        bgMode={appearance.bgMode}
        wallpaperUrl={effectiveWallpaperUrl}
      />

      <CornerHudPanel
        open={panelOpen}
        document={document}
        appearance={appearance}
        hasCustomWallpaper={Boolean(effectiveWallpaperUrl)}
        isLoading={isLoading}
        notice={notice}
        telemetry={telemetry}
        pomodoro={{
          formattedTime: pomodoro.formattedTime,
          durationMinutes: pomodoro.durationMinutes,
          isRunning: pomodoro.isRunning,
          canDecrease: pomodoro.canDecrease,
          canIncrease: pomodoro.canIncrease,
          onDecrease: pomodoro.decreaseDuration,
          onIncrease: pomodoro.increaseDuration,
          onToggleRun: pomodoro.toggleRun,
          onReset: pomodoro.reset,
        }}
        onCollapseToPill={() => setPanelOpen(false)}
        onDismissNotice={dismissNotice}
        onUndoLastAction={undoLastAction}
        onConfigChange={updateWidgetConfig}
        onResetWidgetConfig={resetWidgetConfig}
        onRemoveWidget={removeWidget}
        onBgModeChange={(bgMode) => updateAppearance({ bgMode }, true)}
        onUploadWallpaper={(file) => void setCustomWallpaperFile(file)}
        onClearWallpaper={clearCustomWallpaper}
        onGlassAlphaChange={(glassAlpha) => updateAppearance({ glassAlpha })}
        onGlassBlurChange={(glassBlur) => updateAppearance({ glassBlur })}
        onAccentChange={(accentColor) => updateAppearance({ accentColor }, true)}
        onMoveWidget={moveWidgetOrder}
        onToggleVisibility={toggleWidgetVisibility}
        onOpenAddWidget={() => setAddDrawerOpen(true)}
        onOpenTemplates={() => setTemplateModalOpen(true)}
        onOpenExportImport={() => setExportImportOpen(true)}
      />

      <MiniPill
        panelOpen={panelOpen}
        temperatureText={pillTempText}
        examText={pillExamText}
        fuelText={pillFuelText}
        focusText={pomodoro.isRunning ? pomodoro.formattedTime : null}
        onTogglePanel={() => setPanelOpen((prev) => !prev)}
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
    </main>
  );
}
