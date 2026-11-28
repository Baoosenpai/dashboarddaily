'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Activity,
  CalendarClock,
  CloudSun,
  Cpu,
  Fuel,
  GripVertical,
  RefreshCw,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react';
import type { WidgetDefinition } from '@/lib/registry/types';
import { WidgetErrorBoundary } from '@/components/grid/WidgetErrorBoundary';

export type WidgetIconName = WidgetDefinition['iconName'];

interface WidgetShellContextValue {
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  registerRefresh: (fn: (() => Promise<void> | void) | null) => void;
}

const WidgetShellContext = createContext<WidgetShellContextValue | null>(null);

export function useWidgetShell(): WidgetShellContextValue | null {
  return useContext(WidgetShellContext);
}

function renderWidgetIcon(iconName: WidgetIconName) {
  const props = {
    className: 'h-4 w-4 shrink-0 text-[var(--text-secondary)]',
    strokeWidth: 1.5,
    'aria-hidden': true as const,
  };

  switch (iconName) {
    case 'CloudSun':
      return <CloudSun {...props} />;
    case 'CalendarClock':
      return <CalendarClock {...props} />;
    case 'Fuel':
      return <Fuel {...props} />;
    case 'Zap':
      return <Zap {...props} />;
    case 'Activity':
      return <Activity {...props} />;
    case 'Cpu':
      return <Cpu {...props} />;
  }
}

export interface WidgetShellProps {
  title: string;
  iconName: WidgetIconName;
  supportsRefresh?: boolean;
  supportsSettings?: boolean;
  onRemove: () => void;
  onResetConfig?: () => void;
  children: ReactNode;
}

export function WidgetShell({
  title,
  iconName,
  supportsRefresh = false,
  supportsSettings = true,
  onRemove,
  onResetConfig,
  children,
}: WidgetShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshFnRef = useRef<(() => Promise<void> | void) | null>(null);

  const registerRefresh = useCallback((fn: (() => Promise<void> | void) | null) => {
    refreshFnRef.current = fn;
  }, []);

  const handleRefresh = useCallback(async () => {
    const fn = refreshFnRef.current;
    if (!fn || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await fn();
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing]);

  const contextValue = useMemo<WidgetShellContextValue>(
    () => ({
      settingsOpen,
      setSettingsOpen,
      registerRefresh,
    }),
    [settingsOpen, registerRefresh],
  );

  return (
    <section
      aria-label={title}
      className="@container flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2.5">
        <div className="widget-drag-handle flex min-w-0 flex-1 cursor-grab items-center gap-2 select-none active:cursor-grabbing">
          <GripVertical
            className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] opacity-60"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          {renderWidgetIcon(iconName)}
          <h2 className="min-w-0 truncate text-sm font-semibold text-[var(--text-primary)]">
            {title}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-0.5" data-no-drag>
          {supportsRefresh ? (
            <button
              type="button"
              data-no-drag
              onClick={() => void handleRefresh()}
              disabled={isRefreshing}
              aria-label={`Làm mới ${title}`}
              title="Làm mới dữ liệu"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors active:scale-[0.97] disabled:opacity-50 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
              />
            </button>
          ) : null}

          {supportsSettings ? (
            <button
              type="button"
              data-no-drag
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-label={`Cài đặt ${title}`}
              aria-pressed={settingsOpen}
              title={settingsOpen ? 'Đóng cài đặt' : 'Cài đặt widget'}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors active:scale-[0.97] ${
                settingsOpen
                  ? 'bg-[var(--bg-subtle)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          ) : null}

          <button
            type="button"
            data-no-drag
            onClick={onRemove}
            aria-label={`Xóa ${title}`}
            title="Xóa widget"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-red-50 [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-600 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-red-950/50 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-3.5">
        <WidgetErrorBoundary widgetTitle={title} onResetConfig={onResetConfig}>
          <WidgetShellContext.Provider value={contextValue}>
            {children}
          </WidgetShellContext.Provider>
        </WidgetErrorBoundary>
      </div>
    </section>
  );
}
