import * as cheerio from 'cheerio';
import {
  SafeFetchError,
  safeFetchText,
  type DnsLookupFn,
} from '@/lib/http/safe-fetch';
import type {
  PcSearchCacheEntry,
  PcSearchHealthResponse,
  PcSearchProbeErrorCode,
  PcSearchProbeItem,
  PcSearchProbeStatus,
  PcSearchProbeTier,
  PcSearchQuote,
  PcSearchSourceId,
  PcSearchSummary,
} from '@/lib/schemas/api';
import { isHttpsUrl, sanitizeScrapedText } from '@/lib/security/validators';

export const PC_SEARCH_SHOP_TIMEOUT_MS = 5500;
export const PC_SEARCH_MAX_RESPONSE_BYTES = 1_500_000;
export const PC_SEARCH_MIN_PRICE_VND = 100_000;
export const PC_SEARCH_MAX_PRICE_VND = 200_000_000;

export const PC_SEARCH_ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'www.anphatpc.com.vn',
  'anphatpc.com.vn',
  'www.phucanh.vn',
  'phucanh.vn',
  'nguyencongpc.vn',
  'www.nguyencongpc.vn',
  'hacom.vn',
  'www.hacom.vn',
  'tncstore.vn',
  'www.tncstore.vn',
  'kccshop.vn',
  'www.kccshop.vn',
  'hoanghapc.vn',
  'www.hoanghapc.vn',
  'memoryzone.com.vn',
  'www.memoryzone.com.vn',
  'gearvn.com',
  'www.gearvn.com',
]);

interface PcSearchShopConfig {
  sourceId: PcSearchSourceId;
  sourceName: string;
  tier: PcSearchProbeTier;
  origin: string;
  buildUrl: (encodedQuery: string) => string;
  buildAlternateUrls?: (encodedQuery: string) => readonly string[];
  cardSelectorGroups: readonly string[];
  titleLinkSelectors: readonly string[];
  priceSelectors: readonly string[];
}

const SHARED_CARD_SELECTORS: readonly string[] = [
  '.p-item',
  '.p-item-v2',
  '.product-item',
  '.pro-item',
  '.pro-loop',
  '.proloop',
  '.product-loop',
  '.item-product',
  '.cate-product-item',
  '.product-box',
  '.item_product_main',
  '.product-info-container',
  '[data-product-id]',
];

const SHARED_TITLE_LINK_SELECTORS: readonly string[] = [
  'a.p-name',
  '.p-name a',
  '.p-info a',
  '.product-name a',
  'h3.product-name a',
  '.proloop-name a',
  'h3.proloop-name a',
  '.pro-name a',
  '.product-title a',
  'a.product-title',
  'h3 a',
  'h2 a',
  'h4 a',
];

const SHARED_PRICE_SELECTORS: readonly string[] = [
  '.p-price',
  '.p-price-new',
  '.giaban',
  '.gia-km',
  '.price-new',
  '.special-price .price',
  '.price-box .price',
  '.proloop-price--highlight',
  '.pro-price',
  '.product-price__current-price',
  '.product-price',
  '.current-price',
  '.price',
  '[data-price]',
];

const BROWSER_FETCH_HEADERS: Readonly<Record<string, string>> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
  'Upgrade-Insecure-Requests': '1',
};

