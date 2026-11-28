// Pre-worktree bootstrap stub — full implementation in Worktree A (Task A4)
import type { TemplateMetadata } from '@/lib/domain/contracts';
import type { DashboardDocument } from '@/lib/schemas/dashboard';
import type { TemplateId } from '@/lib/storage/repository';

export function createDashboardFromTemplate(templateId: TemplateId): DashboardDocument {
  return {
    schemaVersion: 1,
    id: `tpl-${templateId}`,
    name: templateId === 'student-study' ? 'Sinh viên / Học tập' : 'Dân IT / Đời sống',
    updatedAt: new Date().toISOString(),
    layouts: { lg: [], md: [], sm: [], xs: [], xxs: [] },
    widgets: {},
  };
}

export const DASHBOARD_TEMPLATES: TemplateMetadata[] = [
  {
    id: 'student-study',
    name: 'Sinh viên / Học tập',
    description: 'Thời tiết, Đếm ngược lịch thi, Chỉ số cá nhân và Tiền điện EVN 5 bậc.',
    createDocument: () => createDashboardFromTemplate('student-study'),
  },
  {
    id: 'it-life',
    name: 'Dân IT / Đời sống',
    description: 'Thời tiết, Giá xăng Petrolimex, Tiền điện EVN 5 bậc, Giá linh kiện PC và Chỉ số cá nhân.',
    createDocument: () => createDashboardFromTemplate('it-life'),
  },
];
