import { DashboardSizeError, fitsDashboardDocument } from '@/lib/domain/dashboard-size';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import {
  DashboardDocumentSchema,
  type DashboardDocument,
} from '@/lib/schemas/dashboard';
import {
  DASHBOARD_CORRUPTED_BACKUP_KEY,
  DASHBOARD_STORAGE_KEY,
  localDashboardRepository,
  parseStoredDashboard,
} from '@/lib/storage/local-storage-adapter';
import type {
  DashboardRepository,
  DashboardSaveStatus,
  LoadDashboardResult,
  TemplateId,
} from '@/lib/storage/repository';

export const EXTENSION_BRIDGE_TIMEOUT_MS = 1500;
const PENDING_EXTENSION_DOCUMENT_KEY = 'vn_dashboard_extension_pending_v1';
// Older installed panels may still reject writes below the current cap.
// Keep their unsynced copy available to edit/export, not in an endless retry.
const REJECTED_PENDING_KEY = 'vn_dashboard_extension_pending_rejected_v1';
const PANEL_REJECTION_MESSAGE =
  'Bản extension đang dùng đã từ chối cấu hình này. Hãy cập nhật extension hoặc giảm kích thước rồi lưu lại.';

function readPendingDocument(): string | null {
  try {
    return window.localStorage.getItem(PENDING_EXTENSION_DOCUMENT_KEY);
  } catch {
    return null;
  }
}

function clearPendingDocument(serialized: string): void {
  try {
    // An older acknowledgement must not clear a newer save.
    if (readPendingDocument() === serialized) {
      window.localStorage.removeItem(PENDING_EXTENSION_DOCUMENT_KEY);
      window.localStorage.removeItem(REJECTED_PENDING_KEY);
    }
  } catch {
    // Retry reconciliation on the next load if storage becomes available.
  }
}

interface BridgeResponse {
  ok: boolean;
  value?: unknown;
  reason?: 'timeout' | 'unavailable' | 'error' | 'too-large';
}

type BridgeRequestPayload =
  | { type: 'HUD_STORAGE_GET'; key: string }
  | { type: 'HUD_STORAGE_SET'; key: string; value: string }
  | { type: 'HUD_STORAGE_REMOVE'; keys: string[] };

let requestCounter = 0;

function nextBridgeRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  requestCounter += 1;
  return `hud-ext-${Date.now().toString(36)}-${requestCounter}`;
}

export function isEmbeddedInIframe(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return (
      window.self !== window.top &&
      Boolean(window.parent) &&
      window.parent !== window
    );
  } catch {
    return true;
  }
}

export function isTrustedExtensionParentOrigin(origin: string): boolean {
  if (!origin || origin === 'null') {
    return false;
  }
  if (origin.startsWith('chrome-extension://')) {
    return true;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return origin === window.location.origin;
  }
  return false;
}

function resolveParentTargetOrigin(): string {
  if (typeof window === 'undefined') {
    return '*';
  }
  try {
    const ancestor = window.location?.ancestorOrigins?.[0];
    if (ancestor && isTrustedExtensionParentOrigin(ancestor)) {
      return ancestor;
    }
  } catch {
    // Ignore ancestorOrigins access error in non-Chromium environments
  }
  return '*';
}

function coerceStoredString(rawValue: unknown): string | null {
  if (typeof rawValue === 'string') {
    return rawValue;
  }
  if (rawValue !== null && typeof rawValue === 'object') {
    try {
      return JSON.stringify(rawValue);
    } catch {
      return null;
    }
  }
  return null;
}

interface BridgeRuntimeEnv {
  isIframe: () => boolean;
  getParentWindow: () => Window | null;
}

