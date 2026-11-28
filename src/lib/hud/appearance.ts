import {
  DEFAULT_DASHBOARD_APPEARANCE,
  type AppearanceAccentColor,
  type DashboardAppearance,
  type DashboardDocument,
} from '@/lib/schemas/dashboard';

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

export function resolveAccentTokens(color: AppearanceAccentColor): AccentSwatchOption {
  return (
    ACCENT_SWATCHES.find((swatch) => swatch.color === color) ??
    ACCENT_SWATCHES[0]!
  );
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

  return {
    bgMode: raw?.bgMode ?? DEFAULT_DASHBOARD_APPEARANCE.bgMode,
    customWallpaperDataUrl:
      raw?.customWallpaperDataUrl ??
      DEFAULT_DASHBOARD_APPEARANCE.customWallpaperDataUrl,
    glassAlpha: raw?.glassAlpha ?? DEFAULT_DASHBOARD_APPEARANCE.glassAlpha,
    glassBlur: raw?.glassBlur ?? DEFAULT_DASHBOARD_APPEARANCE.glassBlur,
    accentColor: raw?.accentColor ?? DEFAULT_DASHBOARD_APPEARANCE.accentColor,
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
  };
}
