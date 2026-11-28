'use client';

import {
  ArrowLeftRight,
  LayoutDashboard,
  LayoutTemplate,
  Monitor,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import { useTheme, type ThemePreference } from '@/hooks/useTheme';

export interface TopBarProps {
  dashboardName?: string;
  widgetCount: number;
  onOpenAddWidget: () => void;
  onOpenTemplates: () => void;
  onOpenExportImport: () => void;
}

function getThemeLabel(pref: ThemePreference): string {
  switch (pref) {
    case 'light':
      return 'Sáng';
    case 'dark':
      return 'Tối';
    case 'system':
      return 'Hệ thống';
  }
}

function renderThemeIcon(pref: ThemePreference) {
  const props = {
    className: 'h-4 w-4 shrink-0',
    strokeWidth: 1.5,
    'aria-hidden': true as const,
  };
  switch (pref) {
    case 'light':
      return <Sun {...props} />;
    case 'dark':
      return <Moon {...props} />;
    case 'system':
      return <Monitor {...props} />;
  }
}

export function TopBar({
  dashboardName,
  widgetCount,
  onOpenAddWidget,
  onOpenTemplates,
  onOpenExportImport,
}: TopBarProps) {
  const { theme, mounted, cycleTheme } = useTheme();
  const activeTheme: ThemePreference = mounted ? theme : 'system';
  const themeLabel = getThemeLabel(activeTheme);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <LayoutDashboard
            className="h-4 w-4 shrink-0 text-[var(--text-primary)]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <h1 className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)]">
            VN Dashboard
          </h1>
          {dashboardName ? (
            <span className="hidden truncate border-l border-[var(--border-subtle)] pl-2.5 text-sm text-[var(--text-secondary)] sm:inline">
              {dashboardName}
            </span>
          ) : null}
          <span className="tabular-nums shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
            {widgetCount} widget
          </span>
        </div>

        <nav
          aria-label="Công cụ bảng điều khiển"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            onClick={onOpenAddWidget}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 text-xs font-medium text-white transition-transform active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span>Thêm widget</span>
          </button>

          <button
            type="button"
            onClick={onOpenTemplates}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)]"
          >
            <LayoutTemplate className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.5} />
            <span>Mẫu</span>
          </button>

          <button
            type="button"
            onClick={onOpenExportImport}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.5} />
            <span>Xuất / Nhập</span>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`Chế độ giao diện: ${themeLabel}. Nhấn để chuyển`}
            title={`Giao diện: ${themeLabel}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)]"
          >
            {renderThemeIcon(activeTheme)}
            <span className="hidden sm:inline">{themeLabel}</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
