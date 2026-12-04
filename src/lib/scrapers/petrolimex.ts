import * as cheerio from 'cheerio';
import {
  CircuitBreakerOpenError,
  upstreamCircuitBreaker,
} from '@/lib/http/circuit-breaker';
import { SafeFetchError, safeFetchText } from '@/lib/http/safe-fetch';
import {
  PetrolimexPayloadSchema,
  type FuelPriceItem,
  type PetrolimexPayload,
} from '@/lib/schemas/api';
import { sanitizeScrapedText } from '@/lib/security/validators';

export const WEBGIA_PETROLIMEX_SOURCE_URL =
  'https://webgia.com/gia-xang-dau/petrolimex/';
export const PETROLIMEX_SOURCE_URL = 'https://www.petrolimex.com.vn/';
export const PETROLIMEX_SOURCE_URLS: readonly string[] = [
  WEBGIA_PETROLIMEX_SOURCE_URL,
  PETROLIMEX_SOURCE_URL,
];

export const SEED_PETROLIMEX_SNAPSHOT: PetrolimexPayload = {
  effectiveFrom: '15:00 26/11/2026 (Dữ liệu tham chiếu)',
  currency: 'VND',
  unit: 'lít',
  items: [
    {
      code: 'RON95_V',
      name: 'Xăng E10 RON 95-V',
      zone1Price: 21250,
      zone2Price: 21670,
    },
    {
      code: 'RON95_III',
      name: 'Xăng E10 RON 95-III',
      zone1Price: 20580,
      zone2Price: 20990,
    },
    {
      code: 'E5_RON92',
      name: 'Xăng E5 RON 92-II',
      zone1Price: 19840,
      zone2Price: 20230,
    },
    {
      code: 'DO_0001S',
      name: 'Dầu DO 0,001S-V',
      zone1Price: 19320,
      zone2Price: 19700,
    },
    {
      code: 'DO_005S',
      name: 'Dầu DO 0,05S-II',
      zone1Price: 18760,
      zone2Price: 19130,
    },
    {
      code: 'KEROSENE',
      name: 'Dầu hỏa 2-K',
      zone1Price: 19120,
      zone2Price: 19500,
    },
  ],
};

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

function parseFuelPriceToken(raw: string): number | null {
  const cleaned = normalizeWhitespace(raw);
  if (/^[+-]\s*\d/.test(cleaned) || cleaned.includes('%')) {
    return null;
  }
  const match = cleaned.match(/\d{1,3}(?:[.,]\d{3})+|\d{5,6}/);
  if (!match) {
    return null;
  }
  const digits = match[0].replace(/[.,]/g, '');
  const value = Number(digits);
  if (!Number.isInteger(value) || value < 5000 || value > 150000) {
    return null;
  }
  return value;
}

