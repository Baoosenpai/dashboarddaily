'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getWidgetDefinition } from '@/lib/registry/widget-registry';
import type {
  Breakpoint,
  DashboardDocument,
  GridLayoutItem,
  ResponsiveLayouts,
} from '@/lib/schemas/dashboard';
import type { WidgetType } from '@/lib/schemas/widgets';
import { localDashboardRepository } from '@/lib/storage/local-storage-adapter';
import type { TemplateId } from '@/lib/storage/repository';

export interface DashboardNotice {
  message: string;
  tone: 'info' | 'warning' | 'error';
  canUndo?: boolean;
}

const BREAKPOINT_COLS: Record<Breakpoint, number> = {
  lg: 12,
  md: 10,
  sm: 6,
  xs: 4,
  xxs: 2,
};

const BREAKPOINTS: readonly Breakpoint[] = ['lg', 'md', 'sm', 'xs', 'xxs'];
const SAVE_DEBOUNCE_MS = 250;

function createInstanceId(type: WidgetType): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${type}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getLayoutBottom(items: readonly GridLayoutItem[]): number {
  return items.reduce((maxY, item) => Math.max(maxY, item.y + item.h), 0);
}

function areLayoutItemsEqual(a: readonly GridLayoutItem[], b: readonly GridLayoutItem[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (!left || !right) return false;
    if (
      left.i !== right.i ||
      left.x !== right.x ||
      left.y !== right.y ||
      left.w !== right.w ||
      left.h !== right.h ||
      left.minW !== right.minW ||
      left.minH !== right.minH ||
      left.maxW !== right.maxW ||
      left.maxH !== right.maxH ||
      left.static !== right.static
    ) {
      return false;
    }
  }
  return true;
}

function areLayoutsEqual(a: ResponsiveLayouts, b: ResponsiveLayouts): boolean {
  return BREAKPOINTS.every((bp) => areLayoutItemsEqual(a[bp], b[bp]));
}

