import * as cheerio from 'cheerio';
import {
  CircuitBreakerOpenError,
  upstreamCircuitBreaker,
} from '@/lib/http/circuit-breaker';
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
import { sanitizeScrapedText } from '@/lib/security/validators';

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
  return sanitizeScrapedText(value, 500);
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

const MIN_DOMESTIC_GOLD_VND_CHI = 2_000_000;
const MAX_DOMESTIC_GOLD_VND_CHI = 50_000_000;

function stripSafeVietnamesePlaceNames(rawText: string): string {
  return rawText.replace(/\bbạc\s+liêu\b/gi, ' ').replace(/\bbac\s+lieu\b/gi, ' ');
}

function hasExcludedAssetKeyword(rawText: string): boolean {
  const lower = normalizeWhitespace(stripSafeVietnamesePlaceNames(rawText)).toLowerCase();
  const ascii = stripVietnameseAccents(lower);

  if (
    /(?:^|[^\p{L}])(?:dầu|bạc)(?=$|[^\p{L}])/iu.test(lower) ||
    /dầu\s*thô|xăng\s*dầu|bạc\s*(?:nguyên\s*liệu|miếng|thỏi)/i.test(lower)
  ) {
    return true;
  }

  return /\b(?:wti|brent|crude|oil|silver|xag|usd|eur|gbp|jpy|aud|cad|chf|cny|krw|sgd|thb|ty gia|ngoai te|ngoai hoi|dau tho|dau wti|dau brent|xang dau|bac nguyen lieu|bac mieng|bac thoi|bitcoin|btc)\b/i.test(
    ascii,
  ) || /xau\s*\/\s*usd/i.test(ascii);
}

function hasExcludedWorldSnippetKeyword(rawText: string): boolean {
  const lower = normalizeWhitespace(stripSafeVietnamesePlaceNames(rawText)).toLowerCase();
  const ascii = stripVietnameseAccents(lower);

  if (/(?:^|[^\p{L}])(?:dầu|bạc)(?=$|[^\p{L}])/iu.test(lower)) {
    return true;
  }

  return /\b(?:wti|brent|crude|silver|xag|eur|gbp|jpy|ty gia|ngoai te|usd\/vnd|bitcoin|btc)\b/i.test(
    ascii,
  );
}

function isNumericOrPlaceholderCell(rawCell: string): boolean {
  const text = normalizeWhitespace(rawCell);
  if (!text) return true;

  const ascii = stripVietnameseAccents(text).toLowerCase();
  if (/^(?:-|—|–|--|n\/a|lien he|chu y)$/.test(ascii)) {
    return true;
  }

  const strippedUnits = text
    .replace(
      /\s*(?:vn[dđ]|đ|\$|usd|triệu|trieu|nghìn|nghin|ngàn|ngan|\/\s*(?:chỉ|chi|lượng|luong))\s*$/gi,
      '',
    )
    .trim();

  return /^[+-]?\s*\d[\d.,\s]*%?$/.test(strippedUnits);
}

function isValidDomesticGoldPrice(price: number | null): price is number {
  return (
    price !== null &&
    Number.isFinite(price) &&
    price >= MIN_DOMESTIC_GOLD_VND_CHI &&
    price <= MAX_DOMESTIC_GOLD_VND_CHI
  );
}

function isLowKaratJewelryOrRawRow(name: string): boolean {
  const ascii = stripVietnameseAccents(normalizeWhitespace(name)).toLowerCase();
  return (
    /\b(?:nu trang|trang suc|nguyen lieu)\b/i.test(ascii) &&
    !/\b(?:nhan|mieng|kim gia bao|rong thang long|vrtl|sjc)\b/i.test(ascii)
  );
}

