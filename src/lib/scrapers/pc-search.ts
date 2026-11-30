import * as cheerio from 'cheerio';
import { safeFetchText, type DnsLookupFn } from '@/lib/http/safe-fetch';
import type {
  PcSearchCacheEntry,
  PcSearchQuote,
  PcSearchSourceId,
  PcSearchSummary,
} from '@/lib/schemas/api';
import { isHttpsUrl } from '@/lib/security/validators';

export const PC_SEARCH_SHOP_TIMEOUT_MS = 5500;
export const PC_SEARCH_MAX_RESPONSE_BYTES = 1_500_000;
export const PC_SEARCH_MIN_PRICE_VND = 100_000;
export const PC_SEARCH_MAX_PRICE_VND = 200_000_000;

export const PC_SEARCH_ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'hoanghapc.vn',
  'www.hoanghapc.vn',
  'www.anphatpc.com.vn',
  'anphatpc.com.vn',
  'memoryzone.com.vn',
  'www.memoryzone.com.vn',
  'gearvn.com',
  'www.gearvn.com',
]);

interface PcSearchShopConfig {
  sourceId: PcSearchSourceId;
  sourceName: string;
  origin: string;
  buildUrl: (encodedQuery: string) => string;
  cardSelectorGroups: readonly string[];
  titleLinkSelectors: readonly string[];
  priceSelectors: readonly string[];
}

