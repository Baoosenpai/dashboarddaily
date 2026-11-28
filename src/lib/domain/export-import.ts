// Pre-worktree bootstrap stub — full implementation in Worktree A (Task A4)
import type { ImportValidationResult } from '@/lib/domain/contracts';
import type { DashboardDocument } from '@/lib/schemas/dashboard';
import type { WidgetType } from '@/lib/schemas/widgets';

export function serializeDashboardExport(doc: DashboardDocument): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      app: 'vn-life-dashboard',
      document: doc,
    },
    null,
    2,
  );
}

export function parseDashboardImport(
  _rawText: string,
  _validateConfig: (type: WidgetType, config: unknown) => boolean,
): ImportValidationResult {
  return {
    ok: false,
    error: 'Import parser stub — chưa triển khai đầy đủ ở nhánh Backend.',
  };
}
