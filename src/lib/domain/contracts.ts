import type { DashboardDocument } from '@/lib/schemas/dashboard';
import type { TemplateId } from '@/lib/storage/repository';

export interface EvnTierRate {
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  minKwh: number;
  maxKwh: number | null;
  limitKwh: number | null;
  unitPrice: number; // VNĐ/kWh chưa VAT
}

export interface VnCityPreset {
  cityId: string;
  cityName: string;
  lat: number;
  lon: number;
}

export type WeatherIconKey =
  | 'sun'
  | 'cloud-sun'
  | 'cloud'
  | 'fog'
  | 'rain'
  | 'storm';

export interface EvnTierBreakdown {
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  minKwh: number;
  maxKwh: number | null;
  kwhUsed: number;
  unitPrice: number; // VNĐ/kWh
  subtotal: number; // VNĐ nguyên
}

export interface EvnCalculationResult {
  totalKwh: number;
  vatRate: 8 | 10;
  tiers: EvnTierBreakdown[];
  subtotalBeforeVat: number;
  vatAmount: number;
  totalWithVat: number;
  effectiveUnitPrice: number; // VNĐ/kWh sau thuế (làm tròn)
}

export interface ExamCountdownSnapshot {
  id: string;
  title: string;
  targetIso: string;
  note?: string;
  isPast: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMsRemaining: number;
}

export interface TemplateMetadata {
  id: TemplateId;
  name: string;
  description: string;
  createDocument: () => DashboardDocument;
}

export type ImportValidationResult =
  | {
      ok: true;
      document: DashboardDocument;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

export type ImportSaveResult =
  | { ok: true; pending: boolean }
  | { ok: false; error: string };