function sendExtensionBridgeRequest(
  payload: BridgeRequestPayload,
  timeoutMs: number,
  env: BridgeRuntimeEnv,
): Promise<BridgeResponse> {
  if (!env.isIframe()) {
    return Promise.resolve({ ok: false, reason: 'unavailable' });
  }

  const parentWindow = env.getParentWindow();
  if (!parentWindow) {
    return Promise.resolve({ ok: false, reason: 'unavailable' });
  }

  return new Promise((resolve) => {
    const requestId = nextBridgeRequestId();
    let settled = false;

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== parentWindow) {
        return;
      }
      if (!isTrustedExtensionParentOrigin(event.origin)) {
        return;
      }
      const data = event.data as Record<string, unknown> | null;
      if (
        !data ||
        typeof data !== 'object' ||
        data.type !== 'HUD_STORAGE_RESULT' ||
        data.requestId !== requestId
      ) {
        return;
      }
      cleanup();
      if (data.ok === true) {
        resolve({ ok: true, value: data.value ?? null });
      } else {
        // Older panels reported INVALID_PAYLOAD for oversized SETs. This
        // adapter only sends validated strings and allowlisted storage keys.
        const permanent = payload.type === 'HUD_STORAGE_SET' &&
          (data.error === 'PAYLOAD_TOO_LARGE' || data.error === 'INVALID_PAYLOAD');
        resolve({ ok: false, reason: permanent ? 'too-large' : 'error' });
      }
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve({ ok: false, reason: 'timeout' });
    }, timeoutMs);

    const cleanup = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('message', handleMessage);
    };

    window.addEventListener('message', handleMessage);

    try {
      parentWindow.postMessage(
        { ...payload, requestId },
        resolveParentTargetOrigin(),
      );
    } catch {
      cleanup();
      resolve({ ok: false, reason: 'unavailable' });
    }
  });
}

