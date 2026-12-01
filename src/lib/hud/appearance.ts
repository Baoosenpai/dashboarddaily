import {
  DEFAULT_DASHBOARD_APPEARANCE,
  FocusClockStyleSchema,
  HudFrameIdSchema,
  normalizeFocusClockStyle,
  type AppearanceAccentColor,
  type DashboardAppearance,
  type DashboardDocument,
  type FocusClockStyle,
  type HudFontPreset,
} from '@/lib/schemas/dashboard';

export {
  FocusClockStyleSchema,
  HudFrameIdSchema,
  HudFrameIdSchema as HudFrameSchema,
  normalizeFocusClockStyle,
  type FocusClockStyle,
};

export interface AccentSwatchOption {
  color: AppearanceAccentColor;
  label: string;
  soft: string;
  border: string;
  fg: string;
}

export const ACCENT_SWATCHES: readonly AccentSwatchOption[] = [
  {
    color: '#38bdf8',
    label: 'Xanh da trời',
    soft: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.38)',
    fg: '#09090b',
  },
  {
    color: '#34d399',
    label: 'Xanh ngọc',
    soft: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.38)',
    fg: '#09090b',
  },
  {
    color: '#fbbf24',
    label: 'Vàng hổ phách',
    soft: 'rgba(251, 191, 36, 0.14)',
    border: 'rgba(251, 191, 36, 0.38)',
    fg: '#09090b',
  },
  {
    color: '#fb7185',
    label: 'Hồng san hô',
    soft: 'rgba(251, 113, 133, 0.14)',
    border: 'rgba(251, 113, 133, 0.38)',
    fg: '#09090b',
  },
  {
    color: '#f4f4f5',
    label: 'Trắng bạc',
    soft: 'rgba(244, 244, 245, 0.12)',
    border: 'rgba(244, 244, 245, 0.36)',
    fg: '#09090b',
  },
];

export interface HudVibePreset {
  id: 'liquid-glass' | 'win11-acrylic' | 'cat-cozy' | 'dev-mono';
  label: string;
  description: string;
  patch: Partial<DashboardAppearance>;
}

export const HUD_VIBE_PRESETS: readonly HudVibePreset[] = [
  {
    id: 'liquid-glass',
    label: 'Liquid Glass',
    description: 'Kính trong nhẹ kèm ánh quét viền',
    patch: {
      bgMode: 'wallpaper',
      glassAlpha: 0.58,
      glassBlur: 18,
      accentColor: '#38bdf8',
      frameId: 'none',
      ambientEffect: 'shimmer',
      fontPreset: 'sans',
    },
  },
  {
    id: 'win11-acrylic',
    label: 'Win 11 Acrylic',
    description: 'Mica tối sắc nét tối giản',
    patch: {
      bgMode: 'acrylic',
      glassAlpha: 0.78,
      glassBlur: 20,
      accentColor: '#34d399',
      frameId: 'none',
      ambientEffect: 'none',
      fontPreset: 'sans',
    },
  },
  {
    id: 'cat-cozy',
    label: 'Mèo Cozy',
    description: 'Khung 2 bé mèo béo + cánh hoa',
    patch: {
      bgMode: 'wallpaper',
      glassAlpha: 0.68,
      glassBlur: 16,
      accentColor: '#fbbf24',
      frameId: 'cat-duo',
      ambientEffect: 'petals',
      fontPreset: 'rounded',
    },
  },
  {
    id: 'dev-mono',
    label: 'Dev Mono',
    description: 'Khung Cyber HUD + font kỹ thuật',
    patch: {
      bgMode: 'midnight',
      glassAlpha: 0.84,
      glassBlur: 14,
      accentColor: '#34d399',
      frameId: 'cyber-hud',
      ambientEffect: 'none',
      fontPreset: 'mono',
    },
  },
];

function parseHexRgb(hex: string): [number, number, number] | null {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return null;
  }
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function resolveAccentTokens(
  color: AppearanceAccentColor,
): AccentSwatchOption {
  const matched = ACCENT_SWATCHES.find(
    (swatch) => swatch.color.toLowerCase() === color.toLowerCase(),
  );
  if (matched) {
    return matched;
  }

  const rgb = parseHexRgb(color);
  if (!rgb) {
    return ACCENT_SWATCHES[0]!;
  }

  const [r, g, b] = rgb;
  const lum = relativeLuminance(r, g, b);

  return {
    color,
    label: color.toUpperCase(),
    soft: `rgba(${r}, ${g}, ${b}, 0.14)`,
    border: `rgba(${r}, ${g}, ${b}, 0.40)`,
    fg: lum > 0.38 ? '#09090b' : '#fafafa',
  };
}