export const PC_SEARCH_SHOPS: Record<PcSearchSourceId, PcSearchShopConfig> = {
  anphatpc: {
    sourceId: 'anphatpc',
    sourceName: 'An Phát PC',
    tier: 'primary',
    origin: 'https://www.anphatpc.com.vn',
    buildUrl: (encodedQuery) =>
      `https://www.anphatpc.com.vn/tim?scat_id=&q=${encodedQuery}`,
    cardSelectorGroups: ['.p-item', '.product-item', '.pro-item', '.cate-product-item'],
    titleLinkSelectors: ['a.p-name', '.p-name a', 'h3 a', '.pro-name a', 'h2 a'],
    priceSelectors: ['.p-price', '.p-price-new', '.price-new', '.price', '[data-price]'],
  },
  phucanh: {
    sourceId: 'phucanh',
    sourceName: 'Phúc Anh',
    tier: 'primary',
    origin: 'https://www.phucanh.vn',
    buildUrl: (encodedQuery) => `https://www.phucanh.vn/tim?q=${encodedQuery}`,
    cardSelectorGroups: ['.p-item', '.p-item-v2', '.product-item', '.pro-item'],
    titleLinkSelectors: ['a.p-name', '.p-name a', 'h3 a', 'h2 a', '.p-info a'],
    priceSelectors: ['.p-price', '.p-price-new', '.price-new', '.price', '[data-price]'],
  },
  nguyencongpc: {
    sourceId: 'nguyencongpc',
    sourceName: 'Nguyễn Công PC',
    tier: 'primary',
    origin: 'https://nguyencongpc.vn',
    buildUrl: (encodedQuery) => `https://nguyencongpc.vn/tim?q=${encodedQuery}`,
    cardSelectorGroups: ['.p-item', '.product-item', '.pro-item', '.item-product'],
    titleLinkSelectors: ['a.p-name', '.p-name a', 'h3 a', '.pro-name a', 'h2 a'],
    priceSelectors: ['.p-price', '.p-price-new', '.price-new', '.price', '[data-price]'],
  },
  hacom: {
    sourceId: 'hacom',
    sourceName: 'HACOM',
    tier: 'primary',
    origin: 'https://hacom.vn',
    buildUrl: (encodedQuery) => `https://hacom.vn/tim?q=${encodedQuery}`,
    cardSelectorGroups: ['.p-item', '.p-item-v2', '.product-item', '.pro-item'],
    titleLinkSelectors: ['a.p-name', '.p-name a', 'h3 a', '.pro-name a', 'h2 a'],
    priceSelectors: ['.p-price', '.gia-km', '.giaban', '.price-new', '.price', '[data-price]'],
  },
  tncstore: {
    sourceId: 'tncstore',
    sourceName: 'TNC Store',
    tier: 'primary',
    origin: 'https://tncstore.vn',
    buildUrl: (encodedQuery) =>
      `https://tncstore.vn/search?type=product&q=${encodedQuery}`,
    buildAlternateUrls: (encodedQuery) => [
      `https://www.tncstore.vn/tim?category=0&q=${encodedQuery}`,
    ],
    cardSelectorGroups: [
      '.pro-loop',
      '.proloop',
      '.product-loop',
      '.p-item',
      '.product-item',
    ],
    titleLinkSelectors: [
      '.proloop-name a',
      '.pro-name a',
      'a.p-name',
      '.p-name a',
      'h3 a',
    ],
    priceSelectors: [
      '.proloop-price--highlight',
      '.pro-price',
      '.p-price',
      '.current-price',
      '.price',
      '[data-price]',
    ],
  },
  kccshop: {
    sourceId: 'kccshop',
    sourceName: 'KCC Shop',
    tier: 'fallback',
    origin: 'https://kccshop.vn',
    buildUrl: (encodedQuery) => `https://kccshop.vn/tim?q=${encodedQuery}`,
    cardSelectorGroups: ['.p-item', '.product-item', '.pro-item', '.item-product'],
    titleLinkSelectors: ['a.p-name', '.p-name a', 'h3 a', '.pro-name a', 'h2 a'],
    priceSelectors: ['.p-price', '.p-price-new', '.price-new', '.price', '[data-price]'],
  },
  hoanghapc: {
    sourceId: 'hoanghapc',
    sourceName: 'Hoàng Hà PC',
    tier: 'fallback',
    origin: 'https://hoanghapc.vn',
    buildUrl: (encodedQuery) => `https://hoanghapc.vn/tim?q=${encodedQuery}`,
    cardSelectorGroups: ['.p-item', '.product-item', '.pro-item', '.item-product'],
    titleLinkSelectors: ['a.p-name', '.p-name a', 'h3 a', '.pro-name a', 'h2 a'],
    priceSelectors: ['.p-price', '.giaban', '.price-new', '.price', '[data-price]'],
  },
  memoryzone: {
    sourceId: 'memoryzone',
    sourceName: 'MemoryZone',
    tier: 'fallback',
    origin: 'https://memoryzone.com.vn',
    buildUrl: (encodedQuery) => `https://memoryzone.com.vn/search?query=${encodedQuery}`,
    cardSelectorGroups: [
      '.item_product_main',
      '.product-box',
      '.product-item',
      '.pro-loop',
    ],
    titleLinkSelectors: [
      '.product-name a',
      'h3.product-name a',
      'a.product-title',
      '.pro-name a',
      'h3 a',
    ],
    priceSelectors: [
      '.special-price .price',
      '.price-box .price',
      '.product-price',
      '.current-price',
      '.price',
      '[data-price]',
    ],
  },
  gearvn: {
    sourceId: 'gearvn',
    sourceName: 'GearVN',
    tier: 'fallback',
    origin: 'https://gearvn.com',
    buildUrl: (encodedQuery) =>
      `https://gearvn.com/search?type=product&q=${encodedQuery}`,
    cardSelectorGroups: ['.proloop', '.pro-loop', '.product-item', '.product-block'],
    titleLinkSelectors: [
      '.proloop-name a',
      'h3.proloop-name a',
      '.pro-name a',
      'h3 a',
      'a.product-title',
    ],
    priceSelectors: [
      '.proloop-price--highlight',
      '.pro-price',
      '.product-price__current-price',
      '.current-price',
      '[data-price]',
    ],
  },
};

export const PRIMARY_SOURCE_IDS: readonly PcSearchSourceId[] = [
  'anphatpc',
  'phucanh',
  'nguyencongpc',
  'hacom',
  'tncstore',
];

export const FALLBACK_SOURCE_IDS: readonly PcSearchSourceId[] = [
  'kccshop',
  'hoanghapc',
  'memoryzone',
  'gearvn',
];

export const ALL_PC_SEARCH_SOURCE_IDS: readonly PcSearchSourceId[] = [
  ...PRIMARY_SOURCE_IDS,
  ...FALLBACK_SOURCE_IDS,
];

const CHALLENGE_MARKERS: readonly string[] = [
  'cf-browser-verification',
  '__cf_chl_',
  'challenge-platform',
  'attention required! | cloudflare',
  'just a moment...',
  'checking your browser before accessing',
  'enable javascript and cookies to continue',
  'g-recaptcha',
  'hcaptcha',
];