export function createExtensionStorageRepository(options?: {
  timeoutMs?: number;
  isIframe?: () => boolean;
  getParentWindow?: () => Window | null;
}): DashboardRepository {
  const timeoutMs = options?.timeoutMs ?? EXTENSION_BRIDGE_TIMEOUT_MS;
  const env: BridgeRuntimeEnv = {
    isIframe: options?.isIframe ?? isEmbeddedInIframe,
    getParentWindow:
      options?.getParentWindow ??
      (() => (typeof window !== 'undefined' ? window.parent : null)),
  };
  let bridgeUnavailable = false;
  let lastWrite = Promise.resolve();

  const canUseBridge = () => env.isIframe() && !bridgeUnavailable;

  function queueWrite<T>(operation: () => Promise<T>): Promise<T> {
    const result = lastWrite.then(operation);
    lastWrite = result.then(() => {}, () => {});
    return result;
  }

  async function writeToExtension(serialized: string): Promise<boolean> {
    if (!canUseBridge()) return false;
    const res = await sendExtensionBridgeRequest(
      { type: 'HUD_STORAGE_SET', key: DASHBOARD_STORAGE_KEY, value: serialized },
      timeoutMs,
      env,
    );
    if (res.ok) {
      clearPendingDocument(serialized);
    } else if (res.reason === 'too-large') {
      try {
        if (readPendingDocument() === serialized) {
          window.localStorage.setItem(REJECTED_PENDING_KEY, '1');
        }
      } catch {
        // If browser storage is full, still report the actual bridge refusal.
      }
      throw new DashboardSizeError(PANEL_REJECTION_MESSAGE);
    } else if (res.reason === 'timeout' || res.reason === 'unavailable') {
      bridgeUnavailable = true;
    }
    return res.ok;
  }

  return {
    async loadDocument(): Promise<LoadDashboardResult> {
      if (env.isIframe()) {
        const pendingDoc = await queueWrite(async () => {
          const pending = readPendingDocument();
          if (pending === null) return null;
          const document = parseStoredDashboard(pending);
          if (!document) return null;
          try {
            if (!fitsDashboardDocument(pending)) throw new DashboardSizeError();
            if (window.localStorage.getItem(REJECTED_PENDING_KEY)) {
              throw new DashboardSizeError(PANEL_REJECTION_MESSAGE);
            }
            await writeToExtension(pending);
            return { document };
          } catch (error) {
            if (!(error instanceof DashboardSizeError)) throw error;
            // Keep the user's old local copy recoverable, but never send an
            // oversized pending value to the extension on every reopen.
            return { document, notice: error.message };
          }
        });
        if (pendingDoc) {
          return {
            document: {
              ...pendingDoc.document,
              hasCompletedOnboarding: pendingDoc.document.hasCompletedOnboarding ?? true,
            },
            notice: pendingDoc.notice,
          };
        }
      }

      if (!canUseBridge()) {
        return localDashboardRepository.loadDocument();
      }

      const res = await sendExtensionBridgeRequest(
        { type: 'HUD_STORAGE_GET', key: DASHBOARD_STORAGE_KEY },
        timeoutMs,
        env,
      );

      if (!res.ok) {
        if (res.reason === 'timeout' || res.reason === 'unavailable') {
          bridgeUnavailable = true;
        }
        return localDashboardRepository.loadDocument();
      }

      const rawStr = coerceStoredString(res.value);
      if (rawStr === null || rawStr.trim() === '') {
        // Migrate existing localStorage data once if chrome.storage.local starts empty
        let migratedDoc: DashboardDocument | null = null;
        try {
          const localRaw = window.localStorage.getItem(DASHBOARD_STORAGE_KEY);
          if (localRaw && localRaw.trim() !== '') {
            migratedDoc = parseStoredDashboard(localRaw);
          }
        } catch {
          migratedDoc = null;
        }

        const initialDoc: DashboardDocument = migratedDoc
          ? {
              ...migratedDoc,
              hasCompletedOnboarding: migratedDoc.hasCompletedOnboarding ?? true,
            }
          : {
              ...createDashboardFromTemplate('it-life'),
              hasCompletedOnboarding: false,
            };

        try {
          await this.saveDocument(initialDoc);
        } catch (error) {
          if (!(error instanceof DashboardSizeError)) throw error;
          return { document: initialDoc, notice: error.message };
        }
        return { document: initialDoc };
      }

      const validDoc = parseStoredDashboard(rawStr);
      if (!validDoc) {
        await sendExtensionBridgeRequest(
          {
            type: 'HUD_STORAGE_SET',
            key: DASHBOARD_CORRUPTED_BACKUP_KEY,
            value: rawStr,
          },
          timeoutMs,
          env,
        );
        const fallbackDoc: DashboardDocument = {
          ...createDashboardFromTemplate('it-life'),
          hasCompletedOnboarding: false,
        };
        await sendExtensionBridgeRequest(
          {
            type: 'HUD_STORAGE_SET',
            key: DASHBOARD_STORAGE_KEY,
            value: JSON.stringify(fallbackDoc),
          },
          timeoutMs,
          env,
        );
        return {
          document: fallbackDoc,
          recoveredFromCorruption: true,
          notice:
            'Dữ liệu dashboard đã lưu bị lỗi định dạng. Hệ thống đã sao lưu sang vn_dashboard_corrupted_backup và khôi phục về mẫu mặc định.',
        };
      }

      return {
        document: {
          ...validDoc,
          hasCompletedOnboarding: validDoc.hasCompletedOnboarding ?? true,
        },
      };
    },

    async saveDocument(doc: DashboardDocument): Promise<DashboardSaveStatus> {
      const validated = DashboardDocumentSchema.parse(doc);
      if (!env.isIframe()) {
        await localDashboardRepository.saveDocument(validated);
        return;
      }

      const serialized = JSON.stringify(validated);
      if (!fitsDashboardDocument(serialized)) throw new DashboardSizeError();
      const previousPending = readPendingDocument();
      let localSave: { ok: true } | { ok: false; error: unknown };
      try {
        // Keep the latest save even if the panel closes before the bridge replies.
        window.localStorage.removeItem(REJECTED_PENDING_KEY);
        window.localStorage.setItem(PENDING_EXTENSION_DOCUMENT_KEY, serialized);
        localSave = { ok: true };
      } catch (error) {
        localSave = { ok: false, error };
      }

      return queueWrite(async () => {
        const savedInExtension = await writeToExtension(serialized);
        if (!localSave.ok) {
          if (!savedInExtension) throw localSave.error;
          if (previousPending !== null) clearPendingDocument(previousPending);
        }
        if (!savedInExtension) return 'pending' as const;
      });
    },

    async resetToTemplate(templateId: TemplateId): Promise<DashboardDocument> {
      const doc = createDashboardFromTemplate(templateId);
      await this.saveDocument(doc);
      return doc;
    },

    async clearAll(): Promise<void> {
      await lastWrite;
      if (env.isIframe()) {
        const pending = readPendingDocument();
        if (pending !== null) clearPendingDocument(pending);
      }
      if (canUseBridge()) {
        await sendExtensionBridgeRequest(
          {
            type: 'HUD_STORAGE_REMOVE',
            keys: [DASHBOARD_STORAGE_KEY, DASHBOARD_CORRUPTED_BACKUP_KEY],
          },
          timeoutMs,
          env,
        );
      }
      await localDashboardRepository.clearAll();
    },
  };
}

export const extensionDashboardRepository: DashboardRepository =
  createExtensionStorageRepository();