function classifyFuelCode(rawName: string): string | null {
  const ascii = stripVietnameseAccents(rawName).toLowerCase();

  if (/(?:95[\s-]*iii|ron\s*95-?3)/i.test(ascii)) {
    return 'RON95_III';
  }
  if (/(?:95[\s-]*v\b|ron\s*95-?5)/i.test(ascii)) {
    return 'RON95_V';
  }
  if (/(?:e10.*95|ron\s*95)/i.test(ascii)) {
    return 'RON95_III';
  }
  if (/(?:e5\s*ron\s*92|ron\s*92)/i.test(ascii)) {
    return 'E5_RON92';
  }
  if (/(?:0[,.]001\s*s|do\s*0[,.]001)/i.test(ascii)) {
    return 'DO_0001S';
  }
  if (/(?:0[,.]05\s*s|do\s*0[,.]05)/i.test(ascii)) {
    return 'DO_005S';
  }
  if (/(?:dau hoa|2-k\b|kerosene)/i.test(ascii)) {
    return 'KEROSENE';
  }

  const looksLikeFuel = /(?:xang|ron|e5|e10|diesel|dau\b)/i.test(ascii);
  if (!looksLikeFuel) {
    return null;
  }

  return ascii
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

function extractEffectiveFrom($: cheerio.CheerioAPI): string {
  const candidates: string[] = [];
  $('caption, h1, h2, h3, h4, .note, .time, .date, .title, p, div').each(
    (_idx, el) => {
      const text = normalizeWhitespace($(el).text());
      if (text.length > 0 && text.length <= 180) {
        candidates.push(text);
      }
    },
  );

  for (const text of candidates) {
    const timeDateMatch = text.match(
      /(\d{1,2}[:h]\d{2}(?:\s*(?:ngày|ngay))?\s*\d{1,2}\/\d{1,2}\/\d{4})/i,
    );
    if (timeDateMatch?.[1]) {
      return normalizeWhitespace(timeDateMatch[1].replace(/h/i, ':'));
    }

    const dateOnlyMatch = text.match(
      /(?:từ|áp dụng|ngày)\s*[:\-]?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i,
    );
    if (dateOnlyMatch?.[1]) {
      return dateOnlyMatch[1];
    }
  }

  return 'Kỳ điều hành mới nhất';
}

interface FuelColumnLayout {
  nameIdx: number;
  zone1Idx: number;
  zone2Idx: number;
  skipIndices: Set<number>;
}

type CheerioSelection = ReturnType<cheerio.CheerioAPI>;

function detectFuelColumns(
  $: cheerio.CheerioAPI,
  table: CheerioSelection,
): FuelColumnLayout {
  const headers = table
    .find('thead tr')
    .first()
    .find('th, td')
    .map((_idx, el) =>
      stripVietnameseAccents(normalizeWhitespace($(el).text())).toLowerCase(),
    )
    .get();

  const headerRow =
    headers.length > 0
      ? headers
      : table
          .find('tr')
          .first()
          .find('th')
          .map((_idx, el) =>
            stripVietnameseAccents(normalizeWhitespace($(el).text())).toLowerCase(),
          )
          .get();

  let nameIdx = 0;
  let zone1Idx = -1;
  let zone2Idx = -1;
  const skipIndices = new Set<number>();

  headerRow.forEach((label, idx) => {
    if (/(?:mat hang|san pham|ten)/.test(label)) {
      nameIdx = idx;
      return;
    }
    if (/(?:tang|giam|chenh|bien dong|\+\/-)/.test(label)) {
      skipIndices.add(idx);
      return;
    }
    if (/vung\s*1/.test(label) && zone1Idx === -1) {
      zone1Idx = idx;
      return;
    }
    if (/vung\s*2/.test(label) && zone2Idx === -1) {
      zone2Idx = idx;
    }
  });

  return { nameIdx, zone1Idx, zone2Idx, skipIndices };
}

function extractRowItem(
  cells: string[],
  colLayout?: FuelColumnLayout,
): FuelPriceItem | null {
  if (cells.length < 3) {
    return null;
  }

  const nameIdx = colLayout?.nameIdx ?? 0;
  const rawName = normalizeWhitespace(cells[nameIdx] ?? '');
  if (!rawName) {
    return null;
  }

  const code = classifyFuelCode(rawName);
  if (!code) {
    return null;
  }

  let zone1Price: number | undefined;
  let zone2Price: number | undefined;

  if (colLayout && (colLayout.zone1Idx !== -1 || colLayout.zone2Idx !== -1)) {
    if (colLayout.zone1Idx !== -1 && cells[colLayout.zone1Idx] !== undefined) {
      zone1Price = parseFuelPriceToken(cells[colLayout.zone1Idx]!) ?? undefined;
    }
    if (colLayout.zone2Idx !== -1 && cells[colLayout.zone2Idx] !== undefined) {
      zone2Price = parseFuelPriceToken(cells[colLayout.zone2Idx]!) ?? undefined;
    }
    if (zone1Price !== undefined && zone2Price === undefined) {
      zone2Price = zone1Price;
    }
  } else {
    const prices: number[] = [];
    cells.forEach((cell, idx) => {
      if (idx === nameIdx || colLayout?.skipIndices.has(idx)) {
        return;
      }
      const parsedPrice = parseFuelPriceToken(cell);
      if (parsedPrice !== null) {
        prices.push(parsedPrice);
      }
    });
    zone1Price = prices[0];
    zone2Price = prices[1] ?? prices[0];
  }

  if (zone1Price === undefined || zone2Price === undefined) {
    return null;
  }

  return {
    code,
    name: rawName,
    zone1Price,
    zone2Price,
  };
}

export function parsePetrolimexHtml(html: string): PetrolimexPayload {
  const $ = cheerio.load(html);
  const itemsByCode = new Map<string, FuelPriceItem>();

  $('table').each((_tableIdx, tableEl) => {
    const table = $(tableEl);
    const colLayout = detectFuelColumns($, table);

    table.find('tr').each((_idx, row) => {
      const cells = $(row)
        .find('th, td')
        .map((_cellIdx, cell) => normalizeWhitespace($(cell).text()))
        .get();

      const item = extractRowItem(cells, colLayout);
      if (item && !itemsByCode.has(item.code)) {
        itemsByCode.set(item.code, item);
      }
    });
  });

  if (itemsByCode.size === 0) {
    $('.price-row, .item-gia-xang, [data-fuel-row]').each((_idx, row) => {
      const cells = $(row)
        .children()
        .map((_cellIdx, cell) => normalizeWhitespace($(cell).text()))
        .get();

      const item = extractRowItem(cells);
      if (item && !itemsByCode.has(item.code)) {
        itemsByCode.set(item.code, item);
      }
    });
  }

  const items = Array.from(itemsByCode.values());
  if (items.length === 0) {
    throw new SafeFetchError(
      'PARSE_FAILED',
      'Không tìm thấy bảng giá xăng dầu hợp lệ trong HTML của Petrolimex.',
    );
  }

  return PetrolimexPayloadSchema.parse({
    effectiveFrom: sanitizeScrapedText(extractEffectiveFrom($), 120) || 'Kỳ điều hành mới nhất',
    currency: 'VND',
    unit: 'lít',
    items: items.map((item) => ({
      ...item,
      name: sanitizeScrapedText(item.name, 160),
    })),
  });
}

const PETROLIMEX_CIRCUIT_KEY = 'petrolimex';

export async function fetchLivePetrolimex(): Promise<PetrolimexPayload> {
  const circuitCheck = upstreamCircuitBreaker.canRequest(PETROLIMEX_CIRCUIT_KEY);
  if (!circuitCheck.allowed) {
    console.warn('[circuit-breaker]', {
      source: PETROLIMEX_CIRCUIT_KEY,
      state: circuitCheck.state,
      retryAfterMs: circuitCheck.retryAfterMs,
    });
    throw new CircuitBreakerOpenError(
      PETROLIMEX_CIRCUIT_KEY,
      circuitCheck.retryAfterMs,
    );
  }

  let lastError: unknown;

  for (const sourceUrl of PETROLIMEX_SOURCE_URLS) {
    try {
      const response = await safeFetchText(sourceUrl, {
        timeoutMs: 8000,
      });

      if (!response.ok) {
        throw new SafeFetchError(
          'UPSTREAM_ERROR',
          `Nguồn Petrolimex trả về mã lỗi HTTP ${response.status}.`,
          response.status,
        );
      }

      const parsed = parsePetrolimexHtml(response.text);
      upstreamCircuitBreaker.recordSuccess(PETROLIMEX_CIRCUIT_KEY);
      return parsed;
    } catch (error) {
      lastError = error;
    }
  }

  upstreamCircuitBreaker.recordFailure(PETROLIMEX_CIRCUIT_KEY);
  throw lastError instanceof Error
    ? lastError
    : new SafeFetchError(
        'UPSTREAM_ERROR',
        'Không thể tải bảng giá xăng dầu từ Petrolimex hoặc Webgia.',
      );
}