const QUERY_STOP_TOKENS: ReadonlySet<string> = new Set([
  'chinh',
  'hang',
  'gia',
  're',
  'new',
  'bh',
  'vga',
  'ram',
  'ssd',
  'cpu',
  'o',
  'cung',
  'card',
  'man',
  'hinh',
]);

const OFF_TOPIC_PHRASES: ReadonlyArray<{ phrase: string; allowToken: string }> = [
  { phrase: 'pc gaming', allowToken: 'pc' },
  { phrase: 'bo pc', allowToken: 'pc' },
  { phrase: 'may tinh choi game', allowToken: 'pc' },
  { phrase: 'cau hinh pc', allowToken: 'pc' },
  { phrase: 'laptop', allowToken: 'laptop' },
  { phrase: 'notebook', allowToken: 'laptop' },
  { phrase: 'gia do', allowToken: 'gia' },
  { phrase: 'op lung', allowToken: 'op' },
  { phrase: 'day cap', allowToken: 'cap' },
  { phrase: 'cap noi', allowToken: 'cap' },
  { phrase: 'adapter', allowToken: 'adapter' },
  { phrase: 'tui dung', allowToken: 'tui' },
  { phrase: 'vo hop', allowToken: 'hop' },
];

const GENERATION_TAGS = ['ddr3', 'ddr4', 'ddr5', 'lpddr4', 'lpddr5'] as const;
const GPU_VARIANT_SUFFIXES = ['ti', 'super', 'xt', 'xtx'] as const;
const SSD_VARIANT_SUFFIXES = ['evo', 'pro', 'plus'] as const;

const NON_PRODUCT_LINK_TEXT = /^(?:xem\s*thêm|chi\s*tiết|mua\s*ngay|so\s*sánh|thêm\s*vào\s*giỏ|\s*)$/i;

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

function normalizeForMatch(raw: string): string {
  return normalizeWhitespace(stripVietnameseAccents(raw).toLowerCase())
    .replace(/(\d+)\s*(gb|tb|mb|mhz)\b/gi, '$1$2')
    .replace(/\bpcie\s*gen\s*(\d)/gi, 'gen$1');
}

function tokenizeNormalized(normalized: string): string[] {
  return normalized.match(/[a-z0-9]+/g) ?? [];
}

function extractStandaloneCapacities(normalized: string): Set<string> {
  const result = new Set<string>();
  const regex = /(?:^|[^a-z0-9])(?:\d+\s*x\s*)?(\d+(?:gb|tb|mb))(?=$|[^a-z0-9])/gi;
  for (const match of normalized.matchAll(regex)) {
    const full = match[0] ?? '';
    const cap = match[1]?.toLowerCase();
    // Skip kit sub-module expressions like "(2x16GB)" when extracting primary total capacity
    if (!cap || /\d\s*x\s*\d/i.test(full)) {
      continue;
    }
    result.add(cap);
  }
  return result;
}

export function isAllowedPcSearchHost(hostname: string): boolean {
  return PC_SEARCH_ALLOWED_HOSTS.has(hostname.toLowerCase());
}

export function buildPcSearchUrl(
  sourceId: PcSearchSourceId,
  model: string,
): string {
  const encodedQuery = encodeURIComponent(model.trim());
  return PC_SEARCH_SHOPS[sourceId].buildUrl(encodedQuery);
}

export function buildPcSearchUrls(
  sourceId: PcSearchSourceId,
  model: string,
): string[] {
  const shop = PC_SEARCH_SHOPS[sourceId];
  const encodedQuery = encodeURIComponent(model.trim());
  const primary = shop.buildUrl(encodedQuery);
  const alternates = shop.buildAlternateUrls?.(encodedQuery) ?? [];
  return [primary, ...alternates];
}

export function parseVndSearchPrice(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    const rounded = Math.round(raw);
    return rounded >= PC_SEARCH_MIN_PRICE_VND && rounded <= PC_SEARCH_MAX_PRICE_VND
      ? rounded
      : null;
  }

  if (typeof raw !== 'string') return null;

  const trimmed = normalizeWhitespace(raw).replace(/(?:[.,]00)(?=\s|$|₫|đ|vnd)/gi, '');
  if (/^[+-]\s*\d/.test(trimmed) || trimmed.includes('%')) {
    return null;
  }

  const ascii = stripVietnameseAccents(trimmed).toLowerCase();
  if (/^(?:-|—|–|--|0|lien he|dat truoc|n\/a)$/.test(ascii)) {
    return null;
  }

  const match = trimmed.match(/\d{1,3}(?:[.,]\d{3})+|\d{6,9}/);
  if (!match) {
    return null;
  }

  const numeric = Number(match[0].replace(/[.,]/g, ''));
  if (
    !Number.isInteger(numeric) ||
    numeric < PC_SEARCH_MIN_PRICE_VND ||
    numeric > PC_SEARCH_MAX_PRICE_VND
  ) {
    return null;
  }

  return numeric;
}

/**
 * Scores how closely a shop listing title matches the searched PC component model.
 * Returns -1 when a critical spec mismatch (DDR4 vs DDR5, 16GB vs 32GB, 4060 vs 4060 Ti,
 * off-topic PC bundle / laptop / accessory) is detected.
 */
