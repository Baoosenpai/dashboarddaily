import * as cheerio from 'cheerio';
import { SafeFetchError, safeFetchText } from '@/lib/http/safe-fetch';
import {
  GoldBrandPricesSchema,
  GoldPayloadSchema,
  WorldGoldSchema,
  type GoldBrandId,
  type GoldBrandPrices,
  type GoldPayload,
  type GoldPriceRow,
  type WorldGold,
} from '@/lib/schemas/api';

export const GOLD_SOURCE_URLS = {
  world: 'https://webgia.com/gia-vang/the-gioi/',
  btmh: 'https://webgia.com/gia-vang/bao-tin-manh-hai/',
  btmhFallback: 'https://baotinmanhhai.vn/bang-gia-vang',
  btmc: 'https://webgia.com/gia-vang/bao-tin-minh-chau/',
  sjc: 'https://webgia.com/gia-vang/sjc/',
} as const;

const BRAND_META: Record<
  GoldBrandId,
  { brandName: string; primaryUrl: string; fallbackUrl?: string }
> = {
  btmh: {
    brandName: 'Bảo Tín Mạnh Hải',
    primaryUrl: GOLD_SOURCE_URLS.btmh,
    fallbackUrl: GOLD_SOURCE_URLS.btmhFallback,
  },
  btmc: {
    brandName: 'Bảo Tín Minh Châu',
    primaryUrl: GOLD_SOURCE_URLS.btmc,
  },
  sjc: {
    brandName: 'SJC',
    primaryUrl: GOLD_SOURCE_URLS.sjc,
  },
};

export const SEED_GOLD_SNAPSHOT: GoldPayload = {
  world: {
    symbol: 'XAU/USD',
    priceUsd: 2648.5,
    changeUsd: 12.4,
    changePercent: 0.47,
    unit: 'USD/oz',
    stale: true,
  },
  brands: [
    {
      brandId: 'btmh',
      brandName: 'Bảo Tín Mạnh Hải',
      sourceUrl: GOLD_SOURCE_URLS.btmh,
      unit: 'đ/chỉ',
      updatedLabel: 'Dữ liệu tham chiếu',
      stale: true,
      items: [
        {
          name: 'Nhẫn ép vỉ Kim Gia Bảo 999.9',
          buyPrice: 8420000,
          sellPrice: 8530000,
          unit: 'đ/chỉ',
        },
        {
          name: 'Vàng miếng SJC',
          buyPrice: 8400000,
          sellPrice: 8650000,
          unit: 'đ/chỉ',
        },
      ],
    },
    {
      brandId: 'btmc',
      brandName: 'Bảo Tín Minh Châu',
      sourceUrl: GOLD_SOURCE_URLS.btmc,
      unit: 'đ/chỉ',
      updatedLabel: 'Dữ liệu tham chiếu',
      stale: true,
      items: [
        {
          name: 'Nhẫn tròn trơn Vàng Rồng Thăng Long',
          buyPrice: 8428000,
          sellPrice: 8538000,
          unit: 'đ/chỉ',
        },
        {
          name: 'Vàng miếng SJC',
          buyPrice: 8400000,
          sellPrice: 8650000,
          unit: 'đ/chỉ',
        },
      ],
    },
    {
      brandId: 'sjc',
      brandName: 'SJC',
      sourceUrl: GOLD_SOURCE_URLS.sjc,
      unit: 'đ/chỉ',
      updatedLabel: 'Dữ liệu tham chiếu',
      stale: true,
      items: [
        {
          name: 'Vàng miếng SJC 1L - 10L',
          buyPrice: 8400000,
          sellPrice: 8650000,
          unit: 'đ/chỉ',
        },
        {
          name: 'Nhẫn SJC 99,99% 1 chỉ, 2 chỉ, 5 chỉ',
          buyPrice: 8380000,
          sellPrice: 8510000,
          unit: 'đ/chỉ',
        },
      ],
    },
  ],
};

