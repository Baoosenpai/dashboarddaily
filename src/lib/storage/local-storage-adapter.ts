import { createDashboardFromTemplate } from '@/lib/domain/templates';
import {
  DashboardDocumentSchema,
  type DashboardDocument,
} from '@/lib/schemas/dashboard';
import {
  EvnCalculatorConfigSchema,
  ExamCountdownConfigSchema,
  GoldPriceConfigSchema,
  PcPriceTrackerConfigSchema,
  PersonalMetricsConfigSchema,
  PetrolimexConfigSchema,
  StockWatchlistConfigSchema,
  WeatherConfigSchema,
  YoutubeMusicQueueConfigSchema,
  type WidgetType,
} from '@/lib/schemas/widgets';
import type {
  DashboardRepository,
  LoadDashboardResult,
  TemplateId,
} from '@/lib/storage/repository';
import { hasForbiddenObjectKeys } from '@/lib/security/validators';

export const DASHBOARD_STORAGE_KEY = 'vn_dashboard_doc_v1';
export const DASHBOARD_CORRUPTED_BACKUP_KEY = 'vn_dashboard_corrupted_backup';

function isValidWidgetConfigBySchema(type: WidgetType, config: unknown): boolean {
  switch (type) {
    case 'weather':
      return WeatherConfigSchema.safeParse(config).success;
    case 'gold-price':
      return GoldPriceConfigSchema.safeParse(config).success;
    case 'exam-countdown':
      return ExamCountdownConfigSchema.safeParse(config).success;
    case 'petrolimex':
      return PetrolimexConfigSchema.safeParse(config).success;
    case 'stock-watchlist':
      return StockWatchlistConfigSchema.safeParse(config).success;
    case 'evn-calculator':
      return EvnCalculatorConfigSchema.safeParse(config).success;
    case 'personal-metrics':
      return PersonalMetricsConfigSchema.safeParse(config).success;
    case 'pc-price-tracker':
      return PcPriceTrackerConfigSchema.safeParse(config).success;
    case 'yt-music-queue':
      return YoutubeMusicQueueConfigSchema.safeParse(config).success;
  }
}

function getBrowserStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function parseStoredDashboard(raw: string): DashboardDocument | null {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return null;
  }

  if (hasForbiddenObjectKeys(parsedJson)) {
    return null;
  }

  const parsedDoc = DashboardDocumentSchema.safeParse(parsedJson);
  if (!parsedDoc.success) {
    return null;
  }

  for (const [key, widget] of Object.entries(parsedDoc.data.widgets)) {
    if (key !== widget.instanceId) {
      return null;
    }
    if (!isValidWidgetConfigBySchema(widget.type, widget.config)) {
      return null;
    }
  }

  return parsedDoc.data;
}

function trySetStorageItem(storage: Storage, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore QuotaExceededError / private browsing storage locks during best-effort persistence
  }
}

export const localDashboardRepository: DashboardRepository = {
  async loadDocument(): Promise<LoadDashboardResult> {
    const storage = getBrowserStorage();
    if (!storage) {
      return {
        document: {
          ...createDashboardFromTemplate('it-life'),
          hasCompletedOnboarding: false,
        },
      };
    }

    let raw: string | null = null;
    try {
      raw = storage.getItem(DASHBOARD_STORAGE_KEY);
    } catch {
      return {
        document: {
          ...createDashboardFromTemplate('it-life'),
          hasCompletedOnboarding: false,
        },
      };
    }

    if (raw === null || raw.trim() === '') {
      const initialDoc: DashboardDocument = {
        ...createDashboardFromTemplate('it-life'),
        hasCompletedOnboarding: false,
      };
      trySetStorageItem(storage, DASHBOARD_STORAGE_KEY, JSON.stringify(initialDoc));
      return { document: initialDoc };
    }

    const validDoc = parseStoredDashboard(raw);
    if (!validDoc) {
      trySetStorageItem(storage, DASHBOARD_CORRUPTED_BACKUP_KEY, raw);
      const fallbackDoc: DashboardDocument = {
        ...createDashboardFromTemplate('it-life'),
        hasCompletedOnboarding: false,
      };
      trySetStorageItem(storage, DASHBOARD_STORAGE_KEY, JSON.stringify(fallbackDoc));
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
    const storage = getBrowserStorage();
    if (!storage) {
      return;
    }
    storage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(validated));
  },

  async resetToTemplate(templateId: TemplateId): Promise<DashboardDocument> {
    const doc = createDashboardFromTemplate(templateId);
    await this.saveDocument(doc);
    return doc;
  },

  async clearAll(): Promise<void> {
    const storage = getBrowserStorage();
    if (!storage) {
      return;
    }
    try {
      storage.removeItem(DASHBOARD_STORAGE_KEY);
      storage.removeItem(DASHBOARD_CORRUPTED_BACKUP_KEY);
    } catch {
      // Ignore storage access restriction
    }
  },
};
