'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Frame,
  ImagePlus,
  LayoutTemplate,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CUSTOM_FRAME_PLACEMENTS,
  HUD_FRAME_OPTIONS,
} from '@/components/hud/frames/frame-catalog';
import {
  ACCENT_SWATCHES,
  HUD_VIBE_PRESETS,
} from '@/lib/hud/appearance';
import { getWidgetDefinition } from '@/lib/registry/widget-registry';
import type {
  AmbientEffectId,
  AppearanceAccentColor,
  AppearanceBgMode,
  CustomFramePlacement,
  DashboardAppearance,
  HudDensity,
  HudFontPreset,
  HudFrameId,
  WidgetInstance,
} from '@/lib/schemas/dashboard';

export interface CustomizerTrayProps {
  appearance: DashboardAppearance;
  widgets: Record<string, WidgetInstance>;
  hasCustomWallpaper: boolean;
  onApplyPreset: (
    patch: Partial<DashboardAppearance>,
    presetLabel: string,
  ) => void;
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
  onDeleteWidget: (instanceId: string) => void;
  onOpenAddWidget: () => void;
  onOpenTemplates: () => void;
  onOpenExportImport: () => void;
}

type CustomizerTab = 'appearance' | 'widgets';

const BG_MODE_OPTIONS: ReadonlyArray<{ id: AppearanceBgMode; label: string }> = [
  { id: 'wallpaper', label: 'Hoàng hôn' },
  { id: 'acrylic', label: 'Dark Acrylic' },
  { id: 'midnight', label: 'Xanh đêm' },
];

const CUSTOMIZER_TABS: ReadonlyArray<{ id: CustomizerTab; label: string }> = [
  { id: 'appearance', label: 'Giao diện' },
  { id: 'widgets', label: 'Widget' },
];

const AMBIENT_EFFECT_OPTIONS: ReadonlyArray<{
  id: AmbientEffectId;
  label: string;
}> = [
  { id: 'none', label: 'Tắt' },
  { id: 'starlight', label: 'Sao sáng' },
  { id: 'petals', label: 'Cánh hoa' },
  { id: 'shimmer', label: 'Ánh kính' },
];

const FONT_OPTIONS: ReadonlyArray<{ id: HudFontPreset; label: string }> = [
  { id: 'sans', label: 'Sans' },
  { id: 'mono', label: 'Mono' },
  { id: 'rounded', label: 'Bo tròn' },
];

const DENSITY_OPTIONS: ReadonlyArray<{ id: HudDensity; label: string }> = [
  { id: 'compact', label: 'Gọn' },
  { id: 'comfortable', label: 'Thoáng' },
];