export function resolveHudFontFamily(preset: HudFontPreset): string {
  switch (preset) {
    case 'mono':
      return '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    case 'rounded':
      return '"Nunito", "Quicksand", "Segoe UI", ui-rounded, system-ui, -apple-system, sans-serif';
    case 'sans':
    default:
      return '"Inter", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
  }
}

/**
 * Normalizes document.appearance with safe backward-compatible defaults
 * and keeps widgetOrder / hiddenWidgetIds synchronized with document.widgets.
 */
export function resolveDashboardAppearance(
  doc: DashboardDocument | null,
): DashboardAppearance {
  const raw = doc?.appearance;
  const widgetIds = doc ? Object.keys(doc.widgets) : [];
  const validSet = new Set(widgetIds);

  const mergedOrder: string[] = [];
  const seen = new Set<string>();

  for (const id of raw?.widgetOrder ?? []) {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id);
      mergedOrder.push(id);
    }
  }
  for (const id of widgetIds) {
    if (!seen.has(id)) {
      seen.add(id);
      mergedOrder.push(id);
    }
  }

  const hiddenWidgetIds = (raw?.hiddenWidgetIds ?? []).filter((id) =>
    validSet.has(id),
  );

  const parsedClockStyle = FocusClockStyleSchema.safeParse(
    raw?.focusClockStyle,
  );

  return {
    bgMode: raw?.bgMode ?? DEFAULT_DASHBOARD_APPEARANCE.bgMode,
    customWallpaperDataUrl:
      raw?.customWallpaperDataUrl ??
      DEFAULT_DASHBOARD_APPEARANCE.customWallpaperDataUrl,
    wallpaperScrim:
      raw?.wallpaperScrim ?? DEFAULT_DASHBOARD_APPEARANCE.wallpaperScrim,
    glassAlpha: raw?.glassAlpha ?? DEFAULT_DASHBOARD_APPEARANCE.glassAlpha,
    glassBlur: raw?.glassBlur ?? DEFAULT_DASHBOARD_APPEARANCE.glassBlur,
    accentColor: raw?.accentColor ?? DEFAULT_DASHBOARD_APPEARANCE.accentColor,
    frameId: raw?.frameId ?? DEFAULT_DASHBOARD_APPEARANCE.frameId,
    customFrameDataUrl:
      raw?.customFrameDataUrl ?? DEFAULT_DASHBOARD_APPEARANCE.customFrameDataUrl,
    customFramePlacement:
      raw?.customFramePlacement ??
      DEFAULT_DASHBOARD_APPEARANCE.customFramePlacement,
    ambientEffect:
      raw?.ambientEffect ?? DEFAULT_DASHBOARD_APPEARANCE.ambientEffect,
    batterySaver:
      raw?.batterySaver ?? DEFAULT_DASHBOARD_APPEARANCE.batterySaver,
    headerGreeting:
      raw?.headerGreeting ?? DEFAULT_DASHBOARD_APPEARANCE.headerGreeting,
    showHeaderGreeting:
      raw?.showHeaderGreeting ??
      DEFAULT_DASHBOARD_APPEARANCE.showHeaderGreeting,
    fontPreset: raw?.fontPreset ?? DEFAULT_DASHBOARD_APPEARANCE.fontPreset,
    density: raw?.density ?? DEFAULT_DASHBOARD_APPEARANCE.density,
    focusClockStyle: parsedClockStyle.success
      ? parsedClockStyle.data
      : DEFAULT_DASHBOARD_APPEARANCE.focusClockStyle,
    widgetOrder: mergedOrder,
    hiddenWidgetIds,
  };
}

export function getCssVarsForAppearance(
  appearance: DashboardAppearance,
): Record<string, string> {
  const swatch = resolveAccentTokens(appearance.accentColor);

  return {
    '--accent': swatch.color,
    '--accent-soft': swatch.soft,
    '--accent-border': swatch.border,
    '--accent-fg': swatch.fg,
    '--accent-primary': swatch.color,
    '--glass-alpha': String(appearance.glassAlpha),
    '--glass-blur': `${appearance.glassBlur}px`,
    '--wallpaper-scrim': String(appearance.wallpaperScrim),
    '--hud-font': resolveHudFontFamily(appearance.fontPreset),
  };
}
