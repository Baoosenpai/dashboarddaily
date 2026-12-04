import { z } from 'zod';
import {
  CircuitBreakerOpenError,
  upstreamCircuitBreaker,
} from '@/lib/http/circuit-breaker';
import { SafeFetchError, safeFetchText } from '@/lib/http/safe-fetch';
import {
  StockQuoteItemSchema,
  VALID_STOCK_SYMBOL_REGEX,
  type StockQuoteItem,
} from '@/lib/schemas/api';
import { STOCK_PRESETS } from '@/lib/schemas/widgets';
import { sanitizeScrapedText } from '@/lib/security/validators';

export { STOCK_PRESETS };

const VN_KNOWN_TICKERS: ReadonlySet<string> = new Set([
  'FPT',
  'VCB',
  'HPG',
  'VNM',
  'MWG',
  'TCB',
  'VIC',
  'VHM',
  'VRE',
  'SSI',
  'MBB',
  'ACB',
  'BID',
  'CTG',
  'GAS',
  'SAB',
  'MSN',
  'STB',
  'VPB',
  'HDB',
  'TPB',
  'PNJ',
  'REE',
  'DGC',
  'GVR',
  'PLX',
  'POW',
  'BVH',
  'VJC',
  'SHB',
  'LPB',
  'EIB',
  'OCB',
  'VIB',
  'MSB',
  'DXG',
  'DIG',
  'PDR',
  'NVL',
  'KBC',
  'IDC',
  'SZC',
  'VND',
  'HCM',
  'VCI',
  'FRT',
  'DGW',
  'GMD',
  'HAH',
  'VHC',
  'CMG',
]);

const US_THREE_LETTER_TICKERS: ReadonlySet<string> = new Set([
  'AMD',
  'IBM',
  'ARM',
  'TSM',
  'SPY',
  'QQQ',
  'DIA',
  'IWM',
  'GLD',
  'SLV',
  'VOO',
  'VTI',
  'JPM',
  'BAC',
  'WMT',
  'DIS',
  'NKE',
  'MCD',
  'XOM',
  'CVX',
  'CAT',
  'UNH',
  'JNJ',
  'PFE',
  'MRK',
  'LLY',
  'NIO',
  'BHP',
  'RIO',
]);

export interface NormalizedStockSymbol {
  displaySymbol: string;
  yahooSymbol: string;
}

export function normalizeYahooStockSymbol(rawSymbol: string): NormalizedStockSymbol {
  const clean = rawSymbol.trim().toUpperCase();

  if (!VALID_STOCK_SYMBOL_REGEX.test(clean)) {
    throw new SafeFetchError(
      'VALIDATION_ERROR',
      'Mã chứng khoán không hợp lệ.',
    );
  }

  if (clean === '^VNINDEX' || clean === 'VNINDEX' || clean === '^VNINDEX.VN') {
    return {
      displaySymbol: '^VNINDEX',
      yahooSymbol: '^VNINDEX.VN',
    };
  }

  if (clean.endsWith('.VN')) {
    return {
      displaySymbol: clean.slice(0, -3),
      yahooSymbol: clean,
    };
  }

  if (
    VN_KNOWN_TICKERS.has(clean) ||
    (/^[A-Z]{3}$/.test(clean) && !US_THREE_LETTER_TICKERS.has(clean))
  ) {
    return {
      displaySymbol: clean,
      yahooSymbol: `${clean}.VN`,
    };
  }

  return {
    displaySymbol: clean,
    yahooSymbol: clean,
  };
}

const YahooChartResponseSchema = z.object({
  chart: z.object({
    result: z
      .array(
        z.object({
          meta: z.object({
            symbol: z.string().optional(),
            currency: z.string().optional(),
            exchangeName: z.string().optional(),
            shortName: z.string().optional(),
            longName: z.string().optional(),
            regularMarketPrice: z.number().optional(),
            chartPreviousClose: z.number().optional(),
            previousClose: z.number().optional(),
            regularMarketTime: z.number().optional(),
          }),
          indicators: z
            .object({
              quote: z
                .array(
                  z.object({
                    close: z.array(z.number().nullable()).optional(),
                  }),
                )
                .optional(),
            })
            .optional(),
        }),
      )
      .nullable(),
    error: z
      .object({
        code: z.string().optional(),
        description: z.string().optional(),
      })
      .nullable()
      .optional(),
  }),
});

