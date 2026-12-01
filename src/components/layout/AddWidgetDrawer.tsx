'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarClock,
  CloudSun,
  Coins,
  Cpu,
  Fuel,
  Music2,
  Plus,
  Search,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type { WidgetDefinition } from '@/lib/registry/types';
import { WIDGET_REGISTRY } from '@/lib/registry/widget-registry';
import type { WidgetInstance } from '@/lib/schemas/dashboard';
import type { WidgetType } from '@/lib/schemas/widgets';

export interface AddWidgetDrawerProps {
  open: boolean;
  widgets: Record<string, WidgetInstance>;
  onClose: () => void;
  onAddWidget: (type: WidgetType) => void;
}

function renderCatalogIcon(iconName: WidgetDefinition['iconName']) {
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
    case 'Coins':
      return <Coins {...props} />;
    case 'TrendingUp':
      return <TrendingUp {...props} />;
    case 'Music2':
      return <Music2 {...props} />;
  }
}

function DrawerContent({
  widgets,
  onClose,
  onAddWidget,
}: Omit<AddWidgetDrawerProps, 'open'>) {
  const [entered, setEntered] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setEntered(true);
    });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const countsByType = useMemo(() => {
    const counts: Partial<Record<WidgetType, number>> = {};
    for (const item of Object.values(widgets)) {
      counts[item.type] = (counts[item.type] ?? 0) + 1;
    }
    return counts;
  }, [widgets]);

  const definitions = useMemo(() => {
    const all = Object.values(WIDGET_REGISTRY).filter(
      (item) => !item.hiddenFromCatalog,
    );
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return all;
    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(trimmed) ||
        item.description.toLowerCase().includes(trimmed),
    );
  }, [query]);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-widget-drawer-title"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 bg-black/65 backdrop-blur-[2px] transition-opacity duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <aside
        className={`thin-scroll relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#0f131d]/95 text-[#fafafa] backdrop-blur-xl shadow-[-16px_0_48px_rgba(0,0,0,0.65)] overscroll-contain transition-transform duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          entered ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/12 px-4 py-3.5">
          <div>
            <h2
              id="add-widget-drawer-title"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Thêm widget vào HUD
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Chọn công cụ bạn muốn theo dõi hằng ngày.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn kéo thêm widget"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="border-b border-[var(--border-subtle)] px-4 py-2.5">
          <label htmlFor="widget-catalog-search" className="sr-only">
            Tìm kiếm widget
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              id="widget-catalog-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm theo tên hoặc chức năng..."
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-1.5 pr-3 pl-8 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-[var(--border-subtle)]">
          {definitions.length === 0 ? (
            <div className="p-6 text-center text-sm text-[var(--text-secondary)]">
              Không tìm thấy widget phù hợp với &ldquo;{query}&rdquo;.
            </div>
          ) : (
            definitions.map((def) => {
              const existingCount = countsByType[def.type] ?? 0;
              return (
                <div
                  key={def.type}
                  className="flex items-start justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {renderCatalogIcon(def.iconName)}
                      <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {def.title}
                      </h3>
                      {existingCount > 0 ? (
                        <span className="tabular-nums shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                          Đang có {existingCount}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {def.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onAddWidget(def.type);
                      onClose();
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--accent)]"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Thêm</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}

export function AddWidgetDrawer({
  open,
  widgets,
  onClose,
  onAddWidget,
}: AddWidgetDrawerProps) {
  if (!open) return null;
  return (
    <DrawerContent
      widgets={widgets}
      onClose={onClose}
      onAddWidget={onAddWidget}
    />
  );
}