export function scoreModelMatch(query: string, candidateTitle: string): number {
  const normQuery = normalizeForMatch(query);
  const normCandidate = normalizeForMatch(candidateTitle);

  if (!normQuery || !normCandidate) {
    return -1;
  }

  const rawQueryTokens = tokenizeNormalized(normQuery);
  const queryTokens = rawQueryTokens.filter((t) => !QUERY_STOP_TOKENS.has(t));
  const effectiveQueryTokens = queryTokens.length > 0 ? queryTokens : rawQueryTokens;
  if (effectiveQueryTokens.length === 0) {
    return -1;
  }

  const queryTokenSet = new Set(rawQueryTokens);
  const candidateTokens = tokenizeNormalized(normCandidate);
  const candidateTokenSet = new Set(candidateTokens);

  // 1. Disqualify off-topic bundles/laptops/accessories unless the query asks for them
  for (const rule of OFF_TOPIC_PHRASES) {
    if (
      normCandidate.includes(rule.phrase) &&
      !normQuery.includes(rule.phrase) &&
      !queryTokenSet.has(rule.allowToken)
    ) {
      return -1;
    }
  }
  if (
    /^\s*pc\b|\b(?:pc\s*gaming|bo\s*pc|build\s*pc|cau\s*hinh\s*pc|bo\s*may|case\s*(?:pc|may\s*tinh))\b/.test(
      normCandidate,
    ) &&
    !queryTokenSet.has('pc') &&
    !normQuery.includes('bo may')
  ) {
    return -1;
  }
  if (
    /(?:^|[^\w])(?:op|cap)(?=$|[^\w])/.test(normCandidate) &&
    !queryTokenSet.has('op') &&
    !queryTokenSet.has('cap')
  ) {
    return -1;
  }

  // 2. Enforce exact memory generation (DDR4 vs DDR5)
  const queryGens = GENERATION_TAGS.filter((g) => queryTokenSet.has(g));
  const candidateGens = GENERATION_TAGS.filter((g) => candidateTokenSet.has(g));
  if (queryGens.length > 0 && candidateGens.length > 0) {
    const sharesGen = queryGens.some((g) => candidateTokenSet.has(g));
    if (!sharesGen) {
      return -1;
    }
  }

  // 3. Enforce standalone capacity match (16GB vs 32GB, 1TB vs 2TB)
  const queryCaps = extractStandaloneCapacities(normQuery);
  const candidateCaps = extractStandaloneCapacities(normCandidate);
  if (queryCaps.size > 0 && candidateCaps.size > 0) {
    const sharesCap = [...queryCaps].some((c) => candidateCaps.has(c));
    if (!sharesCap) {
      return -1;
    }
  }

  // 4. Enforce critical GPU suffix variants (e.g., 4060 vs 4060 Ti / 4060 Super)
  for (const suffix of GPU_VARIANT_SUFFIXES) {
    const inQuery = queryTokenSet.has(suffix);
    const inCandidate = candidateTokenSet.has(suffix);
    if (inQuery !== inCandidate) {
      return -1;
    }
  }

  // 5. Disqualify mismatched SSD tier suffix when query specifies EVO vs PRO/PLUS
  const querySsdTiers = SSD_VARIANT_SUFFIXES.filter((s) => queryTokenSet.has(s));
  const candidateSsdTiers = SSD_VARIANT_SUFFIXES.filter((s) =>
    candidateTokenSet.has(s),
  );
  if (querySsdTiers.length > 0 && candidateSsdTiers.length > 0) {
    const sharesTier = querySsdTiers.some((s) => candidateTokenSet.has(s));
    if (!sharesTier) {
      return -1;
    }
  }

  // 6. Score positive token overlap (strictly requiring numeric model numbers like 4060/990/7500f)
  const compactCandidate = candidateTokens.join('');
  let matchedWeight = 0;
  let totalWeight = 0;

  for (const token of effectiveQueryTokens) {
    const isModelNumber = /\d/.test(token);
    const weight = isModelNumber ? 2.5 : 1.0;
    totalWeight += weight;

    if (candidateTokenSet.has(token)) {
      matchedWeight += weight;
    } else if (token.length >= 4 && compactCandidate.includes(token)) {
      matchedWeight += weight * 0.85;
    } else if (isModelNumber) {
      // Missing critical model number or capacity token -> disqualify
      return -1;
    }
  }

  const ratio = totalWeight > 0 ? matchedWeight / totalWeight : 0;
  if (ratio < 0.6) {
    return -1;
  }

  // Base score on overlap ratio, gently rewarding concise exact titles
  const lengthBonus = Math.max(0, 1 - normCandidate.length / 180) * 0.25;
  return Number((ratio * 10 + lengthBonus).toFixed(4));
}

function isChallengeHtml(html: string): boolean {
  const lower = html.toLowerCase();
  return CHALLENGE_MARKERS.some((marker) => lower.includes(marker));
}

function resolveShopUrl(
  rawHref: string | undefined,
  origin: string,
): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (
    !trimmed ||
    trimmed === '#' ||
    trimmed.startsWith('/tim?') ||
    trimmed.startsWith('/search?') ||
    /^javascript:/i.test(trimmed)
  ) {
    return null;
  }

  try {
    const resolved = new URL(trimmed, origin);
    if (resolved.protocol !== 'https:' || !isAllowedPcSearchHost(resolved.hostname)) {
      return null;
    }
    const clean = resolved.toString();
    return isHttpsUrl(clean) ? clean : null;
  } catch {
    return null;
  }
}