export function parseYahooChartResponse(
  rawJson: unknown,
  displaySymbol: string,
  yahooSymbol: string,
): StockQuoteItem {
  const parsed = YahooChartResponseSchema.safeParse(rawJson);
  if (!parsed.success || !parsed.data.chart.result || parsed.data.chart.result.length === 0) {
    throw new SafeFetchError(
      'PARSE_FAILED',
      `Không tìm thấy dữ liệu biểu đồ cho mã ${displaySymbol}.`,
    );
  }

  const result = parsed.data.chart.result[0]!;
  const meta = result.meta;
  const rawCloses = result.indicators?.quote?.[0]?.close ?? [];
  const validCloses = rawCloses.filter(
    (val): val is number => typeof val === 'number' && Number.isFinite(val),
  );

  const price =
    typeof meta.regularMarketPrice === 'number' &&
    Number.isFinite(meta.regularMarketPrice)
      ? meta.regularMarketPrice
      : validCloses[validCloses.length - 1];

  if (price === undefined || !Number.isFinite(price) || price < 0) {
    throw new SafeFetchError(
      'PARSE_FAILED',
      `Thiếu giá thị trường hợp lệ cho mã ${displaySymbol}.`,
    );
  }

  const prevFromMeta =
    typeof meta.previousClose === 'number' &&
    Number.isFinite(meta.previousClose) &&
    meta.previousClose > 0
      ? meta.previousClose
      : undefined;

  const seriesPrev =
    validCloses.length >= 2 ? validCloses[validCloses.length - 2] : undefined;
  const prevFromSeries =
    seriesPrev !== undefined && seriesPrev > 0 ? seriesPrev : undefined;

  const prevFromChart =
    typeof meta.chartPreviousClose === 'number' &&
    Number.isFinite(meta.chartPreviousClose) &&
    meta.chartPreviousClose > 0
      ? meta.chartPreviousClose
      : undefined;

  const previousClose = prevFromMeta ?? prevFromSeries ?? prevFromChart ?? price;
  const change = Number((price - previousClose).toFixed(4));
  const changePercent =
    previousClose > 0 ? Number(((change / previousClose) * 100).toFixed(2)) : 0;

  return StockQuoteItemSchema.parse({
    symbol: displaySymbol,
    yahooSymbol: sanitizeScrapedText(meta.symbol ?? yahooSymbol, 32) || yahooSymbol,
    shortName:
      sanitizeScrapedText(meta.shortName ?? meta.longName ?? displaySymbol, 120) ||
      displaySymbol,
    currency: sanitizeScrapedText(
      meta.currency ?? (yahooSymbol.endsWith('.VN') ? 'VND' : 'USD'),
      16,
    ),
    exchangeName: meta.exchangeName
      ? sanitizeScrapedText(meta.exchangeName, 40) || undefined
      : undefined,
    price,
    previousClose,
    change,
    changePercent,
    marketTime:
      typeof meta.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime)
        ? new Date(meta.regularMarketTime * 1000).toISOString()
        : undefined,
  });
}

const YAHOO_CIRCUIT_KEY = 'yahoo-finance';

export async function fetchYahooStockQuote(rawSymbol: string): Promise<StockQuoteItem> {
  const { displaySymbol, yahooSymbol } = normalizeYahooStockSymbol(rawSymbol);

  const circuitCheck = upstreamCircuitBreaker.canRequest(YAHOO_CIRCUIT_KEY);
  if (!circuitCheck.allowed) {
    console.warn('[circuit-breaker]', {
      source: YAHOO_CIRCUIT_KEY,
      state: circuitCheck.state,
      retryAfterMs: circuitCheck.retryAfterMs,
    });
    throw new CircuitBreakerOpenError(YAHOO_CIRCUIT_KEY, circuitCheck.retryAfterMs);
  }

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol,
  )}?interval=1d&range=5d`;

  try {
    const response = await safeFetchText(url, {
      timeoutMs: 8000,
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new SafeFetchError(
        'UPSTREAM_ERROR',
        `Yahoo Finance trả về mã lỗi HTTP ${response.status} cho ${displaySymbol}.`,
        response.status,
      );
    }

    let json: unknown;
    try {
      json = JSON.parse(response.text);
    } catch {
      throw new SafeFetchError(
        'PARSE_FAILED',
        `Phản hồi từ Yahoo Finance cho mã ${displaySymbol} không phải JSON hợp lệ.`,
      );
    }

    const parsed = parseYahooChartResponse(json, displaySymbol, yahooSymbol);
    upstreamCircuitBreaker.recordSuccess(YAHOO_CIRCUIT_KEY);
    return parsed;
  } catch (error) {
    const isUnknownTicker404 =
      error instanceof SafeFetchError &&
      error.code === 'UPSTREAM_ERROR' &&
      error.status === 404;
    if (!isUnknownTicker404 && !(error instanceof CircuitBreakerOpenError)) {
      upstreamCircuitBreaker.recordFailure(YAHOO_CIRCUIT_KEY);
    }
    throw error;
  }
}
