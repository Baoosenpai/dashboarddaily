import type { DashboardDocument } from '@/lib/schemas/dashboard';

export type TemplateId = 'student-study' | 'it-life';

export interface LoadDashboardResult {
  document: DashboardDocument;
  recoveredFromCorruption?: boolean;
  notice?: string;
}

export interface DashboardRepository {
  loadDocument(): Promise<LoadDashboardResult>;
  saveDocument(doc: DashboardDocument): Promise<void>;
  resetToTemplate(templateId: TemplateId): Promise<DashboardDocument>;
  clearAll(): Promise<void>;
}