type DetectedGoldUnit =
  | 'vnd_luong'
  | 'vnd_chi'
  | 'nghin_luong'
  | 'nghin_chi'
  | 'trieu_luong'
  | 'trieu_chi'
  | 'unknown';

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function stripVietnameseAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function parseLocaleDecimal(rawToken: string): number | null {
  const cleaned = rawToken.trim().replace(/\s+/g, '');
  if (!cleaned) return null;

  // Handle grouped thousands: 129,500,000 or 129.500.000
  if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(cleaned)) {
    const num = Number(cleaned.replace(/,/g, ''));
    return Number.isFinite(num) ? num : null;
  }
  if (/^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(cleaned)) {
    const num = Number(cleaned.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? num : null;
  }

  // Single separator (e.g. 2650.40 or 2650,40 or 8,450 or 129.50)
  if (/^[+-]?\d+,\d{1,2}$/.test(cleaned)) {
    const num = Number(cleaned.replace(',', '.'));
    return Number.isFinite(num) ? num : null;
  }
  if (/^[+-]?\d+,\d{3}$/.test(cleaned)) {
    const num = Number(cleaned.replace(/,/g, ''));
    return Number.isFinite(num) ? num : null;
  }
  if (/^[+-]?\d+\.\d{3}$/.test(cleaned)) {
    // 8.450 -> 8450 (VN thousand separator) vs 2.65 -> decimal
    const intPart = cleaned.replace(/^[+-]/, '').split('.')[0] ?? '';
    if (intPart.length >= 1 && intPart.length <= 3) {
      const num = Number(cleaned.replace(/\./g, ''));
      return Number.isFinite(num) ? num : null;
    }
  }

  const normalized = cleaned.replace(/,/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function detectUnitHint($: cheerio.CheerioAPI): DetectedGoldUnit {
  const snippets: string[] = [];
  $('caption, h1, h2, h3, .note, .unit, .don-vi, th, p').each((_idx, el) => {
    const text = normalizeWhitespace($(el).text());
    if (text.length > 0 && text.length <= 220) {
      snippets.push(stripVietnameseAccents(text).toLowerCase());
    }
  });

  const combined = snippets.join(' | ');
  if (/(?:nghin|ngan)(?:\s*dong)?\s*\/?\s*chi/.test(combined)) {
    return 'nghin_chi';
  }
  if (/(?:nghin|ngan)(?:\s*dong)?\s*\/?\s*luong/.test(combined)) {
    return 'nghin_luong';
  }
  if (/trieu(?:\s*dong)?\s*\/?\s*chi/.test(combined)) {
    return 'trieu_chi';
  }
  if (/trieu(?:\s*dong)?\s*\/?\s*luong/.test(combined)) {
    return 'trieu_luong';
  }
  if (/(?:vnd|dong|d)\s*\/\s*chi/.test(combined)) {
    return 'vnd_chi';
  }
  if (/(?:vnd|dong|d)\s*\/\s*luong/.test(combined)) {
    return 'vnd_luong';
  }
  return 'unknown';
}

/**
 * Chuẩn hóa giá vàng về đơn vị VNĐ/chỉ (đ/chỉ).
 * - Nếu nguồn niêm yết theo lượng (> 50.000.000 đ) -> tự chia 10 về đ/chỉ.
 * - Nếu nguồn đã niêm yết sẵn theo chỉ (khoảng 1.500.000 - 50.000.000 đ/chỉ, như webgia.com 10-25tr/chỉ) -> giữ nguyên.
 */
export function normalizeGoldPriceToVndChi(
  rawCell: string,
  unitHint: DetectedGoldUnit = 'unknown',
): number | null {
  const text = normalizeWhitespace(rawCell);
  if (
    !text ||
    text === '-' ||
    text === '--' ||
    /^(?:lien he|liên hệ|n\/a)$/i.test(stripVietnameseAccents(text))
  ) {
    return null;
  }

  // Skip explicit +/- delta tokens
  if (/^[+-]\s*\d/.test(text) || text.includes('%')) {
    return null;
  }

  const tokenMatch = text.match(/\d[\d.,]*/);
  if (!tokenMatch) {
    return null;
  }

  const rawValue = parseLocaleDecimal(tokenMatch[0]);
  if (rawValue === null || rawValue <= 0) {
    return null;
  }

  // Per-lượng values (> 50,000,000 đ) -> convert to đ/chỉ by dividing by 10
  if (rawValue > 50_000_000) {
    return Math.round(rawValue / 10);
  }
  // Already in đ/chỉ (1,500,000 .. 50,000,000, e.g. 10-25 triệu đ/chỉ on webgia.com) -> keep as-is
  if (rawValue >= 1_500_000) {
    return Math.round(rawValue);
  }

  switch (unitHint) {
    case 'vnd_luong':
      return rawValue >= 45_000 && rawValue < 500_000
        ? Math.round(rawValue * 100)
        : rawValue >= 3_000 && rawValue < 45_000
          ? Math.round(rawValue * 1_000)
          : Math.round(rawValue);
    case 'vnd_chi':
      return rawValue >= 3_000 && rawValue < 45_000
        ? Math.round(rawValue * 1_000)
        : Math.round(rawValue);
    case 'nghin_luong':
      return rawValue < 1_000_000
        ? Math.round(rawValue * 100)
        : Math.round(rawValue / 10);
    case 'nghin_chi':
      return rawValue < 100_000
        ? Math.round(rawValue * 1_000)
        : Math.round(rawValue);
    case 'trieu_luong':
      return rawValue < 1_000
        ? Math.round(rawValue * 100_000)
        : Math.round(rawValue / 10);
    case 'trieu_chi':
      return rawValue < 100
        ? Math.round(rawValue * 1_000_000)
        : Math.round(rawValue);
    case 'unknown':
      if (rawValue >= 45_000 && rawValue < 500_000) {
        // Nghìn/lượng (VD: 84,200 hoặc 129,500) -> 8,420,000 / 12,950,000 đ/chỉ
        return Math.round(rawValue * 100);
      }
      if (rawValue >= 3_000 && rawValue < 45_000) {
        // Nghìn/chỉ (VD: 8,420 hoặc 12,950 hoặc 18,450) -> đ/chỉ
        return Math.round(rawValue * 1_000);
      }
      if (rawValue >= 30 && rawValue < 500) {
        // Triệu/lượng (VD: 84.20 hoặc 129.50) -> đ/chỉ
        return Math.round(rawValue * 100_000);
      }
      if (rawValue >= 3 && rawValue < 30) {
        // Triệu/chỉ (VD: 12.95) -> đ/chỉ
        return Math.round(rawValue * 1_000_000);
      }
      return null;
  }
}

function extractUpdatedLabel($: cheerio.CheerioAPI): string | undefined {
  let found: string | undefined;
  $('caption, .time, .date, .updated, .note, h2, h3, p').each((_idx, el) => {
    if (found) return;
    const text = normalizeWhitespace($(el).text());
    if (text.length > 180) return;
    const match = text.match(
      /(\d{1,2}:\d{2}(?:\s*(?:ngày|ngay))?\s*\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}\/\d{1,2}\/\d{4})/,
    );
    if (match?.[1]) {
      found = normalizeWhitespace(match[1]);
    }
  });
  return found;
}

function parseWorldMetricsFromText(text: string): WorldGold | null {
  const normalized = normalizeWhitespace(text);
  const pctMatch = normalized.match(/([+-]?\d+(?:[.,]\d+)?)\s*%/);
  const changePercent = pctMatch?.[1]
    ? parseLocaleDecimal(pctMatch[1])
    : null;

  // Strip parenthesized percentage before scanning price/change tokens
  const withoutPct = normalized.replace(/\([^)]*%[^)]*\)/g, ' ');
  const tokens = withoutPct.match(/[+-]?\d[\d.,]*/g) ?? [];

  let priceUsd: number | null = null;
  let changeUsd: number | null = null;

  for (const token of tokens) {
    const val = parseLocaleDecimal(token);
    if (val === null) continue;
    const hasExplicitSign = token.startsWith('+') || token.startsWith('-');
    if (!hasExplicitSign && val >= 500 && val <= 20000 && priceUsd === null) {
      priceUsd = Number(val.toFixed(2));
      continue;
    }
    if ((hasExplicitSign || (priceUsd !== null && Math.abs(val) < 500)) && changeUsd === null) {
      changeUsd = Number(val.toFixed(2));
    }
  }

  if (priceUsd === null) {
    return null;
  }

  let resolvedPercent = changePercent;
  if (resolvedPercent === null && changeUsd !== null && priceUsd - changeUsd > 0) {
    resolvedPercent = Number(((changeUsd / (priceUsd - changeUsd)) * 100).toFixed(2));
  }

  let resolvedChangeUsd = changeUsd;
  if (
    resolvedChangeUsd === null &&
    resolvedPercent !== null &&
    1 + resolvedPercent / 100 > 0
  ) {
    const prev = priceUsd / (1 + resolvedPercent / 100);
    resolvedChangeUsd = Number((priceUsd - prev).toFixed(2));
  }

  return WorldGoldSchema.parse({
    symbol: 'XAU/USD',
    priceUsd,
    changeUsd: resolvedChangeUsd,
    changePercent: resolvedPercent,
    unit: 'USD/oz',
  });
}