export interface ParsedShopHtmlDetailed {
  quote: PcSearchQuote;
  score: number;
  candidatesCount: number;
  probeStatus: PcSearchProbeStatus;
  errorCode: PcSearchProbeErrorCode | null;
  errorDetail: string | null;
}

export function parseShopSearchHtmlDetailed(
  sourceId: PcSearchSourceId,
  html: string,
  query: string,
  originOverride?: string,
): ParsedShopHtmlDetailed {
  const shop = PC_SEARCH_SHOPS[sourceId];
  const baseOrigin = originOverride ?? shop.origin;

  if (isChallengeHtml(html)) {
    return {
      quote: {
        sourceId,
        sourceName: shop.sourceName,
        matchedTitle: null,
        priceVnd: null,
        url: null,
        status: 'error',
      },
      score: -1,
      candidatesCount: 0,
      probeStatus: 'blocked',
      errorCode: 'cloudflare',
      errorDetail: 'Bị Cloudflare/anti-bot chặn',
    };
  }

  const $ = cheerio.load(html);
  type CheerioSelection = ReturnType<cheerio.CheerioAPI>;

  let cardElements: CheerioSelection = $([]);
  for (const selector of [
    ...shop.cardSelectorGroups,
    ...SHARED_CARD_SELECTORS,
  ]) {
    const found = $(selector).filter((_idx, el) => {
      const node = $(el);
      return node.closest('nav, header, footer').length === 0;
    });
    if (found.length > 0) {
      cardElements = found;
      break;
    }
  }

  // Fallback container scan for unfamiliar HuraSoft/Haravan templates (article / li / product-card)
  if (cardElements.length === 0) {
    const genericCards = $('article, li, .product-card, .product-col, [data-product]')
      .filter((_idx, el) => {
        const node = $(el);
        if (node.closest('nav, header, footer').length > 0) return false;
        const anchors = node.find('a[href]');
        if (anchors.length === 0 || anchors.length > 6) return false;
        // Skip wrapper containers that wrap multiple nested product-like cards
        if (node.find('article, li, .product-card, .product-col').length > 0) {
          return false;
        }
        return /\d{3}[.,]\d{3}/.test(node.text());
      })
      .slice(0, 48);
    cardElements = genericCards;
  }

  if (cardElements.length === 0) {
    return {
      quote: {
        sourceId,
        sourceName: shop.sourceName,
        matchedTitle: null,
        priceVnd: null,
        url: null,
        status: 'not_found',
      },
      score: -1,
      candidatesCount: 0,
      probeStatus: 'parse_empty',
      errorCode: 'parse_empty',
      errorDetail: 'Trang 200 nhưng không khớp selector',
    };
  }

  const combinedTitleSelectors = [
    ...new Set([...shop.titleLinkSelectors, ...SHARED_TITLE_LINK_SELECTORS]),
  ];
  const combinedPriceSelectors = [
    ...new Set([...shop.priceSelectors, ...SHARED_PRICE_SELECTORS]),
  ];

  let candidatesCount = 0;
  let bestCandidate: {
    score: number;
    matchedTitle: string;
    priceVnd: number;
    url: string;
  } | null = null;

  cardElements.each((_idx, cardEl) => {
    const card = $(cardEl);

    let title = '';
    let href: string | undefined;
    for (const sel of combinedTitleSelectors) {
      const linkEl = card.find(sel).first();
      if (linkEl.length > 0) {
        const candidateTitle = normalizeWhitespace(
          linkEl.attr('title') || linkEl.text(),
        );
        const candidateHref = linkEl.attr('href');
        if (
          candidateTitle &&
          !NON_PRODUCT_LINK_TEXT.test(candidateTitle) &&
          candidateHref
        ) {
          title = candidateTitle;
          href = candidateHref;
          break;
        }
      }
    }

    if (!title) {
      card.find('a[href]').each((_aIdx, anchorEl) => {
        if (title) return;
        const anchor = $(anchorEl);
        const text = normalizeWhitespace(anchor.attr('title') || anchor.text());
        const candidateHref = anchor.attr('href');
        if (
          text &&
          text.length >= 6 &&
          !NON_PRODUCT_LINK_TEXT.test(text) &&
          candidateHref
        ) {
          title = text;
          href = candidateHref;
        }
      });
    }

    const resolvedUrl = resolveShopUrl(href, baseOrigin);
    if (!title || !resolvedUrl) {
      return;
    }

    // Clone card and strip old/compare strike-through prices before extracting price
    const priceScope = card.clone();
    priceScope
      .find(
        'del, s, .old-price, .p-old-price, .price-old, .compare-price, .proloop-price--compare, .price-compare, .market-price, .p-market-price, [class*="old-price"], [class*="price-old"], [class*="compare-price"]',
      )
      .remove();

    let priceVnd: number | null = null;
    for (const sel of combinedPriceSelectors) {
      const priceEl = priceScope.find(sel).first();
      if (priceEl.length === 0) continue;
      const candidate =
        priceEl.attr('data-price') ?? priceEl.attr('content') ?? priceEl.text();
      const parsed = parseVndSearchPrice(candidate);
      if (parsed !== null) {
        priceVnd = parsed;
        break;
      }
    }

    // Generic nearest VND fallback within the same card container
    if (priceVnd === null) {
      priceScope.find('strong, b, span, p, div').each((_pIdx, el) => {
        if (priceVnd !== null) return;
        const node = $(el);
        if (node.children().length > 2) return;
        const parsed = parseVndSearchPrice(
          node.attr('data-price') ?? node.text(),
        );
        if (parsed !== null) {
          priceVnd = parsed;
        }
      });
    }

    candidatesCount += 1;

    const score = scoreModelMatch(query, title);
    if (score < 0 || priceVnd === null) {
      return;
    }

    if (
      !bestCandidate ||
      score > bestCandidate.score ||
      (score === bestCandidate.score && priceVnd < bestCandidate.priceVnd)
    ) {
      bestCandidate = {
        score,
        matchedTitle: sanitizeScrapedText(title, 180),
        priceVnd,
        url: resolvedUrl,
      };
    }
  });

  if (candidatesCount === 0) {
    return {
      quote: {
        sourceId,
        sourceName: shop.sourceName,
        matchedTitle: null,
        priceVnd: null,
        url: null,
        status: 'not_found',
      },
      score: -1,
      candidatesCount: 0,
      probeStatus: 'parse_empty',
      errorCode: 'parse_empty',
      errorDetail: 'Trang 200 nhưng không khớp selector',
    };
  }

  if (!bestCandidate) {
    return {
      quote: {
        sourceId,
        sourceName: shop.sourceName,
        matchedTitle: null,
        priceVnd: null,
        url: null,
        status: 'not_found',
      },
      score: -1,
      candidatesCount,
      probeStatus: 'no_match',
      errorCode: 'no_match',
      errorDetail: `Có ${candidatesCount} sản phẩm nhưng không khớp đúng model`,
    };
  }

  const picked = bestCandidate as {
    score: number;
    matchedTitle: string;
    priceVnd: number;
    url: string;
  };

  return {
    quote: {
      sourceId,
      sourceName: shop.sourceName,
      matchedTitle: picked.matchedTitle,
      priceVnd: picked.priceVnd,
      url: picked.url,
      status: 'ok',
    },
    score: picked.score,
    candidatesCount,
    probeStatus: 'ok',
    errorCode: null,
    errorDetail: null,
  };
}

