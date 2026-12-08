'use client';

import type { ImportSaveResult } from '@/lib/domain/contracts';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react';
import {
  CUSTOM_FRAME_PLACEMENTS,
  HUD_FRAME_OPTIONS,
} from '@/components/hud/frames/frame-catalog';
import {
  MAX_DASHBOARD_IMPORT_BYTES,
  MAX_DASHBOARD_IMPORT_KIB,
  parseDashboardImport,
  serializeDashboardExport,
} from '@/lib/domain/export-import';
import {
  ACCENT_SWATCHES,
  resolveHudFontFamily,
} from '@/lib/hud/appearance';
import {
  WIDGET_REGISTRY,
  validateWidgetConfig,
} from '@/lib/registry/widget-registry';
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
} from '@/lib/schemas/dashboard';
import { WidgetTypeSchema, type WidgetType } from '@/lib/schemas/widgets';

export type SettingsTabId = 'appearance' | 'frame-fx' | 'widgets' | 'data';

export interface SettingsViewProps {
  document: DashboardDocument;
  appearance: DashboardAppearance;
  wallpaperUrl: string | null;
  hasCustomWallpaper: boolean;
  isCatFrameEmbed?: boolean;
  frameInsetClass?: string;
  initialTab?: SettingsTabId;
  isModalBlocking?: boolean;
  onClose: () => void;
  onNotify?: (message: string) => void;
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
  onFocusClockStyleChange: (style: FocusClockStyle) => void;
  onAmbientEffectChange: (effect: AmbientEffectId) => void;
  onBatterySaverChange: (enabled: boolean) => void;
  onHeaderGreetingChange: (greeting: string) => void;
  onShowHeaderGreetingChange: (show: boolean) => void;
  onFontPresetChange: (fontPreset: HudFontPreset) => void;
  onDensityChange: (density: HudDensity) => void;
  onMoveWidget: (instanceId: string, direction: 'up' | 'down') => void;
  onToggleVisibility: (instanceId: string) => void;
  onEnableCatalogWidget: (type: WidgetType) => void;
  onImportDocument: (doc: DashboardDocument) => Promise<ImportSaveResult>;
  onReopenOnboarding: () => void;
  onResetToDefault: () => Promise<void> | void;
}

const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: 'appearance', label: 'Giao diện' },
  { id: 'frame-fx', label: 'Khung & FX' },
  { id: 'widgets', label: 'Widget' },
  { id: 'data', label: 'Dữ liệu' },
];

const BG_MODE_OPTIONS: ReadonlyArray<{ id: AppearanceBgMode; label: string }> = [
  { id: 'wallpaper', label: 'Hoàng hôn' },
  { id: 'acrylic', label: 'Dark Acrylic' },
  { id: 'midnight', label: 'Xanh đêm' },
];

const FONT_OPTIONS: ReadonlyArray<{ id: HudFontPreset; label: string }> = [
  { id: 'sans', label: 'Sans' },
  { id: 'mono', label: 'Mono' },
  { id: 'rounded', label: 'Bo tròn' },
];

const DENSITY_OPTIONS: ReadonlyArray<{ id: HudDensity; label: string }> = [
  { id: 'compact', label: 'Gọn' },
  { id: 'balanced', label: 'Cân bằng' },
  { id: 'comfortable', label: 'Thoáng' },
];

const FOCUS_ELEMENT_OPTIONS: ReadonlyArray<{
  id: FocusClockStyle;
  label: string;
}> = [
  { id: 'water', label: 'Water' },
  { id: 'dark', label: 'Dark' },
  { id: 'fire', label: 'Fire' },
];

const AMBIENT_FX_OPTIONS: ReadonlyArray<{
  id: AmbientEffectId;
  label: string;
}> = [
  { id: 'petals', label: 'Cánh hoa' },
  { id: 'fireflies', label: 'Đom đóm' },
  { id: 'none', label: 'Tắt' },
];

const CAT_FRAME_THUMBS: Readonly<Partial<Record<HudFrameId, string>>> = {
  'cat-bsh': '/frames/cat-bsh-top.png',
  'cat-tabby': '/frames/cat-tabby-top.png',
  'cat-duo': '/frames/cat-duo-top.png',
  'meo-8-be': '/frames/meo-8-be/01_top_center_hero.png',
  onepiece: '/frames/onepiece/01_top_chopper_sleep.png',
  spiderman: '/frames/spiderman/01_top_center_spidey_headphones.png',
};