export function parseWorldGoldHtml(html: string): WorldGold {
  const $ = cheerio.load(html);

  const candidateTexts: string[] = [];

  $('table tr').each((_idx, row) => {
    const rowText = normalizeWhitespace($(row).text());
    const ascii = stripVietnameseAccents(rowText).toLowerCase();
    if (
      rowText.length > 0 &&
      rowText.length <= 240 &&
      (/(?:xau|the gioi|kitco|spot|usd\/oz|vang thế giới)/i.test(ascii) ||
        /\$\s*\d/.test(rowText))
    ) {
      candidateTexts.push(rowText);
    }
  });

  $(
    '[data-world-gold], .world-gold, .gia-vang-the-gioi, .ticker, .gold-world, h1, h2, h3, p, div',
  ).each((_idx, el) => {
    const text = normalizeWhitespace($(el).text());
    const ascii = stripVietnameseAccents(text).toLowerCase();
    if (
      text.length > 0 &&
      text.length <= 200 &&
      /(?:xau\/usd|xau|usd\/oz|vang the gioi)/i.test(ascii)
    ) {
      candidateTexts.push(text);
    }
  });

  for (const snippet of candidateTexts) {
    const parsed = parseWorldMetricsFromText(snippet);
    if (parsed) {
      return parsed;
    }
  }

  throw new SafeFetchError(
    'PARSE_FAILED',
    'Không tìm thấy dữ liệu giá vàng thế giới (XAU/USD) trong HTML.',
  );
}