export function parseShopSearchHtml(
  sourceId: PcSearchSourceId,
  html: string,
  query: string,
): PcSearchQuote {
  return parseShopSearchHtmlDetailed(sourceId, html, query).quote;
}

export interface SearchPcShopOptions {
  fetchFn?: typeof fetch;
  lookup?: DnsLookupFn;
}

export interface PcShopAttemptResult {
  quote: PcSearchQuote;
  score: number;
  tier: PcSearchProbeTier;
  searchUrl: string;
  probeStatus: PcSearchProbeStatus;
  errorCode: PcSearchProbeErrorCode | null;
  httpStatus: number | null;
  latencyMs: number;
  candidatesCount: number;
  errorDetail: string | null;
}

async function querySingleShopUrl(
  sourceId: PcSearchSourceId,
  url: string,
  model: string,
  opts?: SearchPcShopOptions,
): Promise<PcShopAttemptResult> {
  const shop = PC_SEARCH_SHOPS[sourceId];
  const startedAt = Date.now();
  const elapsed = () => Math.max(0, Date.now() - startedAt);

  try {
    const parsedTarget = new URL(url);
    if (!isAllowedPcSearchHost(parsedTarget.hostname)) {
      return {
        quote: {
          sourceId,
          sourceName: shop.sourceName,
          matchedTitle: null,
          priceVnd: null,
          url: null,
          status: 'error',
        },
        score: -1,
        tier: shop.tier,
        searchUrl: url,
        probeStatus: 'http_error',
        errorCode: 'network_error',
        httpStatus: null,
        latencyMs: elapsed(),
        candidatesCount: 0,
        errorDetail: 'Tên miền nguồn không nằm trong danh sách cho phép',
      };
    }

    const response = await safeFetchText(url, {
      timeoutMs: PC_SEARCH_SHOP_TIMEOUT_MS,
      maxBytes: PC_SEARCH_MAX_RESPONSE_BYTES,
      headers: BROWSER_FETCH_HEADERS,
      fetchFn: opts?.fetchFn,
      lookup: opts?.lookup,
    });

    const finalParsed = new URL(response.finalUrl);
    if (!isAllowedPcSearchHost(finalParsed.hostname)) {
      return {
        quote: {
          sourceId,
          sourceName: shop.sourceName,
          matchedTitle: null,
          priceVnd: null,
          url: null,
          status: 'error',
        },
        score: -1,
        tier: shop.tier,
        searchUrl: url,
        probeStatus: 'http_error',
        errorCode: 'network_error',
        httpStatus: response.status,
        latencyMs: elapsed(),
        candidatesCount: 0,
        errorDetail: 'Chuyển hướng sang tên miền không được phép',
      };
    }

    if (isChallengeHtml(response.text)) {
      const detail =
        response.status === 403
          ? 'Bị Cloudflare chặn (403)'
          : `Bị Cloudflare/anti-bot chặn (${response.status})`;
      return {
        quote: {
          sourceId,
          sourceName: shop.sourceName,
          matchedTitle: null,
          priceVnd: null,
          url: null,
          status: 'error',
        },
        score: -1,
        tier: shop.tier,
        searchUrl: response.finalUrl,
        probeStatus: 'blocked',
        errorCode: 'cloudflare',
        httpStatus: response.status,
        latencyMs: elapsed(),
        candidatesCount: 0,
        errorDetail: detail,
      };
    }

    if (!response.ok) {
      const isBlocked403 = response.status === 403;
      return {
        quote: {
          sourceId,
          sourceName: shop.sourceName,
          matchedTitle: null,
          priceVnd: null,
          url: null,
          status: 'error',
        },
        score: -1,
        tier: shop.tier,
        searchUrl: response.finalUrl,
        probeStatus: isBlocked403 ? 'blocked' : 'http_error',
        errorCode: isBlocked403 ? 'cloudflare' : 'http_error',
        httpStatus: response.status,
        latencyMs: elapsed(),
        candidatesCount: 0,
        errorDetail: isBlocked403
          ? 'Bị Cloudflare/WAF chặn (403)'
          : `Lỗi HTTP ${response.status}`,
      };
    }

    const parsed = parseShopSearchHtmlDetailed(
      sourceId,
      response.text,
      model,
      finalParsed.origin,
    );

    return {
      quote: parsed.quote,
      score: parsed.score,
      tier: shop.tier,
      searchUrl: response.finalUrl,
      probeStatus: parsed.probeStatus,
      errorCode: parsed.errorCode,
      httpStatus: response.status,
      latencyMs: elapsed(),
      candidatesCount: parsed.candidatesCount,
      errorDetail: parsed.errorDetail,
    };
  } catch (err) {
    const latencyMs = elapsed();
    const isTimeout =
      (err instanceof SafeFetchError && err.code === 'UPSTREAM_TIMEOUT') ||
      (err instanceof Error &&
        (err.name === 'TimeoutError' || err.name === 'AbortError'));

    if (isTimeout) {
      return {
        quote: {
          sourceId,
          sourceName: shop.sourceName,
          matchedTitle: null,
          priceVnd: null,
          url: null,
          status: 'error',
        },
        score: -1,
        tier: shop.tier,
        searchUrl: url,
        probeStatus: 'timeout',
        errorCode: 'timeout',
        httpStatus: null,
        latencyMs,
        candidatesCount: 0,
        errorDetail: 'Hết thời gian chờ (5.5s)',
      };
    }

    const ssrfBlocked =
      err instanceof SafeFetchError && err.code === 'SSRF_BLOCKED';
    return {
      quote: {
        sourceId,
        sourceName: shop.sourceName,
        matchedTitle: null,
        priceVnd: null,
        url: null,
        status: 'error',
      },
      score: -1,
      tier: shop.tier,
      searchUrl: url,
      probeStatus: 'http_error',
      errorCode: 'network_error',
      httpStatus: null,
      latencyMs,
      candidatesCount: 0,
      errorDetail: ssrfBlocked
        ? 'Bị chặn bởi bộ lọc bảo mật SSRF'
        : err instanceof Error && err.message
          ? err.message.slice(0, 120)
          : 'Lỗi kết nối mạng tới cửa hàng',
    };
  }
}

