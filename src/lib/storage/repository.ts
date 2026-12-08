import type { DashboardDocument } from '@/lib/schemas/dashboard';

export type TemplateId = 'student-study' | 'it-life';

export interface LoadDashboardResult {
  document: DashboardDocument;
  recoveredFromCorruption?: boolean;
  notice?: string;
}

// A pending save has a recovery copy on this device but no extension acknowledgement.
export type DashboardSaveStatus = 'pending' | void;

export interface DashboardRepository {
  loadDocument(): Promise<LoadDashboardResult>;
  saveDocument(doc: DashboardDocument): Promise<DashboardSaveStatus>;
  resetToTemplate(templateId: TemplateId): Promise<DashboardDocument>;
  clearAll(): Promise<void>;
}
