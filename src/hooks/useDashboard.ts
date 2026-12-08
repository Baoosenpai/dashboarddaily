'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ImportSaveResult } from '@/lib/domain/contracts';
import { DashboardSizeError } from '@/lib/domain/dashboard-size';
import { applyPomodoroFocusToMetrics } from '@/lib/domain/metrics';
import {
  normalizePersonalMetricsConfig,
  recordCompletedFocusSessionInHistory,
} from '@/lib/personal/metrics';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { resolveDashboardAppearance } from '@/lib/hud/appearance';
import {
  compressCustomFrameFile,
  validateRasterImageFile,
} from '@/lib/hud/image-processor';
import { getWidgetDefinition } from '@/lib/registry/widget-registry';
import {
  DEFAULT_DASHBOARD_APPEARANCE,
  MAX_WALLPAPER_STORAGE_CHARS,
  type Breakpoint,
  type DashboardAppearance,
  type DashboardDocument,
  type GridLayoutItem,
  type ResponsiveLayouts,
  type WidgetInstance,
} from '@/lib/schemas/dashboard';
import {
  PersonalMetricsConfigSchema,
  type WidgetType,
} from '@/lib/schemas/widgets';
import {
  MAX_WALLPAPER_FILE_BYTES,
  hasValidRasterImageMagicBytes,
  isSafeRasterDataUrl,
} from '@/lib/security/validators';
import { extensionDashboardRepository } from '@/lib/storage/extension-storage-adapter';
import { localDashboardRepository } from '@/lib/storage/local-storage-adapter';
import type { TemplateId } from '@/lib/storage/repository';

function dashboardSaveErrorMessage(error: unknown): string {
  return error instanceof DashboardSizeError
    ? error.message
    : 'Không thể lưu cấu hình dashboard vào bộ nhớ trình duyệt.';
}

export interface UseDashboardOptions {
  mode?: 'standalone' | 'embed';
}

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
const SAVE_DEBOUNCE_MS = 300;
const UNDO_NOTICE_TIMEOUT_MS = 5000;

function createInstanceId(type: WidgetType): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${type}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getLayoutBottom(items: readonly GridLayoutItem[]): number {
  return items.reduce((maxY, item) => Math.max(maxY, item.y + item.h), 0);
}