export const PC_SEARCH_SHOPS: Record<PcSearchSourceId, PcSearchShopConfig> = {
  hoanghapc: {
    sourceId: 'hoanghapc',
    sourceName: 'Hoàng Hà PC',
    origin: 'https://hoanghapc.vn',
    buildUrl: (encodedQuery) => `https://hoanghapc.vn/tim?q=${encodedQuery}`,
    cardSelectorGroups: ['.p-item', '.product-item', '.pro-item', '.item-product'],
    titleLinkSelectors: ['a.p-name', '.p-name a', 'h3 a', '.pro-name a', 'h2 a'],
    priceSelectors: ['.p-price', '.giaban', '.price-new', '.price', '[data-price]'],
  },
  anphatpc: {
    sourceId: 'anphatpc',
    sourceName: 'An Phát PC',
    origin: 'https://www.anphatpc.com.vn',
    buildUrl: (encodedQuery) =>
      `https://www.anphatpc.com.vn/tim?scat_id=&q=${encodedQuery}`,
    cardSelectorGroups: ['.p-item', '.product-item', '.pro-item', '.cate-product-item'],
    titleLinkSelectors: ['a.p-name', '.p-name a', 'h3 a', '.pro-name a', 'h2 a'],
    priceSelectors: ['.p-price', '.p-price-new', '.price-new', '.price', '[data-price]'],
  },
  memoryzone: {
    sourceId: 'memoryzone',
    sourceName: 'MemoryZone',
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

const PRIMARY_SOURCE_IDS: readonly PcSearchSourceId[] = [
  'hoanghapc',
  'anphatpc',
  'memoryzone',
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
  if (!trimmed || trimmed === '#' || /^javascript:/i.test(trimmed)) {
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

export function parseShopSearchHtml(
  sourceId: PcSearchSourceId,
  html: string,
  query: string,
): PcSearchQuote {
  const shop = PC_SEARCH_SHOPS[sourceId];

  if (isChallengeHtml(html)) {
    return {
      sourceId,
      sourceName: shop.sourceName,
      matchedTitle: null,
      priceVnd: null,
      url: null,
      status: 'error',
    };
  }

  const $ = cheerio.load(html);
  type CheerioSelection = ReturnType<cheerio.CheerioAPI>;
  let cardElements: CheerioSelection = $([]);
  for (const selector of shop.cardSelectorGroups) {
    const found = $(selector);
    if (found.length > 0) {
      cardElements = found;
      break;
    }
  }

  if (cardElements.length === 0) {
    return {
      sourceId,
      sourceName: shop.sourceName,
      matchedTitle: null,
      priceVnd: null,
      url: null,
      status: 'not_found',
    };
  }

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
    for (const sel of shop.titleLinkSelectors) {
      const linkEl = card.find(sel).first();
      if (linkEl.length > 0) {
        title = normalizeWhitespace(linkEl.attr('title') || linkEl.text());
        href = linkEl.attr('href');
        if (title && href) break;
      }
    }

    if (!title) {
      const fallbackAnchor = card.find('a[href]').first();
      title = normalizeWhitespace(fallbackAnchor.attr('title') || fallbackAnchor.text());
      href = fallbackAnchor.attr('href');
    }

    const resolvedUrl = resolveShopUrl(href, shop.origin);
    if (!title || !resolvedUrl) {
      return;
    }

    const score = scoreModelMatch(query, title);
    if (score < 0) {
      return;
    }

    // Clone card and strip old/compare strike-through prices before extracting price
    const priceScope = card.clone();
    priceScope
      .find(
        'del, s, .old-price, .p-old-price, .compare-price, .proloop-price--compare',
      )
      .remove();

    let priceVnd: number | null = null;
    for (const sel of shop.priceSelectors) {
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

    if (priceVnd === null) {
      return;
    }

    if (
      !bestCandidate ||
      score > bestCandidate.score ||
      (score === bestCandidate.score && priceVnd < bestCandidate.priceVnd)
    ) {
      bestCandidate = {
        score,
        matchedTitle: title.slice(0, 240),
        priceVnd,
        url: resolvedUrl,
      };
    }
  });

  if (!bestCandidate) {
    return {
      sourceId,
      sourceName: shop.sourceName,
      matchedTitle: null,
      priceVnd: null,
      url: null,
      status: 'not_found',
    };
  }

  const picked = bestCandidate as {
    score: number;
    matchedTitle: string;
    priceVnd: number;
    url: string;
  };

  return {
    sourceId,
    sourceName: shop.sourceName,
    matchedTitle: picked.matchedTitle,
    priceVnd: picked.priceVnd,
    url: picked.url,
    status: 'ok',
  };
}

export interface SearchPcShopOptions {
  fetchFn?: typeof fetch;
  lookup?: DnsLookupFn;
}

async function querySingleShop(
  sourceId: PcSearchSourceId,
  model: string,
  opts?: SearchPcShopOptions,
): Promise<PcSearchQuote> {
  const shop = PC_SEARCH_SHOPS[sourceId];
  const url = buildPcSearchUrl(sourceId, model);

  try {
    const parsedTarget = new URL(url);
    if (!isAllowedPcSearchHost(parsedTarget.hostname)) {
      return {
        sourceId,
        sourceName: shop.sourceName,
        matchedTitle: null,
        priceVnd: null,
        url: null,
        status: 'error',
      };
    }

    const response = await safeFetchText(url, {
      timeoutMs: PC_SEARCH_SHOP_TIMEOUT_MS,
      maxBytes: PC_SEARCH_MAX_RESPONSE_BYTES,
      fetchFn: opts?.fetchFn,
      lookup: opts?.lookup,
    });

    if (!response.ok) {
      return {
        sourceId,
        sourceName: shop.sourceName,
        matchedTitle: null,
        priceVnd: null,
        url: null,
        status: 'error',
      };
    }

    const finalHost = new URL(response.finalUrl).hostname;
    if (!isAllowedPcSearchHost(finalHost)) {
      return {
        sourceId,
        sourceName: shop.sourceName,
        matchedTitle: null,
        priceVnd: null,
        url: null,
        status: 'error',
      };
    }

    return parseShopSearchHtml(sourceId, response.text, model);
  } catch {
    return {
      sourceId,
      sourceName: shop.sourceName,
      matchedTitle: null,
      priceVnd: null,
      url: null,
      status: 'error',
    };
  }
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
    matchedCount: okQuotes.length,
  };
}

export async function searchPcModelPrices(
  model: string,
  opts?: SearchPcShopOptions,
): Promise<PcSearchCacheEntry> {
  const settledPrimary = await Promise.allSettled(
    PRIMARY_SOURCE_IDS.map((sourceId) => querySingleShop(sourceId, model, opts)),
  );

  const primaryQuotes: PcSearchQuote[] = settledPrimary.map((res, idx) => {
    const sourceId = PRIMARY_SOURCE_IDS[idx]!;
    if (res.status === 'fulfilled') {
      return res.value;
    }
    return {
      sourceId,
      sourceName: PC_SEARCH_SHOPS[sourceId].sourceName,
      matchedTitle: null,
      priceVnd: null,
      url: null,
      status: 'error',
    };
  });

  const okPrimary = primaryQuotes.filter((q) => q.status === 'ok');
  let finalQuotes = [...primaryQuotes];

  // Fallback to GearVN if fewer than 3 primary shops returned valid quotes
  if (okPrimary.length < 3) {
    const gearvnQuote = await querySingleShop('gearvn', model, opts);
    if (gearvnQuote.status === 'ok') {
      const replaceIdx = finalQuotes.findIndex((q) => q.status !== 'ok');
      if (replaceIdx !== -1) {
        finalQuotes[replaceIdx] = gearvnQuote;
      } else if (finalQuotes.length < 3) {
        finalQuotes.push(gearvnQuote);
      }
    }
  }

  finalQuotes = finalQuotes.slice(0, 3);

  return {
    model,
    quotes: finalQuotes,
    summary: computePcSearchSummary(finalQuotes),
    updatedAt: new Date().toISOString(),
  };
}
