// Limits apply to UTF-8 bytes of JSON text, not JavaScript string length.
// sidepanel.js is an unbundled browser script. The real-handler boundary test
// enforces the same storage cap there as here.
export const MAX_DASHBOARD_DOCUMENT_BYTES = 2 * 1024 * 1024;
export const DASHBOARD_SIZE_MESSAGE =
  'Cấu hình dashboard vượt giới hạn 2 MiB sau khi chuẩn hóa. Hãy giảm kích thước ảnh hoặc lịch sử Focus trước khi lưu.';

export class DashboardSizeError extends Error {
  constructor(message = DASHBOARD_SIZE_MESSAGE) {
    super(message);
  }
}

export function fitsDashboardDocument(serialized: string): boolean {
  return serialized.length <= MAX_DASHBOARD_DOCUMENT_BYTES &&
    new TextEncoder().encode(serialized).byteLength <= MAX_DASHBOARD_DOCUMENT_BYTES;
}