function renderSliderStyle(value: number, min: number, max: number): CSSProperties {
  const ratio = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const clamped = Math.max(0, Math.min(100, ratio));
  return {
    '--slider-progress': `${clamped}%`,
  } as CSSProperties;
}

function FramePreviewVisual({
  frameId,
  customFrameDataUrl,
}: {
  frameId: HudFrameId;
  customFrameDataUrl: string | null;
}) {
  const catThumb = CAT_FRAME_THUMBS[frameId];
  if (catThumb) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={catThumb}
        alt=""
        loading="lazy"
        decoding="async"
        fetchPriority="low"
        draggable={false}
        className="h-7 w-auto object-contain"
      />
    );
  }

  if (frameId === 'custom' && customFrameDataUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={customFrameDataUrl}
        alt=""
        draggable={false}
        className="h-7 max-w-[54px] object-contain"
      />
    );
  }

  if (frameId === 'silver-rose') {
    return (
      <span
        aria-hidden="true"
        className="block h-6 w-10 rounded-md border border-white/15 border-t-2 border-t-zinc-300/75 bg-white/[0.03]"
      />
    );
  }

  if (frameId === 'cyber-hud') {
    return (
      <span
        aria-hidden="true"
        className="block h-6 w-10 rounded-sm border border-[#F5C24E]/40 border-t-2 border-t-[#38bdf8]/80 bg-white/[0.03]"
      />
    );
  }

  if (frameId === 'sakura-dusk') {
    return (
      <span
        aria-hidden="true"
        className="block h-6 w-10 rounded-md border border-pink-300/35 border-t-2 border-t-pink-300/80 bg-white/[0.03]"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="block h-6 w-10 rounded-md border border-dashed border-white/25 bg-white/[0.02]"
    />
  );
}

