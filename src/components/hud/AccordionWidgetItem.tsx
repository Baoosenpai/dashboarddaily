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
      className={`border-b transition-colors duration-[180ms] last:border-b-0 ${
        isExpanded
          ? 'border-white/15 bg-white/[0.065]'
          : 'border-white/10 bg-transparent'
      }`}
    >
      <div className="flex items-center gap-1.5 px-3.5 py-2.5">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={bodyId}
          onClick={onToggleExpand}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md py-0.5 text-left transition-[transform,color] duration-[150ms] active:scale-[0.98] [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
        >
          <span className="flex min-w-0 items-center gap-2">
            {renderWidgetIcon(
              iconName,
              `h-4 w-4 shrink-0 transition-colors duration-[150ms] ${
                isExpanded ? 'text-zinc-200' : 'text-zinc-400'
              }`,
            )}
            <span
              className={`truncate text-[13px] font-medium transition-colors duration-[150ms] ${
                isExpanded ? 'text-white' : 'text-zinc-300'
              }`}
            >
              {title}
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-1.5">
            <span className="tabular-nums max-w-[185px] truncate text-[13px] font-semibold text-white">
              {summaryText}
            </span>
            <ChevronDown
              className={`hud-motion h-3.5 w-3.5 text-zinc-400 transition-transform duration-[200ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isExpanded ? 'rotate-180 text-zinc-200' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </span>
        </button>

        {isExpanded ? (
          <div className="flex shrink-0 items-center gap-0.5 border-l border-white/12 pl-1.5">
            {supportsRefresh ? (
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={isRefreshing}
                aria-label={`Làm mới ${title}`}
                title="Làm mới dữ liệu"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] disabled:opacity-50 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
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
                className={`inline-flex h-6 w-6 items-center justify-center rounded transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] ${
                  settingsOpen
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-zinc-400 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white'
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
              className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-red-950/60 [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-400"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        ) : null}
      </div>

      <div
        id={bodyId}
        data-testid={`accordion-body-${instanceId}`}
        aria-hidden={!isExpanded}
        inert={!isExpanded ? true : undefined}
        className={`hud-motion grid transition-[grid-template-rows] duration-[200ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            className={`hud-motion @container min-w-0 px-3.5 pb-3.5 pt-0.5 transition-opacity duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
              isExpanded ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <WidgetErrorBoundary
              widgetTitle={title}
              onResetConfig={onResetConfig}
            >
              <WidgetShellContext.Provider value={contextValue}>
                {children}
              </WidgetShellContext.Provider>
            </WidgetErrorBoundary>
          </div>
        </div>
      </div>
    </article>
  );
}