interface ColumnMap {
  nameIdx: number;
  buyIdx: number;
  sellIdx: number;
  skipIndices: Set<number>;
}

type CheerioSelection = ReturnType<cheerio.CheerioAPI>;

function detectTableColumns($: cheerio.CheerioAPI, table: CheerioSelection): ColumnMap {
  const headerCells = table
    .find('thead tr')
    .first()
    .find('th, td')
    .map((_idx, el) => stripVietnameseAccents(normalizeWhitespace($(el).text())).toLowerCase())
    .get();

  const fallbackRowCells =
    headerCells.length > 0
      ? headerCells
      : table
          .find('tr')
          .first()
          .find('th')
          .map((_idx, el) =>
            stripVietnameseAccents(normalizeWhitespace($(el).text())).toLowerCase(),
          )
          .get();

  let nameIdx = 0;
  let buyIdx = -1;
  let sellIdx = -1;
  const skipIndices = new Set<number>();

  fallbackRowCells.forEach((label, idx) => {
    if (/(?:loai|san pham|ten|khu vuc|hang)/i.test(label)) {
      nameIdx = idx;
      return;
    }
    if (/(?:chenh|tang|giam|\+\/-|bien dong)/i.test(label)) {
      skipIndices.add(idx);
      return;
    }
    if (/mua/.test(label) && buyIdx === -1) {
      buyIdx = idx;
      return;
    }
    if (/ban/.test(label) && sellIdx === -1) {
      sellIdx = idx;
    }
  });

  return { nameIdx, buyIdx, sellIdx, skipIndices };
}

