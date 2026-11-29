'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ImagePlus,
  LayoutTemplate,
  Plus,
  Trash2,
} from 'lucide-react';
import { ACCENT_SWATCHES } from '@/lib/hud/appearance';
import { getWidgetDefinition } from '@/lib/registry/widget-registry';
import type {
  AppearanceAccentColor,
  AppearanceBgMode,
  DashboardAppearance,
  WidgetInstance,
} from '@/lib/schemas/dashboard';

export interface CustomizerTrayProps {
  appearance: DashboardAppearance;
  widgets: Record<string, WidgetInstance>;
  hasCustomWallpaper: boolean;
  onBgModeChange: (mode: AppearanceBgMode) => void;
  onUploadWallpaper: (file: File) => void;
  onClearWallpaper: () => void;
  onGlassAlphaChange: (alpha: number) => void;
  onGlassBlurChange: (blur: number) => void;
  onAccentChange: (accent: AppearanceAccentColor) => void;
  onMoveWidget: (instanceId: string, direction: 'up' | 'down') => void;
  onToggleVisibility: (instanceId: string) => void;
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

export function CustomizerTray({
  appearance,
  widgets,
  hasCustomWallpaper,
  onBgModeChange,
  onUploadWallpaper,
  onClearWallpaper,
  onGlassAlphaChange,
  onGlassBlurChange,
  onAccentChange,
  onMoveWidget,
  onToggleVisibility,
  onOpenAddWidget,
  onOpenTemplates,
  onOpenExportImport,
}: CustomizerTrayProps) {
  const [activeTab, setActiveTab] = useState<CustomizerTab>('appearance');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hiddenSet = new Set(appearance.hiddenWidgetIds);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadWallpaper(file);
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
        <div role="tabpanel" aria-label="Giao diện" className="space-y-3.5">
          {/* 1. Background Mode + Custom Wallpaper */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400">
                Nền màn hình
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  onChange={handleFileChange}
                  aria-label="Tải ảnh nền riêng"
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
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

          {/* 2. Sliders: Glass Alpha & Blur */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label
                  htmlFor="hud-glass-alpha"
                  className="font-medium text-zinc-400"
                >
                  Độ đặc kính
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
              <div className="mb-1 flex items-center justify-between text-xs">
                <label
                  htmlFor="hud-glass-blur"
                  className="font-medium text-zinc-400"
                >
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
          </div>

          {/* 3. Accent Color Swatches */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-400">
              Màu nhấn
            </span>
            <div className="flex items-center gap-2" role="group" aria-label="Chọn màu nhấn">
              {ACCENT_SWATCHES.map((swatch) => {
                const active = appearance.accentColor === swatch.color;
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
            </div>
          </div>
        </div>
      ) : (
        <div role="tabpanel" aria-label="Widget" className="space-y-3">
          {/* 1. Widget Order & Visibility */}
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
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={() => onToggleVisibility(instanceId)}
                        className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                      />
                      <span
                        className={`truncate ${
                          visible ? 'text-white' : 'text-zinc-400 line-through'
                        }`}
                      >
                        {title}
                      </span>
                    </label>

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