export function useDashboard(options?: UseDashboardOptions) {
  const mode = options?.mode ?? 'standalone';
  const repository = useMemo(
    () =>
      mode === 'embed'
        ? extensionDashboardRepository
        : localDashboardRepository,
    [mode],
  );
  const [document, setDocument] = useState<DashboardDocument | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState<DashboardNotice | null>(null);
  const [sessionWallpaperDataUrl, setSessionWallpaperDataUrl] = useState<
    string | null
  >(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDocRef = useRef<DashboardDocument | null>(null);
  const undoSnapshotRef = useRef<DashboardDocument | null>(null);
  const docRef = useRef<DashboardDocument | null>(null);

  const pushNotice = useCallback(
    (nextNotice: DashboardNotice | null, autoDismissMs?: number) => {
      if (noticeTimerRef.current !== null) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      setNotice(nextNotice);
      if (nextNotice && autoDismissMs && autoDismissMs > 0) {
        noticeTimerRef.current = setTimeout(() => {
          noticeTimerRef.current = null;
          setNotice(null);
        }, autoDismissMs);
      }
    },
    [],
  );

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingDocRef.current;
    if (pending) {
      pendingDocRef.current = null;
      void repository.saveDocument(pending).catch(() => {
        // Best-effort flush during unload
      });
    }
  }, [repository]);

  const scheduleSave = useCallback(
    (nextDoc: DashboardDocument) => {
      pendingDocRef.current = nextDoc;
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        const toPersist = pendingDocRef.current;
        pendingDocRef.current = null;
        if (toPersist) {
          void repository.saveDocument(toPersist).catch((error) => {
            setNotice({
              message: dashboardSaveErrorMessage(error),
              tone: 'error',
            });
          });
        }
      }, SAVE_DEBOUNCE_MS);
    },
    [repository],
  );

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
        void repository.saveDocument(nextDoc).catch((error) => {
          setNotice({
            message: dashboardSaveErrorMessage(error),
            tone: 'error',
          });
        });
      } else {
        scheduleSave(nextDoc);
      }
    },
    [repository, scheduleSave],
  );

  useEffect(() => {
    let active = true;

    void repository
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
      if (noticeTimerRef.current !== null) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      flushPendingSave();
    };
  }, [flushPendingSave, repository]);

  const dismissNotice = useCallback(() => {
    pushNotice(null);
  }, [pushNotice]);

  const appearance = useMemo(
    () => resolveDashboardAppearance(document),
    [document],
  );

  const effectiveWallpaperUrl =
    sessionWallpaperDataUrl ?? appearance.customWallpaperDataUrl;

  const updateAppearance = useCallback(
    (patch: Partial<DashboardAppearance>, immediate = false) => {
      const current = docRef.current;
      if (!current) return;
      const base = resolveDashboardAppearance(current);
      const nextAppearance: DashboardAppearance = {
        ...base,
        ...patch,
      };
      const nextDoc: DashboardDocument = {
        ...current,
        updatedAt: new Date().toISOString(),
        appearance: nextAppearance,
      };
      commitDocument(nextDoc, immediate);
    },
    [commitDocument],
  );

  const setCustomWallpaperFile = useCallback(
    async (file: File) => {
      const allowedMimeTypes = new Set([
        'image/png',
        'image/jpeg',
        'image/jpg',
        'image/webp',
      ]);
      if (!allowedMimeTypes.has(file.type.toLowerCase())) {
        setNotice({
          message: 'Vui lòng chọn tệp ảnh hợp lệ (PNG, JPEG hoặc WebP).',
          tone: 'error',
        });
        return;
      }

      if (file.size > MAX_WALLPAPER_FILE_BYTES) {
        setNotice({
          message: 'Tệp ảnh vượt quá giới hạn tối đa 5 MB.',
          tone: 'error',
        });
        return;
      }

      const magicBuffer = await file
        .slice(0, 12)
        .arrayBuffer()
        .catch(() => null);
      if (!magicBuffer || !hasValidRasterImageMagicBytes(magicBuffer)) {
        setNotice({
          message:
            'Tệp không khớp chữ ký ảnh raster hợp lệ (PNG, JPEG hoặc WebP).',
          tone: 'error',
        });
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
          } else {
            reject(new Error('Invalid image result'));
          }
        };
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      }).catch(() => null);

      if (!dataUrl || !isSafeRasterDataUrl(dataUrl)) {
        setNotice({
          message: 'Không thể đọc tệp ảnh đã chọn.',
          tone: 'error',
        });
        return;
      }

      if (dataUrl.length > MAX_WALLPAPER_STORAGE_CHARS) {
        setSessionWallpaperDataUrl(dataUrl);
        updateAppearance({ bgMode: 'wallpaper', customWallpaperDataUrl: null }, true);
        setNotice({
          message:
            'Ảnh nền vượt giới hạn lưu trữ an toàn (~260 KB), chỉ áp dụng trong phiên hiện tại.',
          tone: 'warning',
        });
        return;
      }

      setSessionWallpaperDataUrl(null);
      updateAppearance({ bgMode: 'wallpaper', customWallpaperDataUrl: dataUrl }, true);
      setNotice({
        message: 'Đã cập nhật ảnh nền riêng.',
        tone: 'info',
      });
    },
    [updateAppearance],
  );

  const clearCustomWallpaper = useCallback(() => {
    setSessionWallpaperDataUrl(null);
    updateAppearance({ customWallpaperDataUrl: null }, true);
  }, [updateAppearance]);

  const applyCroppedWallpaper = useCallback(
    (dataUrl: string, scrim: number) => {
      if (!isSafeRasterDataUrl(dataUrl) || dataUrl.length > MAX_WALLPAPER_STORAGE_CHARS) {
        pushNotice({
          message: 'Ảnh nền sau khi cắt không hợp lệ hoặc vượt dung lượng cho phép.',
          tone: 'error',
        });
        return;
      }
      setSessionWallpaperDataUrl(null);
      updateAppearance(
        {
          bgMode: 'wallpaper',
          customWallpaperDataUrl: dataUrl,
          wallpaperScrim: Math.max(0, Math.min(0.8, scrim)),
        },
        true,
      );
      pushNotice(
        {
          message: 'Đã cắt & cập nhật ảnh nền riêng.',
          tone: 'info',
        },
        UNDO_NOTICE_TIMEOUT_MS,
      );
    },
    [updateAppearance, pushNotice],
  );

  const validateAndPrepareWallpaperCrop = useCallback(
    async (file: File): Promise<string | null> => {
      const check = await validateRasterImageFile(file, MAX_WALLPAPER_FILE_BYTES);
      if (!check.ok) {
        pushNotice({
          message: check.error,
          tone: 'error',
        });
        return null;
      }
      return URL.createObjectURL(file);
    },
    [pushNotice],
  );

  const uploadCustomFrameFile = useCallback(
    async (file: File) => {
      const result = await compressCustomFrameFile(file);
      if (!result.ok) {
        pushNotice({
          message: result.error,
          tone: 'error',
        });
        return;
      }
      updateAppearance(
        {
          frameId: 'custom',
          customFrameDataUrl: result.dataUrl,
        },
        true,
      );
      pushNotice(
        {
          message: 'Đã tải và nén khung trang trí riêng.',
          tone: 'info',
        },
        UNDO_NOTICE_TIMEOUT_MS,
      );
    },
    [updateAppearance, pushNotice],
  );

  const applyAppearancePreset = useCallback(
    (patch: Partial<DashboardAppearance>, presetLabel: string) => {
      updateAppearance(patch, true);
      pushNotice(
        {
          message: `Đã áp dụng preset "${presetLabel}".`,
          tone: 'info',
        },
        UNDO_NOTICE_TIMEOUT_MS,
      );
    },
    [updateAppearance, pushNotice],
  );

  const hideWidget = useCallback(
    (instanceId: string) => {
      const current = docRef.current;
      if (!current) return;
      const target = current.widgets[instanceId];
      if (!target) return;

      undoSnapshotRef.current = current;
      const resolved = resolveDashboardAppearance(current);
      if (resolved.hiddenWidgetIds.includes(instanceId)) {
        return;
      }

      const nextHidden = [...resolved.hiddenWidgetIds, instanceId];
      updateAppearance({ hiddenWidgetIds: nextHidden }, true);

      const def = getWidgetDefinition(target.type);
      pushNotice(
        {
          message: `Đã ẩn widget "${target.title ?? def.title}".`,
          tone: 'info',
          canUndo: true,
        },
        UNDO_NOTICE_TIMEOUT_MS,
      );
    },
    [updateAppearance, pushNotice],
  );

  const moveWidgetOrder = useCallback(
    (instanceId: string, direction: 'up' | 'down') => {
      const current = docRef.current;
      if (!current) return;
      const resolved = resolveDashboardAppearance(current);
      const order = [...resolved.widgetOrder];
      const idx = order.indexOf(instanceId);
      if (idx === -1) return;

      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= order.length) return;

      const currentItem = order[idx]!;
      const swapItem = order[targetIdx]!;
      order[idx] = swapItem;
      order[targetIdx] = currentItem;

      updateAppearance({ widgetOrder: order }, true);
    },
    [updateAppearance],
  );

  const toggleWidgetVisibility = useCallback(
    (instanceId: string) => {
      const current = docRef.current;
      if (!current) return;
      const resolved = resolveDashboardAppearance(current);
      const isHidden = resolved.hiddenWidgetIds.includes(instanceId);
      const nextHidden = isHidden
        ? resolved.hiddenWidgetIds.filter((id) => id !== instanceId)
        : [...resolved.hiddenWidgetIds, instanceId];

      updateAppearance({ hiddenWidgetIds: nextHidden }, true);
    },
    [updateAppearance],
  );

  const addWidget = useCallback(
    (type: WidgetType, initialConfig?: Record<string, unknown>) => {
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

      const resolved = resolveDashboardAppearance(current);

      const nextDoc: DashboardDocument = {
        ...current,
        updatedAt: new Date().toISOString(),
        layouts: nextLayouts,
        widgets: {
          ...current.widgets,
          [instanceId]: {
            instanceId,
            type,
            config:
              initialConfig ?? (def.defaultConfig() as Record<string, unknown>),
          },
        },
        appearance: {
          ...resolved,
          widgetOrder: [...resolved.widgetOrder, instanceId],
          hiddenWidgetIds: resolved.hiddenWidgetIds.filter(
            (id) => id !== instanceId,
          ),
        },
      };

      commitDocument(nextDoc, true);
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

      const resolved = resolveDashboardAppearance(current);

      const nextDoc: DashboardDocument = {
        ...current,
        updatedAt: new Date().toISOString(),
        layouts: nextLayouts,
        widgets: nextWidgets,
        appearance: {
          ...resolved,
          widgetOrder: resolved.widgetOrder.filter((id) => id !== instanceId),
          hiddenWidgetIds: resolved.hiddenWidgetIds.filter(
            (id) => id !== instanceId,
          ),
        },
      };

      const def = getWidgetDefinition(removedWidget.type);
      commitDocument(nextDoc, true);
      setNotice({
        message: `Đã xóa widget "${removedWidget.title ?? def.title}".`,
        tone: 'info',
        canUndo: true,
      });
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

      const freshDoc = await repository.resetToTemplate(templateId);
      const prevAppearance = resolveDashboardAppearance(current);

      const mergedDoc: DashboardDocument = {
        ...freshDoc,
        hasCompletedOnboarding: true,
        appearance: {
          ...prevAppearance,
          widgetOrder: Object.keys(freshDoc.widgets),
          hiddenWidgetIds: [],
        },
      };

      await repository.saveDocument(mergedDoc);
      docRef.current = mergedDoc;
      setDocument(mergedDoc);
      setNotice({
        message: `Đã áp dụng mẫu "${freshDoc.name}".`,
        tone: 'info',
        canUndo: Boolean(current),
      });
    },
    [repository],
  );

  const completeOnboarding = useCallback(
    (selectedTypes: readonly WidgetType[]) => {
      const current = docRef.current;
      const baseItDoc = createDashboardFromTemplate('it-life');
      const baseStudentDoc = createDashboardFromTemplate('student-study');

      const templatePool: WidgetInstance[] = [
        ...Object.values(baseItDoc.widgets),
        ...Object.values(baseStudentDoc.widgets),
      ];

      const orderedTypes: WidgetType[] = ['weather'];
      for (const type of selectedTypes) {
        if (type !== 'weather' && !orderedTypes.includes(type)) {
          orderedTypes.push(type);
        }
      }

      const nextWidgets: Record<string, WidgetInstance> = {};
      const nextLayouts: ResponsiveLayouts = {
        lg: [],
        md: [],
        sm: [],
        xs: [],
        xxs: [],
      };
      const widgetOrder: string[] = [];

      for (const type of orderedTypes) {
        const existingFromCurrent = current
          ? Object.values(current.widgets).find((w) => w.type === type)
          : undefined;
        const fromTemplate = templatePool.find((w) => w.type === type);
        const def = getWidgetDefinition(type);

        const instance: WidgetInstance = existingFromCurrent
          ? existingFromCurrent
          : fromTemplate
            ? { ...fromTemplate }
            : {
                instanceId: createInstanceId(type),
                type,
                title: def.title,
                config: def.defaultConfig() as Record<string, unknown>,
              };

        nextWidgets[instance.instanceId] = instance;
        widgetOrder.push(instance.instanceId);

        for (const bp of BREAKPOINTS) {
          const cols = BREAKPOINT_COLS[bp];
          const currentItems = nextLayouts[bp];
          nextLayouts[bp].push({
            i: instance.instanceId,
            x: 0,
            y: getLayoutBottom(currentItems),
            w: Math.min(def.defaultSize.w, cols),
            h: def.defaultSize.h,
            minW: Math.min(def.minSize.w, cols),
            minH: def.minSize.h,
          });
        }
      }

      const resolved = resolveDashboardAppearance(current);
      const nextDoc: DashboardDocument = {
        ...(current ?? baseItDoc),
        updatedAt: new Date().toISOString(),
        hasCompletedOnboarding: true,
        layouts: nextLayouts,
        widgets: nextWidgets,
        appearance: {
          ...resolved,
          widgetOrder,
          hiddenWidgetIds: [],
        },
      };

      commitDocument(nextDoc, true);
      setNotice({
        message: 'Đã hoàn tất thiết lập nhanh HUD.',
        tone: 'info',
      });
    },
    [commitDocument],
  );

  const reopenOnboarding = useCallback(() => {
    const current = docRef.current;
    if (!current) return;
    commitDocument(
      {
        ...current,
        hasCompletedOnboarding: false,
        updatedAt: new Date().toISOString(),
      },
      true,
    );
  }, [commitDocument]);

  const resetToDefault = useCallback(async () => {
    const current = docRef.current;
    if (current) {
      undoSnapshotRef.current = current;
    }
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingDocRef.current = null;

    const freshDoc = await repository.resetToTemplate('it-life');
    const resetDoc: DashboardDocument = {
      ...freshDoc,
      hasCompletedOnboarding: true,
      updatedAt: new Date().toISOString(),
      appearance: {
        ...DEFAULT_DASHBOARD_APPEARANCE,
        widgetOrder: Object.keys(freshDoc.widgets),
        hiddenWidgetIds: [],
      },
    };

    await repository.saveDocument(resetDoc);
    setSessionWallpaperDataUrl(null);
    docRef.current = resetDoc;
    setDocument(resetDoc);
    pushNotice(
      {
        message: 'Đã đặt lại cấu hình mặc định.',
        tone: 'info',
        canUndo: Boolean(current),
      },
      UNDO_NOTICE_TIMEOUT_MS,
    );
  }, [pushNotice, repository]);

  const importDocument = useCallback(
    async (nextDoc: DashboardDocument): Promise<ImportSaveResult> => {
      const current = docRef.current;
      const imported = {
        ...nextDoc,
        hasCompletedOnboarding: nextDoc.hasCompletedOnboarding ?? true,
        updatedAt: new Date().toISOString(),
      };
      // Preserve an earlier debounced edit before attempting the replacement.
      flushPendingSave();
      try {
        const pending = (await repository.saveDocument(imported)) === 'pending';
        undoSnapshotRef.current = current;
        docRef.current = imported;
        setDocument(imported);
        setSessionWallpaperDataUrl(null);
        setNotice({
          message: pending
            ? 'Đã giữ bản nhập trên máy, đang chờ lưu vào Side Panel. Mở lại panel để thử đồng bộ.'
            : `Đã nhập cấu hình "${nextDoc.name}".`,
          tone: pending ? 'warning' : 'info',
          canUndo: Boolean(current),
        });
        return { ok: true, pending };
      } catch (error) {
        return { ok: false, error: dashboardSaveErrorMessage(error) };
      }
    },
    [flushPendingSave, repository],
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
    pushNotice({
      message: 'Đã hoàn tác thay đổi gần nhất.',
      tone: 'info',
    });
  }, [commitDocument, pushNotice]);

  const logPomodoroFocusSession = useCallback(
    (durationMinutes: number) => {
      if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
        return;
      }

      const current = docRef.current;
      if (!current) {
        pushNotice({
          message: `Hoàn thành phiên Focus ${durationMinutes} phút.`,
          tone: 'info',
        });
        return;
      }

      const now = new Date();
      let updatedMetricName: string | null = null;
      const nextWidgets: Record<string, WidgetInstance> = { ...current.widgets };

      for (const [instanceId, widget] of Object.entries(current.widgets)) {
        if (widget.type !== 'personal-metrics') continue;
        const parsed = PersonalMetricsConfigSchema.safeParse(widget.config);
        if (!parsed.success) continue;

        const normalizedConfig = normalizePersonalMetricsConfig(parsed.data);
        const result = applyPomodoroFocusToMetrics(
          normalizedConfig.metrics,
          durationMinutes,
          now,
        );

        const nextMetricsConfig = recordCompletedFocusSessionInHistory(
          normalizedConfig,
          {
            durationMinutes,
            completedAt: now,
            metricsBefore: normalizedConfig.metrics,
            metricsAfter: result.updated
              ? result.metrics
              : normalizedConfig.metrics,
          },
        );

        nextWidgets[instanceId] = {
          ...widget,
          config: nextMetricsConfig as Record<string, unknown>,
        };

        undoSnapshotRef.current = current;
        const nextDoc: DashboardDocument = {
          ...current,
          updatedAt: now.toISOString(),
          widgets: nextWidgets,
        };
        commitDocument(nextDoc, true);

        if (result.updated && result.matchedMetric) {
          updatedMetricName = result.matchedMetric.name;
          const reachedDailyGoal =
            result.matchedMetric.target !== undefined &&
            result.matchedMetric.target > 0 &&
            result.matchedMetric.value >= result.matchedMetric.target;
          pushNotice({
            message: reachedDailyGoal
              ? `Chúc mừng! Đã cộng +${durationMinutes} phút vào ${updatedMetricName} — Đủ mục tiêu ngày ✓`
              : `Tuyệt vời! Đã cộng +${durationMinutes} phút vào ${updatedMetricName}.`,
            tone: 'info',
            canUndo: true,
          });
        } else {
          pushNotice({
            message: `Tuyệt vời! Đã ghi nhận phiên Focus ${durationMinutes} phút.`,
            tone: 'info',
            canUndo: true,
          });
        }
        return;
      }

      pushNotice({
        message: `Tuyệt vời! Hoàn thành phiên Focus ${durationMinutes} phút.`,
        tone: 'info',
      });
    },
    [commitDocument, pushNotice],
  );

  const notify = useCallback(
    (message: string, tone: DashboardNotice['tone'] = 'info') => {
      pushNotice({ message, tone }, UNDO_NOTICE_TIMEOUT_MS);
    },
    [pushNotice],
  );

  return {
    document,
    appearance,
    effectiveWallpaperUrl,
    isLoading,
    notice,
    notify,
    dismissNotice,
    undoLastAction,
    addWidget,
    removeWidget,
    hideWidget,
    updateWidgetConfig,
    resetWidgetConfig,
    logPomodoroFocusSession,
    applyTemplate,
    completeOnboarding,
    reopenOnboarding,
    resetToDefault,
    importDocument,
    updateAppearance,
    applyAppearancePreset,
    setCustomWallpaperFile,
    validateAndPrepareWallpaperCrop,
    applyCroppedWallpaper,
    clearCustomWallpaper,
    uploadCustomFrameFile,
    moveWidgetOrder,
    toggleWidgetVisibility,
  };
}