function scoreGoldRowPriority(name: string, brandId: GoldBrandId): number {
  const ascii = stripVietnameseAccents(name).toLowerCase();
  if (brandId === 'btmh' && /kim gia bao/.test(ascii)) return 0;
  if (brandId === 'btmc' && /rong thang long/.test(ascii)) return 0;
  if (/sjc\s*1l|vang mieng sjc|mieng sjc/.test(ascii)) return 0;
  if (/nhan|rong thang long|kim gia bao|tron tron/.test(ascii)) return 1;
  if (/sjc|9999|999\.9|99\.99/.test(ascii)) return 2;
  return 3;
}

export function parseGoldBrandHtml(
  html: string,
  brandId: GoldBrandId,
  sourceUrl: string = BRAND_META[brandId].primaryUrl,
): GoldBrandPrices {
  const $ = cheerio.load(html);
  const unitHint = detectUnitHint($);
  const rowsByName = new Map<string, GoldPriceRow>();

  $('table').each((_tableIdx, tableEl) => {
    const table = $(tableEl);
    const colMap = detectTableColumns($, table);

    table.find('tr').each((_rowIdx, rowEl) => {
      const cells = $(rowEl)
        .find('td')
        .map((_cellIdx, cell) => normalizeWhitespace($(cell).text()))
        .get();

      if (cells.length < 2) {
        return;
      }

      const rawName = cells[colMap.nameIdx] ?? cells[0] ?? '';
      const cleanName = normalizeWhitespace(rawName);
      if (!cleanName || /^(?:loại vàng|sản phẩm|khu vực|st?t)$/i.test(cleanName)) {
        return;
      }

      let buyPrice: number | null = null;
      let sellPrice: number | null = null;

      if (colMap.buyIdx !== -1 || colMap.sellIdx !== -1) {
        if (colMap.buyIdx !== -1 && cells[colMap.buyIdx] !== undefined) {
          buyPrice = normalizeGoldPriceToVndChi(cells[colMap.buyIdx]!, unitHint);
        }
        if (colMap.sellIdx !== -1 && cells[colMap.sellIdx] !== undefined) {
          sellPrice = normalizeGoldPriceToVndChi(cells[colMap.sellIdx]!, unitHint);
        }
      } else {
        const prices: number[] = [];
        cells.forEach((cell, idx) => {
          if (idx === colMap.nameIdx || colMap.skipIndices.has(idx)) return;
          const parsed = normalizeGoldPriceToVndChi(cell, unitHint);
          if (parsed !== null) {
            prices.push(parsed);
          }
        });
        buyPrice = prices[0] ?? null;
        sellPrice = prices[1] ?? null;
      }

      if (buyPrice === null && sellPrice === null) {
        return;
      }

      if (!rowsByName.has(cleanName)) {
        rowsByName.set(cleanName, {
          name: cleanName,
          buyPrice,
          sellPrice,
          unit: 'đ/chỉ',
        });
      }
    });
  });

  const sortedRows = Array.from(rowsByName.values())
    .sort(
      (a, b) =>
        scoreGoldRowPriority(a.name, brandId) -
        scoreGoldRowPriority(b.name, brandId),
    )
    .slice(0, 6);

  if (sortedRows.length === 0) {
    throw new SafeFetchError(
      'PARSE_FAILED',
      `Không tìm thấy bảng giá vàng ${BRAND_META[brandId].brandName} hợp lệ trong HTML.`,
    );
  }

  return GoldBrandPricesSchema.parse({
    brandId,
    brandName: BRAND_META[brandId].brandName,
    sourceUrl,
    unit: 'đ/chỉ',
    updatedLabel: extractUpdatedLabel($),
    items: sortedRows,
  });
}

