'use client';

import { useState } from 'react';
import { AlertTriangle, Info, Undo2, X } from 'lucide-react';
import { DashboardGrid } from '@/components/grid/DashboardGrid';
import { AddWidgetDrawer } from '@/components/layout/AddWidgetDrawer';
import { ExportImportModal } from '@/components/layout/ExportImportModal';
import { TemplatePickerModal } from '@/components/layout/TemplatePickerModal';
import { TopBar } from '@/components/layout/TopBar';
import { useDashboard } from '@/hooks/useDashboard';

export default function HomePage() {
  const {
    document,
    isLoading,
    notice,
    dismissNotice,
    undoLastAction,
    addWidget,
    removeWidget,
    updateLayouts,
    updateWidgetConfig,
    resetWidgetConfig,
    applyTemplate,
    importDocument,
  } = useDashboard();

  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [exportImportOpen, setExportImportOpen] = useState(false);

  const widgetCount = document ? Object.keys(document.widgets).length : 0;

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopBar
        dashboardName={document?.name}
        widgetCount={widgetCount}
        onOpenAddWidget={() => setAddDrawerOpen(true)}
        onOpenTemplates={() => setTemplateModalOpen(true)}
        onOpenExportImport={() => setExportImportOpen(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        {notice ? (
          <div
            role={notice.tone === 'error' ? 'alert' : 'status'}
            className={`mb-4 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs ${
              notice.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                : notice.tone === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              {notice.tone === 'warning' || notice.tone === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              ) : (
                <Info
                  className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                  strokeWidth={1.5}
                />
              )}
              <span className="truncate">{notice.message}</span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {notice.canUndo ? (
                <button
                  type="button"
                  onClick={undoLastAction}
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
                >
                  <Undo2 className="h-3 w-3" strokeWidth={1.5} />
                  <span>Hoàn tác</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={dismissNotice}
                aria-label="Đóng thông báo"
                className="inline-flex h-6 w-6 items-center justify-center rounded opacity-75 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        ) : null}

        <DashboardGrid
          document={document}
          isLoading={isLoading}
          onLayoutsChange={updateLayouts}
          onConfigChange={updateWidgetConfig}
          onResetWidgetConfig={resetWidgetConfig}
          onRemoveWidget={removeWidget}
          onOpenAddWidget={() => setAddDrawerOpen(true)}
          onOpenTemplates={() => setTemplateModalOpen(true)}
        />
      </main>

      <AddWidgetDrawer
        open={addDrawerOpen}
        widgets={document?.widgets ?? {}}
        onClose={() => setAddDrawerOpen(false)}
        onAddWidget={addWidget}
      />

      <TemplatePickerModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        onApplyTemplate={applyTemplate}
      />

      <ExportImportModal
        open={exportImportOpen}
        document={document}
        onClose={() => setExportImportOpen(false)}
        onImportDocument={importDocument}
      />
    </div>
  );
}
