import { PcSearchQueryModelSchema } from '@/lib/schemas/api';
import { probeAllPcSources } from '@/lib/scrapers/pc-search';

const DEFAULT_MODEL = 'Kingston Fury Beast 16GB DDR5';

function formatVnd(amount: number | null): string {
  if (amount === null) return '-';
  return `${new Intl.NumberFormat('vi-VN').format(amount)}d`;
}

function padCell(value: string, width: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length > width) {
    return `${clean.slice(0, Math.max(1, width - 3))}...`;
  }
  return clean.padEnd(width, ' ');
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'ok':
      return 'OK';
    case 'no_match':
      return 'NO_MATCH';
    case 'blocked':
      return 'BLOCKED';
    case 'timeout':
      return 'TIMEOUT';
    case 'parse_empty':
      return 'PARSE_EMPTY';
    default:
      return 'HTTP_ERR';
  }
}

async function main(): Promise<void> {
  const rawArg = process.argv.slice(2).join(' ').trim();
  const parsed = PcSearchQueryModelSchema.safeParse(rawArg || DEFAULT_MODEL);
  if (!parsed.success) {
    console.error(
      `[pc-sources] Tên model không hợp lệ: ${parsed.error.issues[0]?.message ?? rawArg}`,
    );
    process.exitCode = 1;
    return;
  }

  const model = parsed.data;
  console.log(`\n[pc-sources] Đang kiểm tra 9 nguồn cho model: "${model}"...\n`);

  const report = await probeAllPcSources(model);

  const columns = [
    { header: 'Shop', width: 16 },
    { header: 'Nhóm', width: 8 },
    { header: 'Trạng thái', width: 12 },
    { header: 'HTTP', width: 5 },
    { header: 'Latency', width: 8 },
    { header: 'Candidates', width: 10 },
    { header: 'Giá khớp', width: 14 },
    { header: 'Lý do lỗi / Ghi chú', width: 40 },
  ];

  const headerLine = columns.map((c) => padCell(c.header, c.width)).join(' | ');
  const separator = columns.map((c) => '-'.repeat(c.width)).join('-+-');

  console.log(headerLine);
  console.log(separator);

  for (const src of report.sources) {
    const row = [
      padCell(src.sourceName, columns[0]!.width),
      padCell(src.tier === 'primary' ? 'Ưu tiên' : 'Dự phòng', columns[1]!.width),
      padCell(formatStatusLabel(src.status), columns[2]!.width),
      padCell(src.httpStatus !== null ? String(src.httpStatus) : '-', columns[3]!.width),
      padCell(`${src.latencyMs}ms`, columns[4]!.width),
      padCell(String(src.candidatesFound), columns[5]!.width),
      padCell(formatVnd(src.priceVnd), columns[6]!.width),
      padCell(
        src.status === 'ok'
          ? (src.matchedTitle ?? 'Khớp model')
          : (src.errorDetail ?? '-'),
        columns[7]!.width,
      ),
    ];
    console.log(row.join(' | '));
  }

  console.log(separator);
  console.log(
    `\nTổng kết: ${report.summary.okCount}/${report.summary.totalSources} nguồn hoạt động (${report.summary.testedAt}).\n`,
  );
}

main().catch((err) => {
  console.error('[pc-sources] Lỗi khi chạy probe:', err);
  process.exitCode = 1;
});