export async function querySingleShopDetailed(
  sourceId: PcSearchSourceId,
  model: string,
  opts?: SearchPcShopOptions,
): Promise<PcShopAttemptResult> {
  const urls = buildPcSearchUrls(sourceId, model);
  let lastResult = await querySingleShopUrl(sourceId, urls[0]!, model, opts);

  if (
    urls.length > 1 &&
    lastResult.quote.status !== 'ok' &&
    (lastResult.errorCode === 'parse_empty' ||
      (lastResult.errorCode === 'http_error' && lastResult.httpStatus === 404))
  ) {
    for (const altUrl of urls.slice(1)) {
      const altResult = await querySingleShopUrl(sourceId, altUrl, model, opts);
      lastResult = {
        ...altResult,
        latencyMs: lastResult.latencyMs + altResult.latencyMs,
      };
      if (altResult.quote.status === 'ok') {
        break;
      }
    }
  }

  return lastResult;
}

export function computePcSearchSummary(
  quotes: readonly PcSearchQuote[],
): PcSearchSummary {
  const okQuotes = quotes.filter(
    (q): q is PcSearchQuote & { priceVnd: number } =>
      q.status === 'ok' && q.priceVnd !== null,
  );

  if (okQuotes.length === 0) {
    return {
      minPriceVnd: null,
      maxPriceVnd: null,
      spreadVnd: null,
      bestSourceName: null,
      matchedCount: 0,
    };
  }

  let cheapest = okQuotes[0]!;
  let highest = okQuotes[0]!;

  for (const quote of okQuotes) {
    if (quote.priceVnd < cheapest.priceVnd) {
      cheapest = quote;
    }
    if (quote.priceVnd > highest.priceVnd) {
      highest = quote;
    }
  }

  return {
    minPriceVnd: cheapest.priceVnd,
    maxPriceVnd: highest.priceVnd,
    spreadVnd: highest.priceVnd - cheapest.priceVnd,
    bestSourceName: cheapest.sourceName,
    matchedCount: Math.min(3, okQuotes.length),
  };
}

