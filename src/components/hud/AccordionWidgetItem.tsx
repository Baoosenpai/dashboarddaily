'use client';

import {
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ArrowLeft,
  ChevronDown,
  EyeOff,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { WidgetErrorBoundary } from '@/components/grid/WidgetErrorBoundary';
import {
  renderWidgetIcon,
  WidgetShellContext,
  type WidgetIconName,
  type WidgetShellContextValue,
} from '@/components/grid/WidgetShell';
import { useOptionalPomodoroTick } from '@/components/hud/PomodoroProvider';
import type { HudDensity } from '@/lib/schemas/dashboard';

function LivePomodoroSummaryText({ baseText }: { baseText: string }) {
  const tick = useOptionalPomodoroTick();
  if (!tick) {
    return <>{baseText}</>;
  }
  if (baseText === 'Đang học') {
    return <>Đang học · {tick.formattedTime}</>;
  }
  return (
    <>
      {tick.formattedTime} · {baseText}
    </>
  );
}

export interface AccordionWidgetItemProps {
  instanceId: string;
  title: string;
  iconName: WidgetIconName;
  summaryText: string;
  summaryVisual?: ReactNode;
  livePomodoroSummary?: boolean;
  isExpanded: boolean;
  density?: HudDensity;
  supportsRefresh?: boolean;
  supportsSettings?: boolean;
  onToggleExpand: ((instanceId: string) => void) | (() => void);
  onHide?: ((instanceId: string) => void) | (() => void);
  onRemove?: ((instanceId: string) => void) | (() => void);
  onResetConfig?: ((instanceId: string) => void) | (() => void);
  children: ReactNode;
}

function AccordionWidgetItemBase({
  instanceId,
  title,
  iconName,
  summaryText,
  summaryVisual,
  livePomodoroSummary = false,
  isExpanded,
  density = 'comfortable',
  supportsRefresh = false,
  supportsSettings = true,
  onToggleExpand,
  onHide,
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

  const handleToggleClick = useCallback(() => {
    if (isExpanded) {
      setSettingsOpen(false);
    }
    onToggleExpand(instanceId);
  }, [isExpanded, onToggleExpand, instanceId]);

  const handleHideClick = useCallback(() => {
    setSettingsOpen(false);
    if (onHide) {
      onHide(instanceId);
      return;
    }
    onRemove?.(instanceId);
  }, [onHide, onRemove, instanceId]);

  const handleResetClick = useCallback(() => {
    onResetConfig?.(instanceId);
  }, [onResetConfig, instanceId]);

  const contextValue = useMemo<WidgetShellContextValue>(
    () => ({
      settingsOpen,
      setSettingsOpen,
      registerRefresh,
    }),
    [settingsOpen, registerRefresh],
  );

  const bodyId = `hud-widget-body-${instanceId}`;
  const headerPaddingClass =
    density === 'compact'
      ? 'px-3 py-1.5'
      : density === 'balanced'
        ? 'px-3 py-2'
        : 'px-3.5 py-2.5';
  const bodyPaddingClass =
    density === 'compact'
      ? 'px-3 pb-2 pt-0.5'
      : density === 'balanced'
        ? 'px-3 pb-3 pt-0.5'
        : 'px-3.5 pb-3.5 pt-0.5';

  return (
    <article
      data-testid={`accordion-widget-${instanceId}`}
      className={`border-b transition-colors duration-[180ms] last:border-b-0 ${
        isExpanded
          ? 'border-white/15 bg-white/[0.065]'
          : 'border-white/10 bg-transparent'
      }`}
    >
      <div className={`flex items-center gap-1.5 ${headerPaddingClass}`}>
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={bodyId}
          onClick={handleToggleClick}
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
            {summaryVisual}
            <span className="tabular-nums max-w-[185px] truncate text-[13px] font-semibold text-white">
              {livePomodoroSummary ? (
                <LivePomodoroSummaryText baseText={summaryText} />
              ) : (
                summaryText
              )}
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
            {settingsOpen ? (
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label={`Xong cài đặt ${title}`}
                className="inline-flex h-6 items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 text-[11px] font-medium text-white transition-[transform,background-color] duration-[150ms] active:scale-[0.97]"
              >
                <ArrowLeft className="h-3 w-3" strokeWidth={1.75} />
                <span>Xong</span>
              </button>
            ) : (
              <>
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
                    onClick={() => setSettingsOpen(true)}
                    aria-label={`Cài đặt ${title}`}
                    aria-pressed={false}
                    title="Cài đặt widget"
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-[transform,background-color,color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                ) : null}
              </>
            )}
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
        {isExpanded ? (
          <div className="min-h-0 overflow-hidden">
            <div
              className={`hud-motion @container min-w-0 opacity-100 transition-opacity duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${bodyPaddingClass}`}
            >
              <WidgetErrorBoundary
                widgetTitle={title}
                onResetConfig={onResetConfig ? handleResetClick : undefined}
              >
                <WidgetShellContext.Provider value={contextValue}>
                  {children}
                </WidgetShellContext.Provider>

                {settingsOpen ? (
                  <div
                    data-testid={`widget-settings-footer-${instanceId}`}
                    className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5"
                  >
                    <span className="text-[11px] text-zinc-400">
                      Bật lại bất kỳ lúc nào trong Tùy biến
                    </span>
                    <button
                      type="button"
                      onClick={handleHideClick}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-300 transition-[transform,background-color,color,border-color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:border-red-500/40 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-red-950/50 [@media(hover:hover)_and_(pointer:fine)]:hover:text-red-300"
                    >
                      <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Ẩn widget này</span>
                    </button>
                  </div>
                ) : null}
              </WidgetErrorBoundary>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export const AccordionWidgetItem = memo(AccordionWidgetItemBase);
