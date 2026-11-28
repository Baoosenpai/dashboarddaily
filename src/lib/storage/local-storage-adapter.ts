// Pre-worktree bootstrap stub — full implementation in Worktree A (Task A4)
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import type { DashboardDocument } from '@/lib/schemas/dashboard';
import type {
  DashboardRepository,
  LoadDashboardResult,
  TemplateId,
} from '@/lib/storage/repository';

export const localDashboardRepository: DashboardRepository = {
  async loadDocument(): Promise<LoadDashboardResult> {
    return { document: createDashboardFromTemplate('it-life') };
  },
  async saveDocument(_doc: DashboardDocument): Promise<void> {
    // stub
  },
  async resetToTemplate(templateId: TemplateId): Promise<DashboardDocument> {
    return createDashboardFromTemplate(templateId);
  },
  async clearAll(): Promise<void> {
    // stub
  },
};
