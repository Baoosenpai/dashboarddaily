import * as cheerio from 'cheerio';
import { SafeFetchError, safeFetchText } from '@/lib/http/safe-fetch';
import {
  PcPricePayloadSchema,
  type PcPricePayload,
} from '@/lib/schemas/api';
import { sanitizeScrapedText } from '@/lib/security/validators';

interface ShopAdapter {
  domain: string;
  shopName: string;
  priceSelectors: readonly string[];
  titleSelectors: readonly string[];
}

const SHOP_ADAPTERS: readonly ShopAdapter[] = [
  {
    domain: 'gearvn.com',
    shopName: 'gearvn.com',
    priceSelectors: [
      '.pro-price',
      '.product-price__current-price',
      '.current-price',
      '[data-price]',
      '.price-now',
    ],
    titleSelectors: ['h1.product-title', '.product-title h1', 'h1'],
  },
  {
    domain: 'phongvu.vn',
    shopName: 'phongvu.vn',
    priceSelectors: [
      '[data-testid="product-price"]',
      '.att-product-detail-latest-price',
      '.product-price',
      '.sale-price',
      '[data-price]',
    ],
    titleSelectors: ['h1', '[data-testid="product-name"]'],
  },
  {
    domain: 'memoryzone.com.vn',
    shopName: 'memoryzone.com.vn',
    priceSelectors: [
      '.special-price .price',
      '.product-price',
      '.price-box .price',
      '.current-price',
      '[data-price]',
    ],
    titleSelectors: ['h1.title-product', 'h1'],
  },
  {
    domain: 'anphatpc.com.vn',
    shopName: 'anphatpc.com.vn',
    priceSelectors: [
      '.pro-info-price .p-price',
      '.detail-price-main',
      '.p-price',
      '.price-new',
      '[data-price]',
    ],
    titleSelectors: ['h1.pro-name', 'h1'],
  },
  {
    domain: 'hacom.vn',
    shopName: 'hacom.vn',
    priceSelectors: [
      '.gia-km',
      '.giaban',
      '.product-price-detail',
      '.p-price',
      '[data-price]',
    ],
    titleSelectors: ['h1.product-title', 'h1'],
  },
  {
    domain: 'hoanghapc.vn',
    shopName: 'hoanghapc.vn',
    priceSelectors: [
      '.p-price',
      '.pro-price',
      '.giaban',
      '.price-new',
      '.pd-price',
      '[data-price]',
      '[itemprop="price"]',
    ],
    titleSelectors: ['h1.p-name', 'h1.product-title', 'h1'],
  },
  {
    domain: 'cellphones.com.vn',
    shopName: 'cellphones.com.vn',
    priceSelectors: [
      '.product__price--show',
      '.tpt-box .special-price',
      '.box-info__box-price .product__price--show',
      '[data-price]',
      '[itemprop="price"]',
    ],
    titleSelectors: ['.box-product-name h1', 'h1'],
  },
];

const CHALLENGE_MARKERS: readonly string[] = [
  'cf-browser-verification',
  '__cf_chl_',
  'challenge-platform',
  'attention required! | cloudflare',
  'just a moment...',
  'checking your browser before accessing',
  'g-recaptcha',
  'hcaptcha',
];

const MIN_VALID_VND_PRICE = 10_000;
const MAX_VALID_VND_PRICE = 500_000_000;

function normalizeWhitespace(value: string): string {
  return sanitizeScrapedText(value, 500);
}

export function parseVndPrice(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return null;
    }
    const rounded = Math.round(raw);
    return rounded >= MIN_VALID_VND_PRICE && rounded <= MAX_VALID_VND_PRICE
      ? rounded
      : null;
  }

  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = normalizeWhitespace(raw).replace(/(?:[.,]00)(?=\s|$|₫|đ|vnd)/gi, '');
  const match = trimmed.match(/\d{1,3}(?:[.,]\d{3})+|\d{5,9}/);
  if (!match) {
    return null;
  }

  const numeric = Number(match[0].replace(/[.,]/g, ''));
  if (
    !Number.isInteger(numeric) ||
    numeric < MIN_VALID_VND_PRICE ||
    numeric > MAX_VALID_VND_PRICE
  ) {
    return null;
  }

  return numeric;
}