export function SettingsView({
  document,
  appearance,
  wallpaperUrl,
  hasCustomWallpaper,
  isCatFrameEmbed = false,
  frameInsetClass,
  initialTab = 'appearance',
  isModalBlocking = false,
  onClose,
  onNotify,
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
  onFocusClockStyleChange,
  onAmbientEffectChange,
  onBatterySaverChange,
  onHeaderGreetingChange,
  onShowHeaderGreetingChange,
  onFontPresetChange,
  onDensityChange,
  onMoveWidget,
  onToggleVisibility,
  onEnableCatalogWidget,
  onImportDocument,
  onReopenOnboarding,
  onResetToDefault,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [isSaving, setIsSaving] = useState(false);
  const [exportSaved, setExportSaved] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const frameInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const tabRefs = useRef<Partial<Record<SettingsTabId, HTMLButtonElement | null>>>({});
  const savingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markSavedSoon = useCallback(() => {
    setIsSaving(true);
    if (savingTimerRef.current !== null) {
      clearTimeout(savingTimerRef.current);
    }
    savingTimerRef.current = setTimeout(() => {
      savingTimerRef.current = null;
      setIsSaving(false);
    }, 340);
  }, []);

  useEffect(() => {
    return () => {
      if (savingTimerRef.current !== null) {
        clearTimeout(savingTimerRef.current);
      }
      if (exportTimerRef.current !== null) {
        clearTimeout(exportTimerRef.current);
      }
      if (confirmResetTimerRef.current !== null) {
        clearTimeout(confirmResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isModalBlocking) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalBlocking, onClose]);

  const handleSelectTab = useCallback((nextTab: SettingsTabId) => {
    setActiveTab(nextTab);
    if (nextTab !== 'data') {
      setConfirmReset(false);
      setImportError(null);
      if (confirmResetTimerRef.current !== null) {
        clearTimeout(confirmResetTimerRef.current);
        confirmResetTimerRef.current = null;
      }
    }
  }, []);

  const handleTabListKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const idx = SETTINGS_TABS.findIndex((item) => item.id === activeTab);
      if (idx === -1) return;

      let targetIdx: number | null = null;
      if (event.key === 'ArrowRight') {
        targetIdx = (idx + 1) % SETTINGS_TABS.length;
      } else if (event.key === 'ArrowLeft') {
        targetIdx = (idx - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
      } else if (event.key === 'Home') {
        targetIdx = 0;
      } else if (event.key === 'End') {
        targetIdx = SETTINGS_TABS.length - 1;
      }

      if (targetIdx !== null) {
        event.preventDefault();
        const nextTab = SETTINGS_TABS[targetIdx]!;
        handleSelectTab(nextTab.id);
        tabRefs.current[nextTab.id]?.focus();
      }
    },
    [activeTab, handleSelectTab],
  );

  const handleWallpaperFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      markSavedSoon();
      onUploadWallpaper(file);
    }
    event.target.value = '';
  };

  const handleFrameFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      markSavedSoon();
      onUploadCustomFrame(file);
    }
    event.target.value = '';
  };

  const handleExportJson = () => {
    const jsonText = serializeDashboardExport(document);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = `vn-dashboard-${dateStamp}.json`;
    anchor.click();
    URL.revokeObjectURL(url);

    setExportSaved(true);
    if (exportTimerRef.current !== null) {
      clearTimeout(exportTimerRef.current);
    }
    exportTimerRef.current = setTimeout(() => {
      exportTimerRef.current = null;
      setExportSaved(false);
    }, 1500);
  };

  const handleImportFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || importing) return;

    if (file.size > MAX_DASHBOARD_IMPORT_BYTES) {
      setImportError(
        `Tệp quá lớn (${Math.ceil(file.size / 1024)} KiB). Giới hạn tối đa ${MAX_DASHBOARD_IMPORT_KIB} KiB.`,
      );
      return;
    }

    setImporting(true);
    setImportError(null);
    try {
      const content = await file.text();
      const parsed = parseDashboardImport(content, validateWidgetConfig);
      if (!parsed.ok) {
        setImportError(parsed.error);
        return;
      }
      const saved = await onImportDocument(parsed.document);
      if (!saved.ok) {
        setImportError(saved.error);
        return;
      }
      if (!saved.pending) {
        markSavedSoon();
        if (parsed.warnings.length > 0) onNotify?.(parsed.warnings[0]!);
      }
    } catch {
      setImportError('Không thể đọc hoặc lưu tệp JSON đã chọn.');
    } finally {
      setImporting(false);
    }
  };

  const handleResetButtonClick = async () => {
    if (isResetting) return;
    if (!confirmReset) {
      setConfirmReset(true);
      if (confirmResetTimerRef.current !== null) {
        clearTimeout(confirmResetTimerRef.current);
      }
      confirmResetTimerRef.current = setTimeout(() => {
        confirmResetTimerRef.current = null;
        setConfirmReset(false);
      }, 4000);
      return;
    }

    if (confirmResetTimerRef.current !== null) {
      clearTimeout(confirmResetTimerRef.current);
      confirmResetTimerRef.current = null;
    }
    setConfirmReset(false);
    setIsResetting(true);
    try {
      await onResetToDefault();
      markSavedSoon();
    } finally {
      setIsResetting(false);
    }
  };

  const catalogRows = useMemo(() => {
    const hiddenSet = new Set(appearance.hiddenWidgetIds);
    const rows: Array<{
      key: string;
      type: WidgetType;
      title: string;
      description: string;
      instanceId: string | null;
      enabled: boolean;
      orderIndex: number;
    }> = [];
    const seenTypes = new Set<WidgetType>();
    const existingOrderIds: string[] = [];

    for (const instanceId of appearance.widgetOrder) {
      const instance = document.widgets[instanceId];
      if (!instance) continue;
      const def = WIDGET_REGISTRY[instance.type];
      if (!def) continue;
      existingOrderIds.push(instanceId);
      const isFirstOfType = !seenTypes.has(instance.type);
      seenTypes.add(instance.type);
      rows.push({
        key: isFirstOfType ? instance.type : instanceId,
        type: instance.type,
        title: instance.title ?? def.title,
        description: def.description,
        instanceId,
        enabled: !hiddenSet.has(instanceId),
        orderIndex: existingOrderIds.length - 1,
      });
    }

    for (const type of WidgetTypeSchema.options) {
      if (seenTypes.has(type)) continue;
      const def = WIDGET_REGISTRY[type];
      if (!def) continue;
      rows.push({
        key: type,
        type,
        title: def.title,
        description: def.description,
        instanceId: null,
        enabled: false,
        orderIndex: -1,
      });
    }

    return { rows, existingCount: existingOrderIds.length };
  }, [appearance.hiddenWidgetIds, appearance.widgetOrder, document.widgets]);

  const glassAlphaPct = Math.round(appearance.glassAlpha * 100);
  const wallpaperScrimPct = Math.round(appearance.wallpaperScrim * 100);
  const previewSrc = wallpaperUrl ?? '/wallpaper-sunset.svg';
  const previewGreeting =
    appearance.showHeaderGreeting && appearance.headerGreeting.trim().length > 0
      ? appearance.headerGreeting.trim()
      : null;
  const previewTextShadow =
    hasCustomWallpaper || appearance.glassAlpha < 0.55
      ? '0 1px 3px rgba(0, 0, 0, 0.78)'
      : undefined;

  const presetFrames = HUD_FRAME_OPTIONS.filter((opt) => opt.id !== 'custom');

  return (
    <section
      data-testid="settings-view"
      role="region"
      aria-label="Cài đặt Corner HUD"
      className={`absolute inset-0 z-[25] flex flex-col overflow-hidden bg-[#121016]/90 text-white backdrop-blur-xl ${
        frameInsetClass ?? (isCatFrameEmbed ? 'pt-[64px]' : '')
      }`}
    >
      {/* Fixed Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Quay lại HUD"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-white/10 bg-white/[0.045] px-2 text-xs font-medium text-white/85 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] hover:bg-white/[0.09] hover:text-white focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Quay lại</span>
        </button>

        <h2 className="text-[14px] font-semibold tracking-tight text-white">
          Cài đặt
        </h2>

        <span
          data-testid="settings-save-status"
          aria-live="polite"
          className={`tabular-nums min-w-[60px] text-right text-[11px] font-medium ${
            isSaving ? 'text-[#F5C24E]' : 'text-white/50'
          }`}
        >
          {isSaving ? 'Đang lưu' : 'Đã lưu'}
        </span>
      </header>

      {/* Fixed 4-Tab Bar (Text Only) */}
      <div
        role="tablist"
        aria-label="Nhóm cài đặt"
        onKeyDown={handleTabListKeyDown}
        className="grid shrink-0 grid-cols-4 border-b border-white/10 px-2"
      >
        {SETTINGS_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`settings-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleSelectTab(tab.id)}
              className={`hud-settings-tab h-9 truncate px-1 text-xs font-medium transition-colors duration-[150ms] focus-visible:outline-2 focus-visible:outline-[#F5C24E] focus-visible:-outline-offset-2 ${
                selected
                  ? 'text-[#F5C24E] font-semibold'
                  : 'text-white/55 hover:text-white/85'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div
        role="tabpanel"
        aria-labelledby={`settings-tab-${activeTab}`}
        className="thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-3.5"
      >
        {activeTab === 'appearance' ? (
          <div className="space-y-4">
            {/* 1. Live Preview Mini Card */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Xem trước trực tiếp
              </h3>
              <div
                data-testid="settings-live-preview"
                className="relative h-[116px] overflow-hidden rounded-2xl border border-white/10 bg-[#0c0d11]"
              >
                {appearance.bgMode === 'wallpaper' ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewSrc}
                      alt=""
                      draggable={false}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        backgroundColor: `rgba(9, 9, 11, ${appearance.wallpaperScrim})`,
                      }}
                    />
                  </>
                ) : appearance.bgMode === 'midnight' ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(240px circle at 85% 90%, rgba(56, 189, 248, 0.14), transparent 70%), linear-gradient(155deg, #050912 0%, #0a1426 60%, #070d19 100%)',
                    }}
                  />
                ) : null}

                <div className="relative z-10 flex h-full items-center p-2.5">
                  <div
                    data-testid="settings-preview-card"
                    style={{
                      backgroundColor: `rgba(14, 14, 19, ${appearance.glassAlpha})`,
                      backdropFilter:
                        appearance.glassBlur > 0
                          ? `blur(${appearance.glassBlur}px) saturate(150%)`
                          : 'none',
                      fontFamily: resolveHudFontFamily(appearance.fontPreset),
                      textShadow: previewTextShadow,
                    }}
                    className={`w-full rounded-xl border border-white/15 px-3 ${
                      appearance.density === 'compact'
                        ? 'py-1.5 space-y-1'
                        : appearance.density === 'balanced'
                          ? 'py-2 space-y-1.5'
                          : 'py-2.5 space-y-2'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        data-testid="settings-preview-greeting"
                        className={`truncate text-[11px] font-medium ${
                          previewGreeting ? 'text-[#F5C24E]' : 'text-white/50'
                        }`}
                      >
                        {previewGreeting ?? 'Glassy Corner HUD'}
                      </span>
                      <span className="tabular-nums text-[10px] text-white/55">
                        {glassAlphaPct}% · {appearance.glassBlur}px
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="tabular-nums text-base font-bold leading-none text-white">
                        09:41
                      </span>
                      <span className="tabular-nums text-[11px] font-medium text-white/80">
                        Hà Nội · 26°C
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Personalization & Wallpaper */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Cá nhân hóa &amp; Ảnh nền
              </h3>
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.045] p-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="settings-display-name"
                      className="text-xs font-medium text-white/80"
                    >
                      Tên hiển thị trên HUD
                    </label>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appearance.showHeaderGreeting}
                      aria-label="Hiện lời chào"
                      onClick={() => {
                        markSavedSoon();
                        onShowHeaderGreetingChange(
                          !appearance.showHeaderGreeting,
                        );
                      }}
                      className="hud-switch hud-switch-sm hud-switch-amber focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                    >
                      <span className="hud-switch-thumb" aria-hidden="true" />
                    </button>
                  </div>
                  <input
                    id="settings-display-name"
                    aria-label="Lời chào Header"
                    type="text"
                    maxLength={48}
                    value={appearance.headerGreeting}
                    onChange={(event) => {
                      markSavedSoon();
                      onHeaderGreetingChange(event.target.value);
                    }}
                    placeholder="Ví dụ: Chào buổi sáng, Minh"
                    className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-base text-white placeholder:text-white/35 focus-visible:outline-2 focus-visible:outline-[#F5C24E] sm:text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <div className="min-w-0">
                    <span className="block text-xs font-medium text-white/85">
                      Ảnh nền HUD (432px)
                    </span>
                    <span className="block truncate text-[11px] text-white/45">
                      {hasCustomWallpaper ? 'Đang dùng ảnh riêng' : 'Đang dùng nền mặc định'}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <input
                      ref={wallpaperInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleWallpaperFileChange}
                      aria-label="Tải ảnh nền riêng"
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => wallpaperInputRef.current?.click()}
                      className="inline-flex h-7 items-center rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-medium text-white transition-[transform,background-color] duration-[150ms] active:scale-[0.97] hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                    >
                      Đổi ảnh
                    </button>
                    {hasCustomWallpaper ? (
                      <button
                        type="button"
                        onClick={() => {
                          markSavedSoon();
                          onClearWallpaper();
                        }}
                        aria-label="Xóa ảnh nền riêng"
                        className="inline-flex h-7 items-center rounded-md border border-red-400/25 bg-red-500/10 px-2.5 text-[11px] font-medium text-red-300 transition-[transform,background-color] duration-[150ms] active:scale-[0.97] hover:bg-red-500/20 focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                      >
                        Xóa ảnh
                      </button>
                    ) : null}
                  </div>
                </div>

                <div
                  role="group"
                  aria-label="Chế độ nền HUD"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {BG_MODE_OPTIONS.map((opt) => {
                    const active = appearance.bgMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          markSavedSoon();
                          onBgModeChange(opt.id);
                        }}
                        className={`h-7 rounded-md border text-[11px] font-medium transition-colors duration-[150ms] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                          active
                            ? 'border-[#F5C24E]/60 bg-[#F5C24E]/15 text-[#F5C24E]'
                            : 'border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 3. Glass & Brightness Sliders */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Kính mờ &amp; Độ sáng
              </h3>
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.045] p-3">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label
                      htmlFor="hud-glass-alpha"
                      className="font-medium text-white/80"
                    >
                      Đặc kính
                    </label>
                    <span className="tabular-nums font-semibold text-[#F5C24E]">
                      {glassAlphaPct}%
                    </span>
                  </div>
                  <input
                    id="hud-glass-alpha"
                    type="range"
                    min={0}
                    max={92}
                    step={1}
                    value={glassAlphaPct}
                    aria-valuetext={`${glassAlphaPct}%`}
                    style={renderSliderStyle(glassAlphaPct, 0, 92)}
                    onChange={(event) => {
                      markSavedSoon();
                      onGlassAlphaChange(Number(event.target.value) / 100);
                    }}
                    className="hud-range-slider"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label
                      htmlFor="hud-glass-blur"
                      className="font-medium text-white/80"
                    >
                      Độ mờ Blur
                    </label>
                    <span className="tabular-nums font-semibold text-[#F5C24E]">
                      {appearance.glassBlur}px
                    </span>
                  </div>
                  <input
                    id="hud-glass-blur"
                    type="range"
                    min={0}
                    max={36}
                    step={1}
                    value={appearance.glassBlur}
                    aria-valuetext={`${appearance.glassBlur}px`}
                    style={renderSliderStyle(appearance.glassBlur, 0, 36)}
                    onChange={(event) => {
                      markSavedSoon();
                      onGlassBlurChange(Number(event.target.value));
                    }}
                    className="hud-range-slider"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label
                      htmlFor="hud-wallpaper-scrim"
                      className="font-medium text-white/80"
                    >
                      Phủ tối nền
                    </label>
                    <span className="tabular-nums font-semibold text-[#F5C24E]">
                      {wallpaperScrimPct}%
                    </span>
                  </div>
                  <input
                    id="hud-wallpaper-scrim"
                    type="range"
                    min={0}
                    max={80}
                    step={1}
                    value={wallpaperScrimPct}
                    aria-valuetext={`${wallpaperScrimPct}%`}
                    style={renderSliderStyle(wallpaperScrimPct, 0, 80)}
                    onChange={(event) => {
                      markSavedSoon();
                      onWallpaperScrimChange(Number(event.target.value) / 100);
                    }}
                    className="hud-range-slider"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <span className="text-xs font-medium text-white/80">
                    Màu nhấn HUD
                  </span>
                  <div
                    className="flex items-center gap-2"
                    role="group"
                    aria-label="Chọn màu nhấn"
                  >
                    {ACCENT_SWATCHES.map((swatch) => {
                      const active =
                        appearance.accentColor.toLowerCase() ===
                        swatch.color.toLowerCase();
                      return (
                        <button
                          key={swatch.color}
                          type="button"
                          aria-label={`Màu nhấn ${swatch.label}`}
                          aria-pressed={active}
                          title={swatch.label}
                          onClick={() => {
                            markSavedSoon();
                            onAccentChange(swatch.color);
                          }}
                          className={`h-4 w-4 rounded-full border border-white/25 transition-transform duration-[150ms] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                            active
                              ? 'ring-2 ring-[#F5C24E] ring-offset-2 ring-offset-[#121016]'
                              : ''
                          }`}
                          style={{ backgroundColor: swatch.color }}
                        />
                      );
                    })}
                    <input
                      type="color"
                      aria-label="Chọn màu nhấn tùy ý"
                      title="Chọn màu tùy ý"
                      value={appearance.accentColor}
                      onChange={(event) => {
                        markSavedSoon();
                        onAccentChange(event.target.value);
                      }}
                      className="h-5 w-5 cursor-pointer rounded border border-white/20 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* 4. Typography & Density */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Chữ &amp; Mật độ
              </h3>
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.045] p-3">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-white/80">
                    Kiểu chữ
                  </span>
                  <div
                    role="group"
                    aria-label="Chọn kiểu chữ"
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {FONT_OPTIONS.map((font) => {
                      const active = appearance.fontPreset === font.id;
                      return (
                        <button
                          key={font.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            markSavedSoon();
                            onFontPresetChange(font.id);
                          }}
                          className={`h-7 rounded-md border text-xs font-medium transition-colors duration-[150ms] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                            active
                              ? 'border-[#F5C24E]/60 bg-[#F5C24E]/15 text-[#F5C24E]'
                              : 'border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.07] hover:text-white'
                          }`}
                        >
                          {font.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-white/80">
                    Mật độ hiển thị
                  </span>
                  <div
                    role="group"
                    aria-label="Chọn mật độ hiển thị"
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {DENSITY_OPTIONS.map((opt) => {
                      const active = appearance.density === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            markSavedSoon();
                            onDensityChange(opt.id);
                          }}
                          className={`h-7 rounded-md border text-xs font-medium transition-colors duration-[150ms] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                            active
                              ? 'border-[#F5C24E]/60 bg-[#F5C24E]/15 text-[#F5C24E]'
                              : 'border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.07] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>
        ) : activeTab === 'frame-fx' ? (
          <div className="space-y-4">
            {/* 1. Decorative HUD Frames */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                  Khung trang trí HUD
                </h3>
                {appearance.customFrameDataUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      markSavedSoon();
                      onClearCustomFrame();
                    }}
                    aria-label="Xóa khung riêng"
                    className="text-[11px] font-medium text-red-300 hover:text-red-200 focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                  >
                    Xóa khung riêng
                  </button>
                ) : null}
              </div>

              <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.045] p-3">
                <input
                  ref={frameInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFrameFileChange}
                  aria-label="Tải khung trang trí riêng"
                  className="sr-only"
                />

                <div
                  role="group"
                  aria-label="Chọn mẫu khung HUD"
                  className="grid grid-cols-3 gap-2"
                >
                  {presetFrames.map((frameOpt) => {
                    const active = appearance.frameId === frameOpt.id;
                    return (
                      <button
                        key={frameOpt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          markSavedSoon();
                          onFrameChange(frameOpt.id);
                        }}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-colors duration-[150ms] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                          active
                            ? 'border-[#F5C24E]/65 bg-[#F5C24E]/15 text-[#F5C24E]'
                            : 'border-white/10 bg-white/[0.03] text-white/75 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        <FramePreviewVisual
                          frameId={frameOpt.id}
                          customFrameDataUrl={appearance.customFrameDataUrl}
                        />
                        <span className="w-full truncate text-[11px] font-medium">
                          {frameOpt.label}
                        </span>
                      </button>
                    );
                  })}

                  {appearance.customFrameDataUrl ? (
                    <button
                      type="button"
                      aria-pressed={appearance.frameId === 'custom'}
                      onClick={() => {
                        markSavedSoon();
                        onFrameChange('custom');
                      }}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-colors duration-[150ms] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                        appearance.frameId === 'custom'
                          ? 'border-[#F5C24E]/65 bg-[#F5C24E]/15 text-[#F5C24E]'
                          : 'border-white/10 bg-white/[0.03] text-white/75 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      <FramePreviewVisual
                        frameId="custom"
                        customFrameDataUrl={appearance.customFrameDataUrl}
                      />
                      <span className="w-full truncate text-[11px] font-medium">
                        Khung riêng
                      </span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => frameInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.02] px-2 py-2.5 text-center text-white/65 transition-colors duration-[150ms] active:scale-[0.97] hover:border-[#F5C24E]/50 hover:text-white focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-10 items-center justify-center rounded-md border border-white/15 text-xs font-medium text-white/70"
                    >
                      +
                    </span>
                    <span className="w-full truncate text-[11px] font-medium">
                      Tải lên
                    </span>
                  </button>
                </div>

                {appearance.frameId === 'custom' &&
                appearance.customFrameDataUrl ? (
                  <div
                    role="group"
                    aria-label="Vị trí khung riêng"
                    className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-2.5"
                  >
                    {CUSTOM_FRAME_PLACEMENTS.map((pos) => {
                      const active = appearance.customFramePlacement === pos.id;
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            markSavedSoon();
                            onCustomFramePlacementChange(pos.id);
                          }}
                          className={`h-7 rounded-md border text-[11px] font-medium transition-colors duration-[150ms] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                            active
                              ? 'border-[#F5C24E]/60 bg-[#F5C24E]/15 text-[#F5C24E]'
                              : 'border-white/10 bg-white/[0.03] text-white/65 hover:text-white'
                          }`}
                        >
                          {pos.label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </section>

            {/* 2. Default Focus Mode Element */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Hệ Focus Mode mặc định
              </h3>
              <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-3">
                <div
                  role="group"
                  aria-label="Chọn hệ Focus Mode mặc định"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {FOCUS_ELEMENT_OPTIONS.map((elOpt) => {
                    const active = appearance.focusClockStyle === elOpt.id;
                    return (
                      <button
                        key={elOpt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          markSavedSoon();
                          onFocusClockStyleChange(elOpt.id);
                        }}
                        className={`h-8 rounded-lg border text-xs font-medium transition-colors duration-[150ms] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                          active
                            ? 'border-[#F5C24E]/65 bg-[#F5C24E]/15 text-[#F5C24E] font-semibold'
                            : 'border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        {elOpt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 3. Ambient Background Effects */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Hiệu ứng nền ngoài HUD
              </h3>
              <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.045] p-3">
                <div
                  role="group"
                  aria-label="Chọn hiệu ứng bên trong"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {AMBIENT_FX_OPTIONS.map((fxOpt) => {
                    const active = appearance.ambientEffect === fxOpt.id;
                    return (
                      <button
                        key={fxOpt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          markSavedSoon();
                          onAmbientEffectChange(fxOpt.id);
                        }}
                        className={`h-8 rounded-lg border text-xs font-medium transition-colors duration-[150ms] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                          active
                            ? 'border-[#F5C24E]/65 bg-[#F5C24E]/15 text-[#F5C24E] font-semibold'
                            : 'border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        {fxOpt.label}
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] text-white/50">
                  Tắt để tiết kiệm pin/GPU
                </p>

                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <span className="text-xs font-medium text-white/80">
                    Tiết kiệm pin (tự tạm dừng hiệu ứng)
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={appearance.batterySaver}
                    aria-label="Chế độ Tiết kiệm pin"
                    onClick={() => {
                      markSavedSoon();
                      onBatterySaverChange(!appearance.batterySaver);
                    }}
                    className="hud-switch hud-switch-sm hud-switch-amber focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                  >
                    <span className="hud-switch-thumb" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>
          </div>
        ) : activeTab === 'widgets' ? (
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
              Danh sách 9 Widget
            </h3>
            <div
              data-testid="settings-widget-catalog"
              className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.045]"
            >
              {catalogRows.rows.map((row) => (
                <div
                  key={row.key}
                  data-widget-catalog-type={row.type}
                  className="flex items-center justify-between gap-2 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-xs font-medium ${
                        row.enabled ? 'text-white' : 'text-white/55'
                      }`}
                    >
                      {row.title}
                    </p>
                    <p className="truncate text-[11px] text-white/45">
                      {row.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={!row.instanceId || row.orderIndex <= 0}
                      onClick={() => {
                        if (!row.instanceId) return;
                        markSavedSoon();
                        onMoveWidget(row.instanceId, 'up');
                      }}
                      aria-label={`Đưa ${row.title} lên`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-white/70 transition-colors duration-[150ms] active:scale-[0.95] disabled:opacity-25 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                    >
                      <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      disabled={
                        !row.instanceId ||
                        row.orderIndex >= catalogRows.existingCount - 1
                      }
                      onClick={() => {
                        if (!row.instanceId) return;
                        markSavedSoon();
                        onMoveWidget(row.instanceId, 'down');
                      }}
                      aria-label={`Đưa ${row.title} xuống`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-white/70 transition-colors duration-[150ms] active:scale-[0.95] disabled:opacity-25 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                    >
                      <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={row.enabled}
                      aria-label={row.title}
                      onClick={() => {
                        markSavedSoon();
                        if (row.instanceId) {
                          onToggleVisibility(row.instanceId);
                        } else {
                          onEnableCatalogWidget(row.type);
                        }
                      }}
                      className="hud-switch hud-switch-sm hud-switch-amber ml-1 focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                    >
                      <span className="hud-switch-thumb" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* 1. Backup & Transfer */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Sao lưu &amp; Chuyển máy
              </h3>
              <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.045]">
                <div className="flex items-center justify-between gap-2 px-3 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white">
                      Xuất cấu hình JSON
                    </p>
                    <p className="truncate text-[11px] text-white/45">
                      Tải toàn bộ giao diện &amp; widget về máy
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex h-7 shrink-0 items-center rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-medium text-white transition-[transform,background-color] duration-[150ms] active:scale-[0.97] hover:border-[#F5C24E]/50 hover:text-[#F5C24E] focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                  >
                    {exportSaved ? 'Đã lưu' : 'Tải JSON'}
                  </button>
                </div>

                <div className="space-y-2 px-3 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white">
                        Nhập cấu hình JSON
                      </p>
                      <p className="truncate text-[11px] text-white/45">
                        Khôi phục từ tệp sao lưu (.json tối đa {MAX_DASHBOARD_IMPORT_KIB} KiB)
                      </p>
                    </div>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept=".json,application/json"
                      aria-label="Nhập tệp cấu hình JSON"
                      disabled={importing}
                      onChange={(event) => void handleImportFileChange(event)}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      disabled={importing}
                      className="inline-flex h-7 shrink-0 items-center rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-medium text-white transition-[transform,background-color] duration-[150ms] active:scale-[0.97] hover:border-[#F5C24E]/50 hover:text-[#F5C24E] focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                    >
                      {importing ? 'Đang lưu…' : 'Chọn file'}
                    </button>
                  </div>

                  {importError ? (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-500/35 bg-red-950/50 px-2.5 py-1.5 text-[11px] text-red-200"
                    >
                      {importError}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            {/* 2. System Actions */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Hệ thống
              </h3>
              <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.045]">
                <div className="flex items-center justify-between gap-2 px-3 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white">
                      Hướng dẫn ban đầu
                    </p>
                    <p className="truncate text-[11px] text-white/45">
                      Chọn nhanh lại nhóm widget khởi đầu
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onReopenOnboarding();
                      onClose();
                    }}
                    className="inline-flex h-7 shrink-0 items-center rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-medium text-white transition-[transform,background-color] duration-[150ms] active:scale-[0.97] hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F5C24E]"
                  >
                    Mở lại Onboarding
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white">
                      Đặt lại mặc định
                    </p>
                    <p className="truncate text-[11px] text-white/45">
                      Khôi phục toàn bộ giao diện &amp; widget gốc
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={() => void handleResetButtonClick()}
                    className={`inline-flex h-7 shrink-0 items-center rounded-md border px-2.5 text-[11px] font-medium transition-[transform,background-color,border-color,color] duration-[150ms] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#F5C24E] ${
                      confirmReset
                        ? 'border-red-400/75 bg-red-500/25 text-red-100'
                        : 'border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                    }`}
                  >
                    {confirmReset ? 'Bấm lại để xác nhận' : 'Đặt lại'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </section>
  );
}
