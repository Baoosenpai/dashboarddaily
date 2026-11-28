import * as cheerio from 'cheerio';
import { SafeFetchError, safeFetchText } from '@/lib/http/safe-fetch';
import {
  PetrolimexPayloadSchema,
  type FuelPriceItem,
  type PetrolimexPayload,
} from '@/lib/schemas/api';

export const PETROLIMEX_SOURCE_URL = 'https://www.petrolimex.com.vn/';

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
  return value.replace(/\s+/g, ' ').trim();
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

function extractRowItem(cells: string[]): FuelPriceItem | null {
  if (cells.length < 3) {
    return null;
  }

  const rawName = normalizeWhitespace(cells[0] ?? '');
  if (!rawName) {
    return null;
  }

  const code = classifyFuelCode(rawName);
  if (!code) {
    return null;
  }

  const prices: number[] = [];
  for (const cell of cells.slice(1)) {
    const parsedPrice = parseFuelPriceToken(cell);
    if (parsedPrice !== null) {
      prices.push(parsedPrice);
    }
  }

  const zone1Price = prices[0];
  const zone2Price = prices[1] ?? prices[0];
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

  $('table tr').each((_idx, row) => {
    const cells = $(row)
      .find('th, td')
      .map((_cellIdx, cell) => normalizeWhitespace($(cell).text()))
      .get();

    const item = extractRowItem(cells);
    if (item && !itemsByCode.has(item.code)) {
      itemsByCode.set(item.code, item);
    }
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
    effectiveFrom: extractEffectiveFrom($),
    currency: 'VND',
    unit: 'lít',
    items,
  });
}

export async function fetchLivePetrolimex(): Promise<PetrolimexPayload> {
  const response = await safeFetchText(PETROLIMEX_SOURCE_URL, {
    timeoutMs: 8000,
  });

  if (!response.ok) {
    throw new SafeFetchError(
      'UPSTREAM_ERROR',
      `Petrolimex trả về mã lỗi HTTP ${response.status}.`,
      response.status,
    );
  }

  return parsePetrolimexHtml(response.text);
}