function getShopNameFromUrl(pageUrl: string): string {
  try {
    return new URL(pageUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}

function findMatchingAdapter(shopHost: string): ShopAdapter | null {
  return (
    SHOP_ADAPTERS.find(
      (adapter) =>
        shopHost === adapter.domain || shopHost.endsWith(`.${adapter.domain}`),
    ) ?? null
  );
}

function extractFallbackTitle($: cheerio.CheerioAPI): string | null {
  const candidates = [
    $('h1').first().text(),
    $('meta[property="og:title"]').attr('content'),
    $('meta[name="title"]').attr('content'),
    $('title').first().text(),
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const clean = normalizeWhitespace(candidate);
      if (clean.length > 0) {
        return clean;
      }
    }
  }
  return null;
}

function detectStockFromText(text: string): boolean | null {
  const lower = text.toLowerCase();
  if (/(?:hết hàng|tạm hết|ngừng kinh doanh|out of stock)/i.test(lower)) {
    return false;
  }
  if (/(?:còn hàng|sẵn hàng|mua ngay|thêm vào giỏ|in stock)/i.test(lower)) {
    return true;
  }
  return null;
}

function parseAvailabilityUrl(value: unknown): boolean | null {
  if (typeof value !== 'string') {
    return null;
  }
  const lower = value.toLowerCase();
  if (lower.includes('instock')) {
    return true;
  }
  if (lower.includes('outofstock') || lower.includes('soldout') || lower.includes('discontinued')) {
    return false;
  }
  return null;
}

function isChallengePage(html: string): boolean {
  const lower = html.toLowerCase();
  return CHALLENGE_MARKERS.some((marker) => lower.includes(marker));
}

function tryShopAdapter(
  $: cheerio.CheerioAPI,
  pageUrl: string,
  shopHost: string,
): PcPricePayload | null {
  const adapter = findMatchingAdapter(shopHost);
  if (!adapter) {
    return null;
  }

  let matchedPrice: number | null = null;
  for (const selector of adapter.priceSelectors) {
    const el = $(selector).first();
    if (el.length === 0) {
      continue;
    }
    const rawCandidate = el.attr('data-price') ?? el.attr('content') ?? el.text();
    const parsed = parseVndPrice(rawCandidate);
    if (parsed !== null) {
      matchedPrice = parsed;
      break;
    }
  }

  if (matchedPrice === null) {
    return null;
  }

  let title: string | null = null;
  for (const selector of adapter.titleSelectors) {
    const text = normalizeWhitespace($(selector).first().text());
    if (text.length > 0) {
      title = text;
      break;
    }
  }
  title ??= extractFallbackTitle($);

  const stockAreaText = normalizeWhitespace($('body').text().slice(0, 6000));

  return PcPricePayloadSchema.parse({
    url: pageUrl,
    shop: adapter.shopName,
    productTitle: title ? sanitizeScrapedText(title, 180) || null : null,
    price: matchedPrice,
    currency: 'VND',
    inStock: detectStockFromText(stockAreaText),
    extractionMethod: 'shop-adapter',
  });
}

function isProductType(rawType: unknown): boolean {
  if (typeof rawType === 'string') {
    return rawType.toLowerCase().includes('product');
  }
  if (Array.isArray(rawType)) {
    return rawType.some((entry) => isProductType(entry));
  }
  return false;
}

function collectProductNodes(node: unknown, out: Record<string, unknown>[]): void {
  if (Array.isArray(node)) {
    for (const item of node) {
      collectProductNodes(item, out);
    }
    return;
  }

  if (typeof node !== 'object' || node === null) {
    return;
  }

  const record = node as Record<string, unknown>;
  if (isProductType(record['@type'])) {
    out.push(record);
  }

  if (Array.isArray(record['@graph'])) {
    collectProductNodes(record['@graph'], out);
  }
}

function extractOfferPriceAndStock(offers: unknown): {
  price: number;
  inStock: boolean | null;
} | null {
  const offerList = Array.isArray(offers) ? offers : [offers];

  for (const candidate of offerList) {
    if (typeof candidate !== 'object' || candidate === null) {
      continue;
    }
    const offer = candidate as Record<string, unknown>;

    const currency = offer['priceCurrency'];
    if (typeof currency === 'string' && currency.trim() !== '' && currency.trim().toUpperCase() !== 'VND') {
      continue;
    }

    const price = parseVndPrice(offer['price'] ?? offer['lowPrice']);
    if (price !== null) {
      return {
        price,
        inStock: parseAvailabilityUrl(offer['availability']),
      };
    }
  }

  return null;
}

function tryJsonLd(
  $: cheerio.CheerioAPI,
  pageUrl: string,
  shopHost: string,
): PcPricePayload | null {
  const scripts = $('script[type="application/ld+json"]').toArray();

  for (const script of scripts) {
    const rawText = $(script).text().trim();
    if (!rawText) {
      continue;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      continue;
    }

    const products: Record<string, unknown>[] = [];
    collectProductNodes(parsedJson, products);

    for (const product of products) {
      const offerInfo = extractOfferPriceAndStock(product['offers']);
      if (!offerInfo) {
        continue;
      }

      const rawProductName =
        typeof product['name'] === 'string' && product['name'].trim() !== ''
          ? sanitizeScrapedText(product['name'], 180)
          : extractFallbackTitle($);
      const productName = rawProductName ? sanitizeScrapedText(rawProductName, 180) || null : null;

      return PcPricePayloadSchema.parse({
        url: pageUrl,
        shop: shopHost,
        productTitle: productName,
        price: offerInfo.price,
        currency: 'VND',
        inStock: offerInfo.inStock,
        extractionMethod: 'json-ld',
      });
    }
  }

  return null;
}

function tryMetaTags(
  $: cheerio.CheerioAPI,
  pageUrl: string,
  shopHost: string,
): PcPricePayload | null {
  const currencyMeta =
    $('meta[property="product:price:currency"]').attr('content') ??
    $('meta[property="og:price:currency"]').attr('content') ??
    $('meta[itemprop="priceCurrency"]').attr('content');

  if (
    typeof currencyMeta === 'string' &&
    currencyMeta.trim() !== '' &&
    currencyMeta.trim().toUpperCase() !== 'VND'
  ) {
    return null;
  }

  const priceCandidates = [
    $('meta[property="product:price:amount"]').attr('content'),
    $('meta[property="og:price:amount"]').attr('content'),
    $('meta[itemprop="price"]').attr('content'),
    $('[itemprop="price"]').attr('content'),
    $('meta[name="twitter:data1"]').attr('content'),
  ];

  let matchedPrice: number | null = null;
  for (const candidate of priceCandidates) {
    const parsed = parseVndPrice(candidate);
    if (parsed !== null) {
      matchedPrice = parsed;
      break;
    }
  }

  if (matchedPrice === null) {
    return null;
  }

  const availabilityMeta =
    $('meta[property="product:availability"]').attr('content') ??
    $('meta[property="og:availability"]').attr('content');

  const fallbackTitle = extractFallbackTitle($);
  return PcPricePayloadSchema.parse({
    url: pageUrl,
    shop: shopHost,
    productTitle: fallbackTitle ? sanitizeScrapedText(fallbackTitle, 180) || null : null,
    price: matchedPrice,
    currency: 'VND',
    inStock: parseAvailabilityUrl(availabilityMeta) ?? detectStockFromText(availabilityMeta ?? ''),
    extractionMethod: 'meta-tag',
  });
}

export function parsePcPriceHtml(html: string, pageUrl: string): PcPricePayload {
  if (isChallengePage(html)) {
    throw new SafeFetchError(
      'BLOCKED_OR_DYNAMIC',
      'Trang bán hàng yêu cầu xác minh chống bot / Cloudflare. Vui lòng nhập giá thủ công.',
      422,
    );
  }

  const $ = cheerio.load(html);
  const shopHost = getShopNameFromUrl(pageUrl);

  const fromAdapter = tryShopAdapter($, pageUrl, shopHost);
  if (fromAdapter) {
    return fromAdapter;
  }

  const fromJsonLd = tryJsonLd($, pageUrl, shopHost);
  if (fromJsonLd) {
    return fromJsonLd;
  }

  const fromMeta = tryMetaTags($, pageUrl, shopHost);
  if (fromMeta) {
    return fromMeta;
  }

  throw new SafeFetchError(
    'BLOCKED_OR_DYNAMIC',
    'Không đọc được giá VNĐ từ HTML tĩnh (trang có thể render bằng JavaScript/CSR hoặc đã chặn). Vui lòng nhập giá thủ công.',
    422,
  );
}

export async function scrapePcPrice(rawUrl: string): Promise<PcPricePayload> {
  const response = await safeFetchText(rawUrl, {
    timeoutMs: 8000,
  });

  if (response.status === 403 || response.status === 429) {
    throw new SafeFetchError(
      'BLOCKED_OR_DYNAMIC',
      `Trang cửa hàng từ chối truy cập tự động (HTTP ${response.status}). Vui lòng nhập giá thủ công.`,
      422,
    );
  }

  if (response.status === 503 && isChallengePage(response.text)) {
    throw new SafeFetchError(
      'BLOCKED_OR_DYNAMIC',
      'Trang cửa hàng bật bảo vệ Cloudflare (HTTP 503). Vui lòng nhập giá thủ công.',
      422,
    );
  }

  if (!response.ok) {
    throw new SafeFetchError(
      'UPSTREAM_ERROR',
      `Cửa hàng trả về mã lỗi HTTP ${response.status}.`,
      response.status,
    );
  }

  return parsePcPriceHtml(response.text, response.finalUrl);
}