export function useDashboard() {
  const [document, setDocument] = useState<DashboardDocument | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState<DashboardNotice | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDocRef = useRef<DashboardDocument | null>(null);
  const undoSnapshotRef = useRef<DashboardDocument | null>(null);
  const docRef = useRef<DashboardDocument | null>(null);

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingDocRef.current;
    if (pending) {
      pendingDocRef.current = null;
      void localDashboardRepository.saveDocument(pending).catch(() => {
        // Best-effort flush during unload
      });
    }
  }, []);

  const scheduleSave = useCallback((nextDoc: DashboardDocument) => {
    pendingDocRef.current = nextDoc;
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      const toPersist = pendingDocRef.current;
      pendingDocRef.current = null;
      if (toPersist) {
        void localDashboardRepository.saveDocument(toPersist).catch(() => {
          setNotice({
            message: 'Không thể lưu cấu hình dashboard vào bộ nhớ trình duyệt.',
            tone: 'error',
          });
        });
      }
    }, SAVE_DEBOUNCE_MS);
  }, []);

  const commitDocument = useCallback(
    (nextDoc: DashboardDocument, immediate = false) => {
      docRef.current = nextDoc;
      setDocument(nextDoc);
      if (immediate) {
        if (saveTimerRef.current !== null) {
          clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        pendingDocRef.current = null;
        void localDashboardRepository.saveDocument(nextDoc).catch(() => {
          setNotice({
            message: 'Không thể lưu cấu hình dashboard vào bộ nhớ trình duyệt.',
            tone: 'error',
          });
        });
      } else {
        scheduleSave(nextDoc);
      }
    },
    [scheduleSave],
  );

  useEffect(() => {
    let active = true;

    void localDashboardRepository
      .loadDocument()
      .then((result) => {
        if (!active) return;
        docRef.current = result.document;
        setDocument(result.document);
        if (result.recoveredFromCorruption || result.notice) {
          setNotice({
            message:
              result.notice ??
              'Dữ liệu dashboard trước đó bị hỏng và đã được khôi phục về mẫu mặc định.',
            tone: 'warning',
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setNotice({
          message: 'Không thể đọc cấu hình dashboard từ trình duyệt.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    const handleBeforeUnload = () => {
      flushPendingSave();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      active = false;
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushPendingSave();
    };
  }, [flushPendingSave]);

  const dismissNotice = useCallback(() => {
    setNotice(null);
  }, []);

  const addWidget = useCallback(
    (type: WidgetType) => {
      const current = docRef.current;
      if (!current) return;

      const def = getWidgetDefinition(type);
      const instanceId = createInstanceId(type);
      const nextLayouts: ResponsiveLayouts = {
        lg: [...current.layouts.lg],
        md: [...current.layouts.md],
        sm: [...current.layouts.sm],
        xs: [...current.layouts.xs],
        xxs: [...current.layouts.xxs],
      };

      for (const bp of BREAKPOINTS) {
        const cols = BREAKPOINT_COLS[bp];
        const currentItems = nextLayouts[bp];
        nextLayouts[bp] = [
          ...currentItems,
          {
            i: instanceId,
            x: 0,
            y: getLayoutBottom(currentItems),
            w: Math.min(def.defaultSize.w, cols),
            h: def.defaultSize.h,
            minW: Math.min(def.minSize.w, cols),
            minH: def.minSize.h,
          },
        ];
      }

      const nextDoc: DashboardDocument = {
        ...current,
        updatedAt: new Date().toISOString(),
        layouts: nextLayouts,
        widgets: {
          ...current.widgets,
          [instanceId]: {
            instanceId,
            type,
            config: def.defaultConfig() as Record<string, unknown>,
          },
        },
      };

      commitDocument(nextDoc);
      setNotice({
        message: `Đã thêm widget "${def.title}".`,
        tone: 'info',
      });
    },
    [commitDocument],
  );

  const removeWidget = useCallback(
    (instanceId: string) => {
      const current = docRef.current;
      if (!current) return;
      const removedWidget = current.widgets[instanceId];
      if (!removedWidget) return;

      undoSnapshotRef.current = current;

      const nextWidgets = { ...current.widgets };
      delete nextWidgets[instanceId];

      const nextLayouts: ResponsiveLayouts = {
        lg: current.layouts.lg.filter((item) => item.i !== instanceId),
        md: current.layouts.md.filter((item) => item.i !== instanceId),
        sm: current.layouts.sm.filter((item) => item.i !== instanceId),
        xs: current.layouts.xs.filter((item) => item.i !== instanceId),
        xxs: current.layouts.xxs.filter((item) => item.i !== instanceId),
      };

      const nextDoc: DashboardDocument = {
        ...current,
        updatedAt: new Date().toISOString(),
        layouts: nextLayouts,
        widgets: nextWidgets,
      };

      const def = getWidgetDefinition(removedWidget.type);
      commitDocument(nextDoc);
      setNotice({
        message: `Đã xóa widget "${removedWidget.title ?? def.title}".`,
        tone: 'info',
        canUndo: true,
      });
    },
    [commitDocument],
  );

  const updateLayouts = useCallback(
    (nextLayouts: ResponsiveLayouts) => {
      const current = docRef.current;
      if (!current) return;
      if (areLayoutsEqual(current.layouts, nextLayouts)) return;

      const nextDoc: DashboardDocument = {
        ...current,
        updatedAt: new Date().toISOString(),
        layouts: nextLayouts,
      };
      commitDocument(nextDoc);
    },
    [commitDocument],
  );

  const updateWidgetConfig = useCallback(
    (instanceId: string, nextConfig: unknown) => {
      const current = docRef.current;
      if (!current) return;
      const existing = current.widgets[instanceId];
      if (!existing) return;

      const nextDoc: DashboardDocument = {
        ...current,
        updatedAt: new Date().toISOString(),
        widgets: {
          ...current.widgets,
          [instanceId]: {
            ...existing,
            config: (nextConfig ?? {}) as Record<string, unknown>,
          },
        },
      };
      commitDocument(nextDoc);
    },
    [commitDocument],
  );

  const resetWidgetConfig = useCallback(
    (instanceId: string) => {
      const current = docRef.current;
      if (!current) return;
      const existing = current.widgets[instanceId];
      if (!existing) return;

      const def = getWidgetDefinition(existing.type);
      const nextDoc: DashboardDocument = {
        ...current,
        updatedAt: new Date().toISOString(),
        widgets: {
          ...current.widgets,
          [instanceId]: {
            ...existing,
            config: def.defaultConfig() as Record<string, unknown>,
          },
        },
      };
      commitDocument(nextDoc, true);
      setNotice({
        message: `Đã đặt lại cấu hình mặc định cho "${existing.title ?? def.title}".`,
        tone: 'info',
      });
    },
    [commitDocument],
  );

  const applyTemplate = useCallback(
    async (templateId: TemplateId) => {
      const current = docRef.current;
      if (current) {
        undoSnapshotRef.current = current;
      }
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      pendingDocRef.current = null;

      const freshDoc = await localDashboardRepository.resetToTemplate(templateId);
      docRef.current = freshDoc;
      setDocument(freshDoc);
      setNotice({
        message: `Đã áp dụng mẫu "${freshDoc.name}".`,
        tone: 'info',
        canUndo: Boolean(current),
      });
    },
    [],
  );

  const importDocument = useCallback(
    (nextDoc: DashboardDocument) => {
      const current = docRef.current;
      if (current) {
        undoSnapshotRef.current = current;
      }
      commitDocument(
        {
          ...nextDoc,
          updatedAt: new Date().toISOString(),
        },
        true,
      );
      setNotice({
        message: `Đã nhập cấu hình "${nextDoc.name}".`,
        tone: 'info',
        canUndo: Boolean(current),
      });
    },
    [commitDocument],
  );

  const undoLastAction = useCallback(() => {
    const snapshot = undoSnapshotRef.current;
    if (!snapshot) return;
    undoSnapshotRef.current = null;
    commitDocument(
      {
        ...snapshot,
        updatedAt: new Date().toISOString(),
      },
      true,
    );
    setNotice({
      message: 'Đã hoàn tác thay đổi gần nhất.',
      tone: 'info',
    });
  }, [commitDocument]);

  return {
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
  };
}