function detectUnitHintFromSelection(
  $: cheerio.CheerioAPI,
  scope: CheerioSelection,
): DetectedGoldUnit {
  const snippets: string[] = [];
  scope.find('caption, h1, h2, h3, .note, .unit, .don-vi, th, p').each((_idx, el) => {
    const text = normalizeWhitespace($(el).text());
    if (text.length > 0 && text.length <= 220 && !hasExcludedAssetKeyword(text)) {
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

function detectUnitHint($: cheerio.CheerioAPI): DetectedGoldUnit {
  return detectUnitHintFromSelection($, $.root());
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
    if (hasExcludedWorldSnippetKeyword(rowText)) {
      return;
    }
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
    if (hasExcludedWorldSnippetKeyword(text)) {
      return;
    }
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
  headerCount: number;
  hasBuySellHeader: boolean;
  headerSummaryAscii: string;
  nameIdx: number;
  buyIdx: number;
  sellIdx: number;
  skipIndices: Set<number>;
}

type CheerioSelection = ReturnType<cheerio.CheerioAPI>;

function expandRowCells(
  rowEl: Parameters<cheerio.CheerioAPI>[0],
  $: cheerio.CheerioAPI,
): Array<{ text: string; colspan: number; rowspan: number; tagName: string }> {
  return $(rowEl)
    .children('td, th')
    .toArray()
    .map((el) => {
      const node = $(el);
      const rawColspan = Number.parseInt(node.attr('colspan') ?? '1', 10);
      const rawRowspan = Number.parseInt(node.attr('rowspan') ?? '1', 10);
      return {
        text: normalizeWhitespace(node.text()),
        colspan: Number.isFinite(rawColspan) && rawColspan > 1 ? rawColspan : 1,
        rowspan: Number.isFinite(rawRowspan) && rawRowspan > 1 ? rawRowspan : 1,
        tagName: el.tagName.toLowerCase(),
      };
    });
}

function detectTableColumns($: cheerio.CheerioAPI, table: CheerioSelection): ColumnMap {
  const theadRow = table.find('thead tr').first();
  const headerTr = theadRow.length > 0 ? theadRow : table.find('tr').first();
  const expandedHeader =
    headerTr.length > 0 && headerTr.find('th').length > 0
      ? expandRowCells(headerTr[0]!, $)
      : [];

  const headerLabels: string[] = [];
  for (const cell of expandedHeader) {
    const normalized = stripVietnameseAccents(cell.text).toLowerCase();
    for (let c = 0; c < cell.colspan; c += 1) {
      headerLabels.push(normalized);
    }
  }

  let nameIdx = 0;
  let buyIdx = -1;
  let sellIdx = -1;
  const skipIndices = new Set<number>();

  headerLabels.forEach((label, idx) => {
    if (/^(?:st?t|#|thu tu)$/i.test(label)) {
      skipIndices.add(idx);
      return;
    }
    if (/(?:loai|san pham|ten)/i.test(label)) {
      nameIdx = idx;
      return;
    }
    if (/(?:khu vuc|hang|thuong hieu)/i.test(label) && nameIdx === 0) {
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

  return {
    headerCount: headerLabels.length,
    hasBuySellHeader: buyIdx !== -1 && sellIdx !== -1,
    headerSummaryAscii: headerLabels.join(' | '),
    nameIdx,
    buyIdx,
    sellIdx,
    skipIndices,
  };
}

function scoreGoldTable($: cheerio.CheerioAPI, table: CheerioSelection): number {
  if (table.closest('aside, .sidebar, #sidebar, .box-sidebar, .right-bar').length > 0) {
    return -100;
  }

  const captionText = normalizeWhitespace(table.find('caption').text());
  const prevHeading = normalizeWhitespace(
    table.prevAll('h1, h2, h3, .title, .heading').first().text(),
  );
  const contextText = `${captionText} ${prevHeading}`.trim();
  const contextAscii = stripVietnameseAccents(contextText).toLowerCase();

  if (
    hasExcludedAssetKeyword(captionText) ||
    /\b(?:ty gia|ngoai te|dau tho|xang dau|gia bac)\b/i.test(contextAscii)
  ) {
    return -100;
  }

  const colMap = detectTableColumns($, table);
  if (hasExcludedAssetKeyword(colMap.headerSummaryAscii)) {
    return -100;
  }

  let goldLikeRows = 0;
  let excludedRows = 0;
  table.find('tr').each((_idx, tr) => {
    const rowText = normalizeWhitespace($(tr).text());
    if (!rowText) return;
    if (hasExcludedAssetKeyword(rowText)) {
      excludedRows += 1;
      return;
    }
    const ascii = stripVietnameseAccents(rowText).toLowerCase();
    if (/(?:sjc|nhan|mieng|kim gia bao|tieu kim cat|rong thang long|vrtl|9999|999\.9|btmc|btmh|vang)/i.test(ascii)) {
      goldLikeRows += 1;
    }
  });

  if (goldLikeRows === 0) {
    return -50;
  }
  if (excludedRows > goldLikeRows) {
    return -50;
  }

  let score = goldLikeRows * 10 - excludedRows * 15;
  if (colMap.hasBuySellHeader) score += 20;
  if (/vang|sjc|bao tin|kim gia bao|rong thang long/i.test(contextAscii)) {
    score += 10;
  }
  return score;
}

function extractPricesAfter(
  cells: readonly string[],
  startIdx: number,
  unitHint: DetectedGoldUnit,
  skipIndices?: ReadonlySet<number>,
): { buyPrice: number | null; sellPrice: number | null } {
  const prices: number[] = [];
  for (let i = startIdx; i < cells.length; i += 1) {
    if (skipIndices?.has(i)) continue;
    const raw = cells[i]!;
    const parsed = normalizeGoldPriceToVndChi(raw, unitHint);
    if (isValidDomesticGoldPrice(parsed)) {
      prices.push(parsed);
      if (prices.length === 2) break;
    }
  }
  return {
    buyPrice: prices[0] ?? null,
    sellPrice: prices[1] ?? null,
  };
}

function resolveRowByContentRoles(
  rawCells: readonly string[],
  unitHint: DetectedGoldUnit,
): { cleanName: string; buyPrice: number | null; sellPrice: number | null } | null {
  let firstPriceIdx = -1;
  for (let i = 0; i < rawCells.length; i += 1) {
    if (isNumericOrPlaceholderCell(rawCells[i]!)) {
      const candidate = normalizeGoldPriceToVndChi(rawCells[i]!, unitHint);
      if (isValidDomesticGoldPrice(candidate)) {
        firstPriceIdx = i;
        break;
      }
    }
  }

  if (firstPriceIdx === -1) {
    return null;
  }

  // Among descriptive cells before the first price, choose the product label (closest non-numeric text cell to price columns)
  let productName = '';
  for (let i = firstPriceIdx - 1; i >= 0; i -= 1) {
    const cell = rawCells[i]!;
    if (!isNumericOrPlaceholderCell(cell)) {
      productName = cell;
      break;
    }
  }

  if (!productName || isNumericOrPlaceholderCell(productName)) {
    return null;
  }

  const { buyPrice, sellPrice } = extractPricesAfter(rawCells, firstPriceIdx, unitHint);
  if (buyPrice === null && sellPrice === null) {
    return null;
  }

  return {
    cleanName: productName,
    buyPrice,
    sellPrice,
  };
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
  const pageUnitHint = detectUnitHint($);
  const candidateRows: GoldPriceRow[] = [];
  const seenNames = new Set<string>();

  const candidateTables: Array<{ table: CheerioSelection; score: number }> = [];
  $('table').each((_tableIdx, tableEl) => {
    const table = $(tableEl);
    const score = scoreGoldTable($, table);
    if (score > 0) {
      candidateTables.push({ table, score });
    }
  });

  // Prioritize the main gold price table(s); ignore secondary low-scoring side boxes
  candidateTables.sort((a, b) => b.score - a.score);
  const topScore = candidateTables[0]?.score ?? 0;
  const selectedTables = candidateTables.filter((entry) => entry.score >= topScore * 0.5);

  for (const { table } of selectedTables) {
    const colMap = detectTableColumns($, table);
    const tableUnitHint = detectUnitHintFromSelection($, table);
    const unitHint = tableUnitHint !== 'unknown' ? tableUnitHint : pageUnitHint;
    const activeRowSpans: Array<{ remaining: number; text: string } | undefined> = [];

    table.find('tr').each((_rowIdx, rowEl) => {
      if ($(rowEl).closest('thead').length > 0) {
        return;
      }

      const cellNodes = expandRowCells(rowEl, $);
      if (cellNodes.length === 0) {
        return;
      }

      // Skip pure header row inside <tbody> (all <th> and no numeric prices)
      const allTh = cellNodes.every((c) => c.tagName === 'th');
      if (allTh) {
        return;
      }

      const rawCells = cellNodes.map((c) => c.text);
      const rowJoinedText = rawCells.join(' ');
      if (hasExcludedAssetKeyword(rowJoinedText)) {
        // Still advance active rowspans cleanly before skipping row
        for (let col = 0; col < activeRowSpans.length; col += 1) {
          const span = activeRowSpans[col];
          if (span && span.remaining > 0) {
            span.remaining -= 1;
            if (span.remaining <= 0) activeRowSpans[col] = undefined;
          }
        }
        return;
      }

      // Reconstruct logical columns taking active rowspans + colspans into account
      const gridCells: string[] = [];
      let colCursor = 0;
      const consumePendingSpans = () => {
        while (activeRowSpans[colCursor] && activeRowSpans[colCursor]!.remaining > 0) {
          const span = activeRowSpans[colCursor]!;
          gridCells[colCursor] = span.text;
          span.remaining -= 1;
          if (span.remaining <= 0) {
            activeRowSpans[colCursor] = undefined;
          }
          colCursor += 1;
        }
      };

      for (const cell of cellNodes) {
        consumePendingSpans();
        for (let c = 0; c < cell.colspan; c += 1) {
          gridCells[colCursor] = cell.text;
          if (cell.rowspan > 1) {
            activeRowSpans[colCursor] = {
              remaining: cell.rowspan - 1,
              text: cell.text,
            };
          }
          colCursor += 1;
        }
      }
      consumePendingSpans();

      if (rawCells.length < 2) {
        return;
      }

      let cleanName = '';
      let buyPrice: number | null = null;
      let sellPrice: number | null = null;

      const isRowUnshifted =
        colMap.headerCount > 0 && gridCells.length >= colMap.headerCount;
      const mappedName =
        isRowUnshifted && gridCells[colMap.nameIdx]
          ? gridCells[colMap.nameIdx]!
          : '';

      // Use colMap directly ONLY when row length matches headers cleanly AND mappedName is valid product text
      if (
        isRowUnshifted &&
        mappedName &&
        !isNumericOrPlaceholderCell(mappedName) &&
        (colMap.buyIdx !== -1 || colMap.sellIdx !== -1)
      ) {
        cleanName = mappedName;
        const rawBuy =
          colMap.buyIdx !== -1 && gridCells[colMap.buyIdx] !== undefined
            ? normalizeGoldPriceToVndChi(gridCells[colMap.buyIdx]!, unitHint)
            : null;
        const rawSell =
          colMap.sellIdx !== -1 && gridCells[colMap.sellIdx] !== undefined
            ? normalizeGoldPriceToVndChi(gridCells[colMap.sellIdx]!, unitHint)
            : null;
        buyPrice = isValidDomesticGoldPrice(rawBuy) ? rawBuy : null;
        sellPrice = isValidDomesticGoldPrice(rawSell) ? rawSell : null;
      }

      // Rowspan-shifted row (fewer <td> than headers) or fallback column alignment: infer product text + next 2 prices
      if (!cleanName || (buyPrice === null && sellPrice === null)) {
        const byRole = resolveRowByContentRoles(rawCells, unitHint);
        if (!byRole) {
          return;
        }
        cleanName = byRole.cleanName;
        buyPrice = byRole.buyPrice;
        sellPrice = byRole.sellPrice;
      }

      cleanName = normalizeWhitespace(cleanName);
      if (
        !cleanName ||
        isNumericOrPlaceholderCell(cleanName) ||
        hasExcludedAssetKeyword(cleanName) ||
        /^(?:loại vàng|sản phẩm|khu vực|st?t)$/i.test(cleanName)
      ) {
        return;
      }

      if (buyPrice === null && sellPrice === null) {
        return;
      }

      if (!seenNames.has(cleanName)) {
        seenNames.add(cleanName);
        candidateRows.push({
          name: cleanName,
          buyPrice,
          sellPrice,
          unit: 'đ/chỉ',
        });
      }
    });
  }

  const nonJewelryRows = candidateRows.filter(
    (row) => !isLowKaratJewelryOrRawRow(row.name),
  );
  const filteredRows = nonJewelryRows.length > 0 ? nonJewelryRows : candidateRows;

  const sortedRows = [...filteredRows]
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
    items: sortedRows.map((row) => ({
      ...row,
      name: sanitizeScrapedText(row.name, 160),
    })),
  });
}

async function fetchBrandLive(brandId: GoldBrandId): Promise<GoldBrandPrices> {
  const circuitKey = `gold:${brandId}`;
  const circuitCheck = upstreamCircuitBreaker.canRequest(circuitKey);
  if (!circuitCheck.allowed) {
    console.warn('[circuit-breaker]', {
      source: circuitKey,
      state: circuitCheck.state,
      retryAfterMs: circuitCheck.retryAfterMs,
    });
    throw new CircuitBreakerOpenError(circuitKey, circuitCheck.retryAfterMs);
  }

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
      const parsed = parseGoldBrandHtml(response.text, brandId, url);
      upstreamCircuitBreaker.recordSuccess(circuitKey);
      return parsed;
    } catch (error) {
      lastError = error;
    }
  }

  upstreamCircuitBreaker.recordFailure(circuitKey);
  throw lastError instanceof Error
    ? lastError
    : new SafeFetchError('UPSTREAM_ERROR', `Không thể tải giá vàng ${meta.brandName}.`);
}

async function fetchWorldLive(): Promise<WorldGold> {
  const circuitKey = 'gold:world';
  const circuitCheck = upstreamCircuitBreaker.canRequest(circuitKey);
  if (!circuitCheck.allowed) {
    console.warn('[circuit-breaker]', {
      source: circuitKey,
      state: circuitCheck.state,
      retryAfterMs: circuitCheck.retryAfterMs,
    });
    throw new CircuitBreakerOpenError(circuitKey, circuitCheck.retryAfterMs);
  }

  try {
    const response = await safeFetchText(GOLD_SOURCE_URLS.world, { timeoutMs: 8000 });
    if (!response.ok) {
      throw new SafeFetchError(
        'UPSTREAM_ERROR',
        `Nguồn vàng thế giới trả về HTTP ${response.status}.`,
        response.status,
      );
    }
    const parsed = parseWorldGoldHtml(response.text);
    upstreamCircuitBreaker.recordSuccess(circuitKey);
    return parsed;
  } catch (error) {
    upstreamCircuitBreaker.recordFailure(circuitKey);
    throw error;
  }
}

export interface LiveGoldFetchResult {
  payload: GoldPayload;
  allFresh: boolean;
  circuitOpen?: boolean;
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

  const anyCircuitOpen = [worldRes, btmhRes, btmcRes, sjcRes].some(
    (res) => res.status === 'rejected' && res.reason instanceof CircuitBreakerOpenError,
  );

  if (!anyLiveSuccess) {
    if (anyCircuitOpen) {
      const firstOpen = [worldRes, btmhRes, btmcRes, sjcRes].find(
        (res): res is PromiseRejectedResult & { reason: CircuitBreakerOpenError } =>
          res.status === 'rejected' && res.reason instanceof CircuitBreakerOpenError,
      );
      throw new CircuitBreakerOpenError('gold', firstOpen?.reason.retryAfterMs ?? 60_000);
    }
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
    ...(anyCircuitOpen ? { circuitOpen: true } : {}),
    ...(allFresh
      ? {}
      : {
          warning: `Một số nguồn giá vàng đang dùng dữ liệu lưu tạm (${failedLabels.join(', ')}).`,
        }),
  };
}