function makeErrorAttempt(
  sourceId: PcSearchSourceId,
  model: string,
): PcShopAttemptResult {
  const shop = PC_SEARCH_SHOPS[sourceId];
  return {
    quote: {
      sourceId,
      sourceName: shop.sourceName,
      matchedTitle: null,
      priceVnd: null,
      url: null,
      status: 'error',
    },
    score: -1,
    tier: shop.tier,
    searchUrl: buildPcSearchUrl(sourceId, model),
    probeStatus: 'http_error',
    errorCode: 'network_error',
    httpStatus: null,
    latencyMs: 0,
    candidatesCount: 0,
    errorDetail: 'Lỗi bất thường khi truy vấn cửa hàng',
  };
}

export async function searchPcModelPrices(
  model: string,
  opts?: SearchPcShopOptions,
): Promise<PcSearchCacheEntry> {
  // Batch 1: query 5 SSR-friendly high-priority sources concurrently
  const settledPrimary = await Promise.allSettled(
    PRIMARY_SOURCE_IDS.map((sourceId) =>
      querySingleShopDetailed(sourceId, model, opts),
    ),
  );

  const primaryAttempts: PcShopAttemptResult[] = settledPrimary.map(
    (res, idx) =>
      res.status === 'fulfilled'
        ? res.value
        : makeErrorAttempt(PRIMARY_SOURCE_IDS[idx]!, model),
  );

  const okPrimaryCount = primaryAttempts.filter(
    (a) => a.quote.status === 'ok' && a.quote.priceVnd !== null,
  ).length;

  let allAttempts: PcShopAttemptResult[] = [...primaryAttempts];

  // Batch 2: query 4 fallback sources concurrently whenever < 3 primary shops succeeded
  if (okPrimaryCount < 3) {
    const settledFallback = await Promise.allSettled(
      FALLBACK_SOURCE_IDS.map((sourceId) =>
        querySingleShopDetailed(sourceId, model, opts),
      ),
    );
    const fallbackAttempts: PcShopAttemptResult[] = settledFallback.map(
      (res, idx) =>
        res.status === 'fulfilled'
          ? res.value
          : makeErrorAttempt(FALLBACK_SOURCE_IDS[idx]!, model),
    );
    allAttempts = [...primaryAttempts, ...fallbackAttempts];
  }

  const okAttempts = allAttempts
    .filter((a) => a.quote.status === 'ok' && a.quote.priceVnd !== null)
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.3) {
        return b.score - a.score;
      }
      return (a.quote.priceVnd ?? Infinity) - (b.quote.priceVnd ?? Infinity);
    });

  // Sort the selected top 3 matched quotes by ascending VND price for transparent comparison
  const topOkQuotes = okAttempts
    .slice(0, 3)
    .sort((a, b) => (a.quote.priceVnd ?? Infinity) - (b.quote.priceVnd ?? Infinity))
    .map((a) => a.quote);

  const finalQuotes: PcSearchQuote[] = [...topOkQuotes];

  if (finalQuotes.length < 3) {
    const nonOkAttempts = allAttempts
      .filter((a) => a.quote.status !== 'ok')
      .sort((a, b) => {
        if (a.quote.status !== b.quote.status) {
          return a.quote.status === 'not_found' ? -1 : 1;
        }
        return a.tier === b.tier ? 0 : a.tier === 'primary' ? -1 : 1;
      });

    for (const attempt of nonOkAttempts) {
      if (finalQuotes.length >= 3) break;
      finalQuotes.push(attempt.quote);
    }
  }

  return {
    model,
    quotes: finalQuotes,
    summary: computePcSearchSummary(finalQuotes),
    updatedAt: new Date().toISOString(),
  };
}

export async function probeAllPcSources(
  model: string,
  opts?: SearchPcShopOptions,
): Promise<PcSearchHealthResponse> {
  const settled = await Promise.allSettled(
    ALL_PC_SEARCH_SOURCE_IDS.map((sourceId) =>
      querySingleShopDetailed(sourceId, model, opts),
    ),
  );

  const sources: PcSearchProbeItem[] = settled.map((res, idx) => {
    const sourceId = ALL_PC_SEARCH_SOURCE_IDS[idx]!;
    const attempt =
      res.status === 'fulfilled'
        ? res.value
        : makeErrorAttempt(sourceId, model);

    return {
      sourceId: attempt.quote.sourceId,
      sourceName: attempt.quote.sourceName,
      tier: attempt.tier,
      searchUrl: attempt.searchUrl,
      status: attempt.probeStatus,
      errorCode: attempt.errorCode,
      httpStatus: attempt.httpStatus,
      latencyMs: attempt.latencyMs,
      candidatesFound: attempt.candidatesCount,
      matchedTitle: attempt.quote.matchedTitle,
      priceVnd: attempt.quote.priceVnd,
      productUrl: attempt.quote.url,
      errorDetail: attempt.errorDetail,
    };
  });

  const okCount = sources.filter((s) => s.status === 'ok').length;

  return {
    sources,
    summary: {
      totalSources: sources.length,
      okCount,
      failedCount: sources.length - okCount,
      testedModel: model,
      testedAt: new Date().toISOString(),
    },
  };
}