async function fetchBrandLive(brandId: GoldBrandId): Promise<GoldBrandPrices> {
  const meta = BRAND_META[brandId];
  const candidates = meta.fallbackUrl
    ? [meta.primaryUrl, meta.fallbackUrl]
    : [meta.primaryUrl];

  let lastError: unknown;
  for (const url of candidates) {
    try {
      const response = await safeFetchText(url, { timeoutMs: 8000 });
      if (!response.ok) {
        throw new SafeFetchError(
          'UPSTREAM_ERROR',
          `${meta.brandName} trả về HTTP ${response.status}.`,
          response.status,
        );
      }
      return parseGoldBrandHtml(response.text, brandId, url);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new SafeFetchError('UPSTREAM_ERROR', `Không thể tải giá vàng ${meta.brandName}.`);
}

async function fetchWorldLive(): Promise<WorldGold> {
  const response = await safeFetchText(GOLD_SOURCE_URLS.world, { timeoutMs: 8000 });
  if (!response.ok) {
    throw new SafeFetchError(
      'UPSTREAM_ERROR',
      `Nguồn vàng thế giới trả về HTTP ${response.status}.`,
      response.status,
    );
  }
  return parseWorldGoldHtml(response.text);
}

export interface LiveGoldFetchResult {
  payload: GoldPayload;
  allFresh: boolean;
  warning?: string;
}

export async function fetchLiveGold(
  fallbackPayload?: GoldPayload | null,
): Promise<LiveGoldFetchResult> {
  const [worldRes, btmhRes, btmcRes, sjcRes] = await Promise.allSettled([
    fetchWorldLive(),
    fetchBrandLive('btmh'),
    fetchBrandLive('btmc'),
    fetchBrandLive('sjc'),
  ]);

  const anyLiveSuccess =
    worldRes.status === 'fulfilled' ||
    btmhRes.status === 'fulfilled' ||
    btmcRes.status === 'fulfilled' ||
    sjcRes.status === 'fulfilled';

  if (!anyLiveSuccess) {
    throw new SafeFetchError(
      'UPSTREAM_ERROR',
      'Không thể tải dữ liệu giá vàng từ bất kỳ nguồn nào.',
    );
  }

  const baseFallback = fallbackPayload ?? SEED_GOLD_SNAPSHOT;
  const failedLabels: string[] = [];

  const world: WorldGold =
    worldRes.status === 'fulfilled'
      ? worldRes.value
      : (() => {
          failedLabels.push('XAU/USD');
          return { ...baseFallback.world, stale: true };
        })();

  const brandResults: Array<{
    brandId: GoldBrandId;
    res: PromiseSettledResult<GoldBrandPrices>;
  }> = [
    { brandId: 'btmh', res: btmhRes },
    { brandId: 'btmc', res: btmcRes },
    { brandId: 'sjc', res: sjcRes },
  ];

  const brands: GoldBrandPrices[] = brandResults.map(({ brandId, res }) => {
    if (res.status === 'fulfilled') {
      return res.value;
    }
    failedLabels.push(BRAND_META[brandId].brandName);
    const fallbackBrand =
      baseFallback.brands.find((b) => b.brandId === brandId) ??
      SEED_GOLD_SNAPSHOT.brands.find((b) => b.brandId === brandId)!;
    return {
      ...fallbackBrand,
      stale: true,
    };
  });

  const payload = GoldPayloadSchema.parse({ world, brands });
  const allFresh = failedLabels.length === 0;

  return {
    payload,
    allFresh,
    ...(allFresh
      ? {}
      : {
          warning: `Một số nguồn giá vàng đang dùng dữ liệu lưu tạm (${failedLabels.join(', ')}).`,
        }),
  };
}
