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
  LoadDashboardResult,
  TemplateId,
} from '@/lib/storage/repository';

export const EXTENSION_BRIDGE_TIMEOUT_MS = 1500;

interface BridgeResponse {
  ok: boolean;
  value?: unknown;
  reason?: 'timeout' | 'unavailable' | 'error';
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
        resolve({ ok: false, reason: 'error' });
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

  const canUseBridge = () => env.isIframe() && !bridgeUnavailable;

  return {
    async loadDocument(): Promise<LoadDashboardResult> {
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

        await sendExtensionBridgeRequest(
          {
            type: 'HUD_STORAGE_SET',
            key: DASHBOARD_STORAGE_KEY,
            value: JSON.stringify(initialDoc),
          },
          timeoutMs,
          env,
        );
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

    async saveDocument(doc: DashboardDocument): Promise<void> {
      const validated = DashboardDocumentSchema.parse(doc);
      if (!canUseBridge()) {
        await localDashboardRepository.saveDocument(validated);
        return;
      }

      const serialized = JSON.stringify(validated);
      const res = await sendExtensionBridgeRequest(
        {
          type: 'HUD_STORAGE_SET',
          key: DASHBOARD_STORAGE_KEY,
          value: serialized,
        },
        timeoutMs,
        env,
      );

      if (!res.ok) {
        if (res.reason === 'timeout' || res.reason === 'unavailable') {
          bridgeUnavailable = true;
        }
        await localDashboardRepository.saveDocument(validated);
      }
    },

    async resetToTemplate(templateId: TemplateId): Promise<DashboardDocument> {
      const doc = createDashboardFromTemplate(templateId);
      await this.saveDocument(doc);
      return doc;
    },

    async clearAll(): Promise<void> {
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
