import {
  DASHBOARD_SIZE_MESSAGE,
  fitsDashboardDocument,
  MAX_DASHBOARD_DOCUMENT_BYTES,
} from '@/lib/domain/dashboard-size';
import type { ImportValidationResult } from '@/lib/domain/contracts';
import {
  BreakpointSchema,
  DashboardDocumentSchema,
  DashboardExportEnvelopeSchema,
  type Breakpoint,
  type DashboardDocument,
  type DashboardExportEnvelope,
  type ResponsiveLayouts,
} from '@/lib/schemas/dashboard';
import type { WidgetType } from '@/lib/schemas/widgets';
import { hasForbiddenObjectKeys } from '@/lib/security/validators';

// Leave room for both custom images plus widget data and JSON formatting.
export const MAX_DASHBOARD_IMPORT_BYTES = MAX_DASHBOARD_DOCUMENT_BYTES;
export const MAX_DASHBOARD_IMPORT_KIB = MAX_DASHBOARD_IMPORT_BYTES / 1024;

export function serializeDashboardExport(doc: DashboardDocument): string {
  const envelope: DashboardExportEnvelope = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: 'vn-life-dashboard',
    document: doc,
  };
  const pretty = JSON.stringify(envelope, null, 2);
  if (fitsDashboardDocument(pretty)) return pretty;
  const compact = JSON.stringify(envelope);
  // The importer also accepts a bare document if the wrapper itself won't fit.
  return fitsDashboardDocument(compact) ? compact : JSON.stringify(doc);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractDashboardDocument(
  parsedJson: unknown,
): { ok: true; document: DashboardDocument } | { ok: false; error: string } {
  if (!isPlainRecord(parsedJson)) {
    return {
      ok: false,
      error: 'Cấu trúc tệp JSON không hợp lệ (phải là một object JSON).',
    };
  }

  if (
    Object.hasOwn(parsedJson, 'schemaVersion') &&
    parsedJson.schemaVersion !== 1
  ) {
    return {
      ok: false,
      error: `Phiên bản schemaVersion (${String(parsedJson.schemaVersion)}) không được hỗ trợ. Chỉ hỗ trợ schemaVersion = 1.`,
    };
  }

  const looksLikeEnvelope =
    Object.hasOwn(parsedJson, 'document') ||
    parsedJson.app === 'vn-life-dashboard';

  if (looksLikeEnvelope) {
    const envelopeResult = DashboardExportEnvelopeSchema.safeParse(parsedJson);
    if (!envelopeResult.success) {
      const firstIssue = envelopeResult.error.issues[0];
      const path = firstIssue?.path.join('.') || 'root';
      return {
        ok: false,
        error: `Dữ liệu tệp export không hợp lệ tại "${path}": ${firstIssue?.message ?? 'Sai định dạng.'}`,
      };
    }
    return { ok: true, document: envelopeResult.data.document };
  }

  const directDocResult = DashboardDocumentSchema.safeParse(parsedJson);
  if (!directDocResult.success) {
    const firstIssue = directDocResult.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    return {
      ok: false,
      error: `Tài liệu dashboard không đúng cấu trúc tại "${path}": ${firstIssue?.message ?? 'Sai định dạng.'}`,
    };
  }

  return { ok: true, document: directDocResult.data };
}

export function parseDashboardImport(
  rawText: string,
  validateConfig: (type: WidgetType, config: unknown) => boolean,
): ImportValidationResult {
  if (typeof rawText !== 'string' || rawText.trim() === '') {
    return {
      ok: false,
      error: 'Nội dung nhập đang trống. Vui lòng chọn tệp hoặc dán chuỗi JSON.',
    };
  }

  const byteSize = new TextEncoder().encode(rawText).byteLength;
  if (byteSize > MAX_DASHBOARD_IMPORT_BYTES) {
    return {
      ok: false,
      error: `Kích thước tệp vượt quá giới hạn ${MAX_DASHBOARD_IMPORT_KIB} KiB (hiện tại ${Math.ceil(byteSize / 1024)} KiB).`,
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Không thể đọc JSON. Vui lòng kiểm tra lại cú pháp tệp đã chọn.',
    };
  }

  if (hasForbiddenObjectKeys(parsedJson)) {
    return {
      ok: false,
      error: 'Tệp JSON chứa khóa thuộc tính bị cấm hoặc cấu trúc lồng quá sâu.',
    };
  }

  const extracted = extractDashboardDocument(parsedJson);
  if (!extracted.ok) {
    return extracted;
  }

  const doc = extracted.document;
  const warnings: string[] = [];

  for (const [widgetKey, widget] of Object.entries(doc.widgets)) {
    if (widgetKey !== widget.instanceId) {
      return {
        ok: false,
        error: `Widget "${widgetKey}" có instanceId "${widget.instanceId}" không khớp.`,
      };
    }

    let configValid = false;
    try {
      configValid = validateConfig(widget.type, widget.config);
    } catch {
      configValid = false;
    }

    if (!configValid) {
      return {
        ok: false,
        error: `Cấu hình của widget "${widget.title ?? widget.instanceId}" (${widget.type}) không hợp lệ.`,
      };
    }
  }

  const sanitizedLayouts: ResponsiveLayouts = {
    lg: [],
    md: [],
    sm: [],
    xs: [],
    xxs: [],
  };

  for (const bp of BreakpointSchema.options as Breakpoint[]) {
    const items = doc.layouts[bp];
    for (const item of items) {
      if (!Object.hasOwn(doc.widgets, item.i)) {
        warnings.push(
          `Đã bỏ qua mục bố cục "${item.i}" ở màn hình ${bp} vì widget không tồn tại.`,
        );
        continue;
      }
      sanitizedLayouts[bp].push(item);
    }
  }

  const document = { ...doc, layouts: sanitizedLayouts };
  // Zod can add defaults to a compact source file. The import UI also stamps
  // the saved document; include that overhead before claiming import success.
  const forStorage = {
    ...document,
    hasCompletedOnboarding: document.hasCompletedOnboarding ?? true,
    updatedAt: new Date().toISOString(),
  };
  if (!fitsDashboardDocument(JSON.stringify(document)) ||
      !fitsDashboardDocument(JSON.stringify(forStorage))) {
    return { ok: false, error: DASHBOARD_SIZE_MESSAGE };
  }
  return { ok: true, document, warnings };
}