export function CustomizerTray({
  appearance,
  widgets,
  hasCustomWallpaper,
  onApplyPreset,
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
  onDeleteWidget,
  onOpenAddWidget,
  onOpenTemplates,
  onOpenExportImport,
}: CustomizerTrayProps) {
  const [activeTab, setActiveTab] = useState<CustomizerTab>('appearance');
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const frameInputRef = useRef<HTMLInputElement | null>(null);
  const hiddenSet = new Set(appearance.hiddenWidgetIds);

  const handleWallpaperFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadWallpaper(file);
    }
    event.target.value = '';
  };

  const handleFrameFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadCustomFrame(file);
    }
    event.target.value = '';
  };

  return (
    <section
      aria-label="Khay tùy biến giao diện"
      data-testid="customizer-tray"
      className="space-y-3 border-b border-white/12 bg-black/25 px-3.5 py-3"
    >
      {/* Segmented Control Tabs */}
      <div
        role="tablist"
        aria-label="Mục tùy biến"
        className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/30 p-0.5"
      >
        {CUSTOMIZER_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`hud-motion h-7 rounded-md text-xs font-medium transition-[transform,background-color,color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] ${
                active
                  ? 'bg-white/[0.12] text-white shadow-sm'
                  : 'text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'appearance' ? (
        <div role="tabpanel" aria-label="Giao diện" className="space-y-3">
          {/* 1. Vibe Presets (1-click) */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-400">
              Vibe nhanh 1 chạm
            </span>
            <div
              role="group"
              aria-label="Vibe nhanh 1 chạm"
              className="grid grid-cols-2 gap-1.5"
            >
              {HUD_VIBE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => onApplyPreset(preset.patch, preset.label)}
                  className="h-7 rounded-md border border-white/10 bg-white/[0.04] px-2 text-left text-[11px] font-medium text-zinc-200 transition-[transform,background-color,border-color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.08]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Header Greeting */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="hud-header-greeting"
                className="text-xs font-medium text-zinc-400"
              >
                Lời chào Header
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                <input
                  type="checkbox"
                  checked={appearance.showHeaderGreeting}
                  onChange={(e) => onShowHeaderGreetingChange(e.target.checked)}
                  aria-label="Hiện lời chào"
                  className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                />
                <span>Hiện</span>
              </label>
            </div>
            <input
              id="hud-header-greeting"
              type="text"
              maxLength={48}
              value={appearance.headerGreeting}
              onChange={(e) => onHeaderGreetingChange(e.target.value)}
              placeholder="VD: Chào buổi tối, Bảo"
              className="h-7 w-full rounded-md border border-white/12 bg-black/30 px-2.5 text-xs text-white placeholder:text-zinc-500"
            />
          </div>

          {/* 3. Background Mode + Custom Cropped Wallpaper */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400">
                Nền trong thanh 432px
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  onChange={handleWallpaperFileChange}
                  aria-label="Tải ảnh nền riêng"
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => wallpaperInputRef.current?.click()}
                  className="inline-flex h-6 items-center gap-1 rounded border border-white/15 bg-white/[0.05] px-2 text-[11px] font-medium text-white transition-[transform,background-color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10"
                >
                  <ImagePlus className="h-3 w-3" strokeWidth={1.5} />
                  <span>Tải ảnh riêng</span>
                </button>
                {hasCustomWallpaper ? (
                  <button
                    type="button"
                    onClick={onClearWallpaper}
                    aria-label="Xóa ảnh nền riêng"
                    title="Dùng lại nền mặc định"
                    className="inline-flex h-6 items-center justify-center rounded border border-white/15 bg-white/[0.05] px-1.5 text-[11px] text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
                  >
                    <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {BG_MODE_OPTIONS.map((opt) => {
                const active = appearance.bgMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onBgModeChange(opt.id)}
                    className={`h-7 rounded-md border text-xs font-medium transition-[transform,background-color,border-color,color] duration-[150ms] active:scale-[0.97] ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-white'
                        : 'border-white/10 bg-white/[0.04] text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.08] [@media(hover:hover)_and_(pointer:fine)]:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Discord-style Frames */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400">
                <Frame className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Khung trang trí HUD</span>
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={frameInputRef}
                  type="file"
                  accept="image/png,image/webp,image/gif,image/avif"
                  onChange={handleFrameFileChange}
                  aria-label="Tải khung trang trí riêng"
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => frameInputRef.current?.click()}
                  className="inline-flex h-6 items-center gap-1 rounded border border-white/15 bg-white/[0.05] px-2 text-[11px] font-medium text-white active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10"
                >
                  <span>Tải khung PNG/WebP</span>
                </button>
                {appearance.customFrameDataUrl ? (
                  <button
                    type="button"
                    onClick={onClearCustomFrame}
                    aria-label="Xóa khung riêng"
                    title="Xóa khung riêng"
                    className="inline-flex h-6 items-center justify-center rounded border border-white/15 bg-white/[0.05] px-1.5 text-[11px] text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
                  >
                    <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                  </button>
                ) : null}
              </div>
            </div>

            <div
              role="group"
              aria-label="Chọn mẫu khung HUD"
              className="grid grid-cols-4 gap-1"
            >
              {HUD_FRAME_OPTIONS.map((frameOpt) => {
                const active = appearance.frameId === frameOpt.id;
                const disabled =
                  frameOpt.id === 'custom' && !appearance.customFrameDataUrl;
                return (
                  <button
                    key={frameOpt.id}
                    type="button"
                    aria-pressed={active}
                    disabled={disabled}
                    onClick={() => onFrameChange(frameOpt.id)}
                    className={`h-7 truncate rounded border px-1.5 text-[11px] font-medium transition-[transform,background-color,border-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-35 ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-white'
                        : 'border-white/10 bg-white/[0.04] text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.08] [@media(hover:hover)_and_(pointer:fine)]:hover:text-white'
                    }`}
                  >
                    {frameOpt.label}
                  </button>
                );
              })}
            </div>

            {appearance.frameId === 'custom' && appearance.customFrameDataUrl ? (
              <div
                role="group"
                aria-label="Vị trí khung riêng"
                className="grid grid-cols-3 gap-1"
              >
                {CUSTOM_FRAME_PLACEMENTS.map((pos) => {
                  const active = appearance.customFramePlacement === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onCustomFramePlacementChange(pos.id)}
                      className={`h-6 rounded border text-[11px] font-medium ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-white'
                          : 'border-white/10 bg-white/[0.03] text-zinc-400'
                      }`}
                    >
                      {pos.label}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* 5. Ambient Effects + Battery Saver */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Hiệu ứng bên trong</span>
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                <input
                  type="checkbox"
                  checked={appearance.batterySaver}
                  onChange={(e) => onBatterySaverChange(e.target.checked)}
                  aria-label="Chế độ Tiết kiệm pin"
                  className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                />
                <span>Tiết kiệm pin</span>
              </label>
            </div>
            <div
              role="group"
              aria-label="Chọn hiệu ứng bên trong"
              className="grid grid-cols-4 gap-1"
            >
              {AMBIENT_EFFECT_OPTIONS.map((opt) => {
                const active = appearance.ambientEffect === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onAmbientEffectChange(opt.id)}
                    className={`h-7 rounded border text-[11px] font-medium transition-[transform,background-color,border-color,color] duration-[150ms] active:scale-[0.97] ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-white'
                        : 'border-white/10 bg-white/[0.04] text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.08] [@media(hover:hover)_and_(pointer:fine)]:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. Sliders: Glass Alpha, Blur, and Wallpaper Scrim */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <label htmlFor="hud-glass-alpha" className="font-medium text-zinc-400">
                  Đặc kính
                </label>
                <span className="tabular-nums font-medium text-white">
                  {Math.round(appearance.glassAlpha * 100)}%
                </span>
              </div>
              <input
                id="hud-glass-alpha"
                type="range"
                min={45}
                max={92}
                step={1}
                value={Math.round(appearance.glassAlpha * 100)}
                onChange={(event) =>
                  onGlassAlphaChange(Number(event.target.value) / 100)
                }
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <label htmlFor="hud-glass-blur" className="font-medium text-zinc-400">
                  Độ mờ Blur
                </label>
                <span className="tabular-nums font-medium text-white">
                  {appearance.glassBlur}px
                </span>
              </div>
              <input
                id="hud-glass-blur"
                type="range"
                min={8}
                max={36}
                step={1}
                value={appearance.glassBlur}
                onChange={(event) => onGlassBlurChange(Number(event.target.value))}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <label htmlFor="hud-wallpaper-scrim" className="font-medium text-zinc-400">
                  Phủ tối
                </label>
                <span className="tabular-nums font-medium text-white">
                  {Math.round(appearance.wallpaperScrim * 100)}%
                </span>
              </div>
              <input
                id="hud-wallpaper-scrim"
                type="range"
                min={20}
                max={80}
                step={1}
                value={Math.round(appearance.wallpaperScrim * 100)}
                onChange={(event) =>
                  onWallpaperScrimChange(Number(event.target.value) / 100)
                }
              />
            </div>
          </div>

          {/* 7. Font Preset & Density */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-400">
                Kiểu chữ
              </span>
              <div
                role="group"
                aria-label="Chọn kiểu chữ"
                className="grid grid-cols-3 gap-1"
              >
                {FONT_OPTIONS.map((font) => {
                  const active = appearance.fontPreset === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onFontPresetChange(font.id)}
                      className={`h-6 rounded border text-[11px] font-medium ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-white'
                          : 'border-white/10 bg-white/[0.04] text-zinc-400'
                      }`}
                    >
                      {font.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-400">
                Mật độ
              </span>
              <div
                role="group"
                aria-label="Chọn mật độ hiển thị"
                className="grid grid-cols-2 gap-1"
              >
                {DENSITY_OPTIONS.map((d) => {
                  const active = appearance.density === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onDensityChange(d.id)}
                      className={`h-6 rounded border text-[11px] font-medium ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-white'
                          : 'border-white/10 bg-white/[0.04] text-zinc-400'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 8. Accent Color Swatches + Custom Color Picker */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-400">Màu nhấn</span>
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
                    onClick={() => onAccentChange(swatch.color)}
                    className={`h-5 w-5 rounded-full border border-white/25 transition-transform duration-[150ms] active:scale-[0.97] ${
                      active
                        ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-black/40'
                        : '[@media(hover:hover)_and_(pointer:fine)]:hover:scale-110'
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
                onChange={(e) => onAccentChange(e.target.value)}
                className="h-6 w-6 cursor-pointer rounded border border-white/20 bg-transparent p-0"
              />
            </div>
          </div>
        </div>
      ) : (
        <div role="tabpanel" aria-label="Widget" className="space-y-3">
          {/* 1. Widget Order, Visibility & Delete */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-400">
              Sắp xếp &amp; Ẩn/Hiện Widget
            </span>
            <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-white/[0.03]">
              {appearance.widgetOrder.map((instanceId, index) => {
                const instance = widgets[instanceId];
                if (!instance) return null;
                const def = getWidgetDefinition(instance.type);
                const title = instance.title ?? def.title;
                const visible = !hiddenSet.has(instanceId);

                return (
                  <div
                    key={instanceId}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={visible}
                        aria-label={title}
                        onClick={() => onToggleVisibility(instanceId)}
                        className="hud-switch hud-switch-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
                      >
                        <span className="hud-switch-thumb" aria-hidden="true" />
                      </button>
                      <span
                        className={`truncate ${
                          visible ? 'text-white' : 'text-zinc-400 line-through'
                        }`}
                      >
                        {title}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onMoveWidget(instanceId, 'up')}
                        aria-label={`Đưa ${title} lên`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-30 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
                      >
                        <ArrowUp className="h-3 w-3" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        disabled={index === appearance.widgetOrder.length - 1}
                        onClick={() => onMoveWidget(instanceId, 'down')}
                        aria-label={`Đưa ${title} xuống`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-30 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
                      >
                        <ArrowDown className="h-3 w-3" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWidget(instanceId)}
                        aria-label={`Xóa vĩnh viễn ${title}`}
                        title="Xóa vĩnh viễn widget"
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 text-zinc-500 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-red-950/60 [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Quick Actions: Add Widget, Templates & Export/Import JSON */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={onOpenAddWidget}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2.5 text-xs font-medium text-white transition-[transform,border-color,background-color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.09]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Thêm widget</span>
            </button>

            <button
              type="button"
              onClick={onOpenTemplates}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2.5 text-xs font-medium text-white transition-[transform,border-color,background-color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.09]"
            >
              <LayoutTemplate className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.5} />
              <span>Mẫu nhanh</span>
            </button>

            <button
              type="button"
              onClick={onOpenExportImport}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2.5 text-xs font-medium text-white transition-[transform,border-color,background-color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.09]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.5} />
              <span>Xuất / Nhập JSON</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
