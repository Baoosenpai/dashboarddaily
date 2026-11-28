'use client';

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ChevronDown,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { WidgetErrorBoundary } from '@/components/grid/WidgetErrorBoundary';
import {
  renderWidgetIcon,
  WidgetShellContext,
  type WidgetIconName,
  type WidgetShellContextValue,
} from '@/components/grid/WidgetShell';

export interface AccordionWidgetItemProps {
  instanceId: string;
  title: string;
  iconName: WidgetIconName;
  summaryText: string;
  isExpanded: boolean;
  supportsRefresh?: boolean;
  supportsSettings?: boolean;
  onToggleExpand: () => void;
  onRemove: () => void;
  onResetConfig?: () => void;
  children: ReactNode;
}

export function AccordionWidgetItem({
  instanceId,
  title,
  iconName,
  summaryText,
  isExpanded,
  supportsRefresh = false,
  supportsSettings = true,
  onToggleExpand,
  onRemove,
  onResetConfig,
  children,
}: AccordionWidgetItemProps) {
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

  const bodyId = `hud-widget-body-${instanceId}`;

  return (
    <article
      data-testid={`accordion-widget-${instanceId}`}
      className="border-b border-white/10 last:border-b-0"
    >
      <div className="flex items-center gap-1.5 px-3.5 py-2.5">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={bodyId}
          onClick={onToggleExpand}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md py-0.5 text-left transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
        >
          <span className="flex min-w-0 items-center gap-2">
            {renderWidgetIcon(
              iconName,
              'h-4 w-4 shrink-0 text-[var(--text-secondary)]',
            )}
            <span className="truncate text-[13px] font-medium text-[#fafafa]">
              {title}
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-1.5">
            <span className="tabular-nums max-w-[185px] truncate text-xs font-semibold text-[var(--accent)]">
              {summaryText}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isExpanded ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </span>
        </button>

        {isExpanded ? (
          <div className="flex shrink-0 items-center gap-0.5 border-l border-white/10 pl-1.5">
            {supportsRefresh ? (
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={isRefreshing}
                aria-label={`Làm mới ${title}`}
                title="Làm mới dữ liệu"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] transition-colors active:scale-[0.97] disabled:opacity-50 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-[#fafafa]"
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
                onClick={() => setSettingsOpen((prev) => !prev)}
                aria-label={`Cài đặt ${title}`}
                aria-pressed={settingsOpen}
                title={settingsOpen ? 'Đóng cài đặt' : 'Cài đặt widget'}
                className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors active:scale-[0.97] ${
                  settingsOpen
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-[#fafafa]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            ) : null}

            <button
              type="button"
              onClick={onRemove}
              aria-label={`Xóa ${title}`}
              title="Xóa widget"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-red-950/60 [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        ) : null}
      </div>

      {isExpanded ? (
        <div
          id={bodyId}
          className="@container min-w-0 px-3.5 pb-3.5 pt-0.5"
        >
          <WidgetErrorBoundary widgetTitle={title} onResetConfig={onResetConfig}>
            <WidgetShellContext.Provider value={contextValue}>
              {children}
            </WidgetShellContext.Provider>
          </WidgetErrorBoundary>
        </div>
      ) : null}
    </article>
  );
}
