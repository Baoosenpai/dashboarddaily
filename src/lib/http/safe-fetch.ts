import * as dns from 'node:dns/promises';
import * as https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import type { Transform } from 'node:stream';
import * as zlib from 'node:zlib';
import type { ApiErrorCode } from '@/lib/schemas/api';

export interface DnsLookupAddress {
  address: string;
  family: number;
}

export type DnsLookupFn = (
  hostname: string,
  options: { all: true },
) => Promise<DnsLookupAddress[]>;

export interface AssertSafeUrlOptions {
  lookup?: DnsLookupFn;
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
  fetchFn?: typeof fetch;
  lookup?: DnsLookupFn;
  httpsRequestFn?: typeof https.request;
}

export interface SafeFetchResult {
  ok: boolean;
  status: number;
  finalUrl: string;
  contentType: string | null;
  text: string;
}

export class SafeFetchError extends Error {
  readonly code: ApiErrorCode;
  readonly status?: number;

  constructor(code: ApiErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'SafeFetchError';
    this.code = code;
    this.status = status;
  }
}

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_REDIRECTS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

interface Ipv4CidrBlock {
  network: number;
  mask: number;
}

function ipv4FromOctets(a: number, b: number, c: number, d: number): number {
  return (((a & 0xff) << 24) | ((b & 0xff) << 16) | ((c & 0xff) << 8) | (d & 0xff)) >>> 0;
}

function cidrMask(prefixLen: number): number {
  if (prefixLen <= 0) {
    return 0;
  }
  if (prefixLen >= 32) {
    return 0xffffffff;
  }
  return (0xffffffff << (32 - prefixLen)) >>> 0;
}

function makeCidrBlock(a: number, b: number, c: number, d: number, prefixLen: number): Ipv4CidrBlock {
  const mask = cidrMask(prefixLen);
  return {
    network: (ipv4FromOctets(a, b, c, d) & mask) >>> 0,
    mask,
  };
}

const BLOCKED_IPV4_CIDRS: readonly Ipv4CidrBlock[] = [
  makeCidrBlock(0, 0, 0, 0, 8),         // "This" network
  makeCidrBlock(10, 0, 0, 0, 8),        // RFC 1918 private
  makeCidrBlock(100, 64, 0, 0, 10),     // RFC 6598 CGNAT
  makeCidrBlock(127, 0, 0, 0, 8),       // Loopback
  makeCidrBlock(169, 254, 0, 0, 16),    // Link-local & cloud metadata
  makeCidrBlock(172, 16, 0, 0, 12),     // RFC 1918 private
  makeCidrBlock(192, 0, 0, 0, 24),      // IETF protocol assignments
  makeCidrBlock(192, 0, 2, 0, 24),      // TEST-NET-1
  makeCidrBlock(192, 88, 99, 0, 24),    // 6to4 relay anycast
  makeCidrBlock(192, 168, 0, 0, 16),    // RFC 1918 private
  makeCidrBlock(198, 18, 0, 0, 15),     // Benchmarking
  makeCidrBlock(198, 51, 100, 0, 24),   // TEST-NET-2
  makeCidrBlock(203, 0, 113, 0, 24),    // TEST-NET-3
  makeCidrBlock(224, 0, 0, 0, 4),       // Multicast
  makeCidrBlock(240, 0, 0, 0, 4),       // Reserved / broadcast
];

function parseIpv4Int(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) {
    return null;
  }

  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const num = Number(part);
    if (num < 0 || num > 255) {
      return null;
    }
    octets.push(num);
  }

  const [a, b, c, d] = octets;
  if (a === undefined || b === undefined || c === undefined || d === undefined) {
    return null;
  }
  return ipv4FromOctets(a, b, c, d);
}

function isBlockedIpv4Int(ipInt: number): boolean {
  return BLOCKED_IPV4_CIDRS.some((block) => ((ipInt & block.mask) >>> 0) === block.network);
}

function parseIpv6Segments(rawIp: string): number[] | null {
  if (rawIp.includes('%')) {
    return null;
  }

  let normalized = rawIp.toLowerCase();
  const lastColon = normalized.lastIndexOf(':');
  if (lastColon !== -1 && normalized.slice(lastColon + 1).includes('.')) {
    const ipv4Part = normalized.slice(lastColon + 1);
    const ipv4Int = parseIpv4Int(ipv4Part);
    if (ipv4Int === null) {
      return null;
    }
    const hi = ((ipv4Int >>> 16) & 0xffff).toString(16);
    const lo = (ipv4Int & 0xffff).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = normalized.split('::');
  if (doubleColonParts.length > 2) {
    return null;
  }

  const parseGroupList = (part: string): number[] | null => {
    if (part === '') {
      return [];
    }
    const groups = part.split(':');
    const values: number[] = [];
    for (const group of groups) {
      if (!/^[0-9a-f]{1,4}$/.test(group)) {
        return null;
      }
      values.push(parseInt(group, 16));
    }
    return values;
  };

  if (doubleColonParts.length === 1) {
    const single = parseGroupList(doubleColonParts[0] ?? '');
    return single && single.length === 8 ? single : null;
  }

  const left = parseGroupList(doubleColonParts[0] ?? '');
  const right = parseGroupList(doubleColonParts[1] ?? '');
  if (!left || !right) {
    return null;
  }

  const missing = 8 - (left.length + right.length);
  if (missing < 1) {
    return null;
  }

  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function isBlockedIpv6(ip: string): boolean {
  const segments = parseIpv6Segments(ip);
  if (!segments) {
    return true;
  }

  const [s0, s1, s2, s3, s4, s5, s6, s7] = segments as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];

  // Unspecified (::) and Loopback (::1)
  if (s0 === 0 && s1 === 0 && s2 === 0 && s3 === 0 && s4 === 0 && s5 === 0) {
    if (s6 === 0 && (s7 === 0 || s7 === 1)) {
      return true;
    }
    // Deprecated IPv4-compatible IPv6 (::/96)
    return true;
  }

  // IPv4-mapped IPv6 (::ffff:0:0/96)
  if (s0 === 0 && s1 === 0 && s2 === 0 && s3 === 0 && s4 === 0 && s5 === 0xffff) {
    const embeddedIpv4 = (((s6 & 0xffff) << 16) | (s7 & 0xffff)) >>> 0;
    return isBlockedIpv4Int(embeddedIpv4);
  }

  // IPv4-translated (::ffff:0:0:0/96)
  if (s0 === 0 && s1 === 0 && s2 === 0 && s3 === 0 && s4 === 0xffff && s5 === 0) {
    const embeddedIpv4 = (((s6 & 0xffff) << 16) | (s7 & 0xffff)) >>> 0;
    return isBlockedIpv4Int(embeddedIpv4);
  }

  // NAT64 prefixes (64:ff9b::/96 and 64:ff9b:1::/48)
  if (s0 === 0x0064 && s1 === 0xff9b) {
    return true;
  }

  // Discard-only (100::/64)
  if (s0 === 0x0100 && s1 === 0 && s2 === 0 && s3 === 0) {
    return true;
  }

  // Teredo (2001::/32) & Documentation (2001:db8::/32)
  if (s0 === 0x2001 && (s1 === 0 || s1 === 0x0db8)) {
    return true;
  }

  // 6to4 (2002::/16) — check embedded IPv4
  if (s0 === 0x2002) {
    const embeddedIpv4 = (((s1 & 0xffff) << 16) | (s2 & 0xffff)) >>> 0;
    return isBlockedIpv4Int(embeddedIpv4);
  }

  // Unique Local Address (fc00::/7)
  if ((s0 & 0xfe00) === 0xfc00) {
    return true;
  }

  // Link-local (fe80::/10)
  if ((s0 & 0xffc0) === 0xfe80) {
    return true;
  }

  // Deprecated Site-local (fec0::/10)
  if ((s0 & 0xffc0) === 0xfec0) {
    return true;
  }

  // Multicast (ff00::/8)
  if ((s0 & 0xff00) === 0xff00) {
    return true;
  }

  return false;
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const unbracketed = rawIp.startsWith('[') && rawIp.endsWith(']')
    ? rawIp.slice(1, -1)
    : rawIp;
  const ipWithoutZone = unbracketed.split('%')[0] ?? unbracketed;
  const family = isIP(ipWithoutZone);

  if (family === 4) {
    const ipv4Int = parseIpv4Int(ipWithoutZone);
    return ipv4Int === null || isBlockedIpv4Int(ipv4Int);
  }

  if (family === 6) {
    return isBlockedIpv6(unbracketed);
  }

  return true;
}

function isBlockedHostname(hostname: string): boolean {
  return (
    hostname === '' ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  );
}

interface ValidatedExternalTarget {
  url: URL;
  resolvedAddresses: DnsLookupAddress[];
}

async function resolveAndValidateExternalUrl(
  rawUrl: string,
  opts?: AssertSafeUrlOptions,
): Promise<ValidatedExternalTarget> {
  if (typeof rawUrl !== 'string' || rawUrl.trim() === '' || rawUrl.length > 2048) {
    throw new SafeFetchError('VALIDATION_ERROR', 'URL không hợp lệ hoặc quá dài.');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SafeFetchError('VALIDATION_ERROR', 'URL không đúng định dạng.');
  }

  if (parsed.protocol !== 'https:') {
    throw new SafeFetchError(
      'SSRF_BLOCKED',
      'Chỉ cho phép truy cập địa chỉ HTTPS an toàn.',
    );
  }

  if (
    parsed.username !== '' ||
    parsed.password !== '' ||
    /^https:\/\/[^/?#]*@/i.test(rawUrl)
  ) {
    throw new SafeFetchError(
      'SSRF_BLOCKED',
      'URL không được phép chứa thông tin xác thực.',
    );
  }

  if (parsed.port !== '') {
    throw new SafeFetchError(
      'SSRF_BLOCKED',
      'Chỉ cho phép kết nối qua cổng HTTPS mặc định (443).',
    );
  }

  const rawHost = parsed.hostname.toLowerCase();
  const cleanHost =
    rawHost.startsWith('[') && rawHost.endsWith(']')
      ? rawHost.slice(1, -1)
      : rawHost;

  if (isBlockedHostname(cleanHost)) {
    throw new SafeFetchError(
      'SSRF_BLOCKED',
      'Không được phép truy cập tên miền nội bộ hoặc localhost.',
    );
  }

  const literalFamily = isIP(cleanHost);
  if (literalFamily !== 0) {
    if (isBlockedIpAddress(cleanHost)) {
      throw new SafeFetchError(
        'SSRF_BLOCKED',
        'Không được phép truy cập địa chỉ IP nội bộ hoặc hạn chế.',
      );
    }
    return {
      url: parsed,
      resolvedAddresses: [{ address: cleanHost, family: literalFamily }],
    };
  }

  const lookupFn: DnsLookupFn = opts?.lookup ?? dns.lookup;
  let records: DnsLookupAddress[];
  try {
    records = await lookupFn(cleanHost, { all: true });
  } catch {
    throw new SafeFetchError(
      'UPSTREAM_ERROR',
      'Không thể phân giải tên miền nguồn dữ liệu.',
    );
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new SafeFetchError(
      'SSRF_BLOCKED',
      'Tên miền đích không trả về địa chỉ IP hợp lệ.',
    );
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new SafeFetchError(
        'SSRF_BLOCKED',
        'Tên miền đích phân giải về địa chỉ IP nội bộ bị chặn.',
      );
    }
  }

  return {
    url: parsed,
    resolvedAddresses: records,
  };
}

export async function assertSafeExternalUrl(
  rawUrl: string,
  opts?: AssertSafeUrlOptions,
): Promise<URL> {
  const { url } = await resolveAndValidateExternalUrl(rawUrl, opts);
  return url;
}

/**
 * Returns a Node socket lookup function pinned exclusively to already-validated IPs,
 * preventing DNS rebinding TOCTOU between assertSafeExternalUrl and TCP connect.
 */
export function buildPinnedDnsLookup(
  addresses: readonly DnsLookupAddress[],
): LookupFunction {
  const normalized = addresses.map((entry) => ({
    address: entry.address,
    family: isIP(entry.address) === 6 ? 6 : 4,
  }));

  return (_hostname, options, callback) => {
    if (normalized.length === 0) {
      callback(new Error('No pinned IP addresses available'), '', 4);
      return;
    }

    if (
      typeof options === 'object' &&
      options !== null &&
      'all' in options &&
      options.all === true
    ) {
      (
        callback as unknown as (
          err: NodeJS.ErrnoException | null,
          addrs: Array<{ address: string; family: number }>,
        ) => void
      )(null, normalized);
      return;
    }

    const requestedFamily =
      typeof options === 'number' ? options : options?.family;
    const selected =
      requestedFamily && requestedFamily !== 0
        ? normalized.find((item) => item.family === requestedFamily) ?? normalized[0]!
        : normalized[0]!;

    callback(null, selected.address, selected.family);
  };
}

async function readStreamWithLimit(
  response: Response,
  maxBytes: number,
): Promise<string> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      await response.body?.cancel();
      throw new SafeFetchError(
        'PAYLOAD_TOO_LARGE',
        `Dữ liệu phản hồi vượt quá giới hạn ${maxBytes} bytes.`,
        413,
      );
    }
  }

  if (!response.body) {
    return '';
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let totalBytes = 0;
  let text = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new SafeFetchError(
            'PAYLOAD_TOO_LARGE',
            `Dữ liệu phản hồi vượt quá giới hạn ${maxBytes} bytes.`,
            413,
          );
        }
        text += decoder.decode(value, { stream: true });
      }
    }
    text += decoder.decode();
    return text;
  } finally {
    reader.releaseLock();
  }
}

function isAbortOrTimeoutError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('name' in error)) {
    return false;
  }
  const name = (error as { name: unknown }).name;
  return name === 'TimeoutError' || name === 'AbortError';
}

function mapRequestFailure(error: unknown, signal: AbortSignal): SafeFetchError {
  if (error instanceof SafeFetchError) {
    return error;
  }
  if (signal.aborted || isAbortOrTimeoutError(error)) {
    return new SafeFetchError(
      'UPSTREAM_TIMEOUT',
      'Kết nối tới máy chủ nguồn vượt quá thời gian chờ 8 giây.',
      504,
    );
  }
  return new SafeFetchError(
    'UPSTREAM_ERROR',
    'Không thể kết nối tới máy chủ nguồn.',
    502,
  );
}

interface PinnedResponseData {
  status: number;
  location: string | null;
  contentType: string | null;
  text: string;
}

function createDecompressStream(contentEncoding: string): Transform | null {
  if (!contentEncoding || contentEncoding === 'identity') {
    return null;
  }
  if (contentEncoding === 'gzip' || contentEncoding === 'x-gzip') {
    return zlib.createGunzip();
  }
  if (contentEncoding === 'deflate') {
    return zlib.createInflate();
  }
  if (contentEncoding === 'br') {
    return zlib.createBrotliDecompress();
  }
  return null;
}

async function pinnedHttpsGet(
  safeUrl: URL,
  resolvedAddresses: readonly DnsLookupAddress[],
  opts: {
    headers: Record<string, string>;
    signal: AbortSignal;
    maxBytes: number;
    requestFn?: typeof https.request;
  },
): Promise<PinnedResponseData> {
  if (opts.signal.aborted) {
    throw new SafeFetchError(
      'UPSTREAM_TIMEOUT',
      'Kết nối tới máy chủ nguồn vượt quá thời gian chờ 8 giây.',
      504,
    );
  }

  const requestFn = opts.requestFn ?? https.request;
  const rawHost = safeUrl.hostname.replace(/^\[|\]$/g, '');

  return new Promise<PinnedResponseData>((resolve, reject) => {
    let settled = false;
    const resolveOnce = (value: PinnedResponseData) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    const rejectOnce = (error: SafeFetchError) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    const req = requestFn(
      {
        protocol: 'https:',
        hostname: rawHost,
        port: 443,
        path: `${safeUrl.pathname}${safeUrl.search}`,
        method: 'GET',
        headers: {
          'Accept-Encoding': 'gzip, deflate, br',
          ...opts.headers,
        },
        agent: false,
        signal: opts.signal,
        lookup: buildPinnedDnsLookup(resolvedAddresses),
        ...(isIP(rawHost) === 0 ? { servername: rawHost } : {}),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const locationHeader = res.headers.location;
        const location =
          typeof locationHeader === 'string'
            ? locationHeader
            : Array.isArray(locationHeader)
              ? (locationHeader[0] ?? null)
              : null;
        const contentTypeHeader = res.headers['content-type'];
        const contentType =
          typeof contentTypeHeader === 'string' ? contentTypeHeader : null;

        if (REDIRECT_STATUSES.has(status)) {
          res.destroy();
          resolveOnce({ status, location, contentType, text: '' });
          return;
        }

        const contentLengthRaw = res.headers['content-length'];
        if (typeof contentLengthRaw === 'string') {
          const contentLength = Number(contentLengthRaw);
          if (Number.isFinite(contentLength) && contentLength > opts.maxBytes) {
            res.destroy();
            rejectOnce(
              new SafeFetchError(
                'PAYLOAD_TOO_LARGE',
                `Dữ liệu phản hồi vượt quá giới hạn ${opts.maxBytes} bytes.`,
                413,
              ),
            );
            return;
          }
        }

        const contentEncoding =
          String(res.headers['content-encoding'] ?? '')
            .split(',')[0]
            ?.trim()
            .toLowerCase() ?? '';
        const decompress = createDecompressStream(contentEncoding);

        let rawBytes = 0;
        let decodedBytes = 0;
        const decoder = new TextDecoder('utf-8');
        let text = '';

        const failPayloadTooLarge = () => {
          res.destroy();
          decompress?.destroy();
          rejectOnce(
            new SafeFetchError(
              'PAYLOAD_TOO_LARGE',
              `Dữ liệu phản hồi vượt quá giới hạn ${opts.maxBytes} bytes.`,
              413,
            ),
          );
        };

        res.on('error', (err) => {
          decompress?.destroy();
          rejectOnce(
            opts.signal.aborted || isAbortOrTimeoutError(err)
              ? new SafeFetchError(
                  'UPSTREAM_TIMEOUT',
                  'Đọc dữ liệu từ máy chủ nguồn vượt quá thời gian chờ.',
                  504,
                )
              : new SafeFetchError(
                  'UPSTREAM_ERROR',
                  'Lỗi khi đọc nội dung phản hồi từ máy chủ nguồn.',
                  502,
                ),
          );
        });

        res.on('close', () => {
          if (!settled && !res.complete) {
            decompress?.destroy();
            rejectOnce(
              opts.signal.aborted
                ? new SafeFetchError(
                    'UPSTREAM_TIMEOUT',
                    'Đọc dữ liệu từ máy chủ nguồn vượt quá thời gian chờ.',
                    504,
                  )
                : new SafeFetchError(
                    'UPSTREAM_ERROR',
                    'Kết nối tới máy chủ nguồn bị ngắt giữa chừng.',
                    502,
                  ),
            );
          }
        });

        if (decompress) {
          res.on('data', (chunk: Buffer) => {
            rawBytes += chunk.byteLength;
            if (rawBytes > opts.maxBytes) {
              failPayloadTooLarge();
            }
          });

          decompress.on('data', (chunk: Buffer) => {
            decodedBytes += chunk.byteLength;
            if (decodedBytes > opts.maxBytes) {
              failPayloadTooLarge();
              return;
            }
            text += decoder.decode(chunk, { stream: true });
          });

          decompress.on('end', () => {
            text += decoder.decode();
            resolveOnce({ status, location, contentType, text });
          });

          decompress.on('error', (err) => {
            res.destroy();
            rejectOnce(
              opts.signal.aborted || isAbortOrTimeoutError(err)
                ? new SafeFetchError(
                    'UPSTREAM_TIMEOUT',
                    'Đọc dữ liệu từ máy chủ nguồn vượt quá thời gian chờ.',
                    504,
                  )
                : new SafeFetchError(
                    'UPSTREAM_ERROR',
                    'Lỗi giải nén phản hồi từ máy chủ nguồn.',
                    502,
                  ),
            );
          });

          decompress.on('close', () => {
            if (!settled) {
              res.destroy();
              rejectOnce(
                new SafeFetchError(
                  'UPSTREAM_ERROR',
                  'Luồng giải nén dữ liệu đóng bất thường.',
                  502,
                ),
              );
            }
          });

          res.pipe(decompress);
        } else {
          res.on('data', (chunk: Buffer) => {
            decodedBytes += chunk.byteLength;
            if (decodedBytes > opts.maxBytes) {
              failPayloadTooLarge();
              return;
            }
            text += decoder.decode(chunk, { stream: true });
          });

          res.on('end', () => {
            text += decoder.decode();
            resolveOnce({ status, location, contentType, text });
          });
        }
      },
    );

    req.on('error', (err) => {
      rejectOnce(mapRequestFailure(err, opts.signal));
    });

    req.end();
  });
}

export async function safeFetchText(
  url: string,
  opts?: SafeFetchOptions,
): Promise<SafeFetchResult> {
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = opts?.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = opts?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const signal = AbortSignal.timeout(timeoutMs);

  const hasInjectedFetch =
    Boolean(opts?.fetchFn) ||
    typeof (globalThis.fetch as { mock?: unknown } | undefined)?.mock === 'object';
  const fetchFn = opts?.fetchFn ?? globalThis.fetch;

  let currentRawUrl = url;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const { url: safeUrl, resolvedAddresses } =
      await resolveAndValidateExternalUrl(currentRawUrl, {
        lookup: opts?.lookup,
      });

    const requestHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      ...opts?.headers,
    };

    if (!hasInjectedFetch) {
      const pinned = await pinnedHttpsGet(safeUrl, resolvedAddresses, {
        headers: requestHeaders,
        signal,
        maxBytes,
        requestFn: opts?.httpsRequestFn,
      });

      if (REDIRECT_STATUSES.has(pinned.status)) {
        if (!pinned.location) {
          throw new SafeFetchError(
            'UPSTREAM_ERROR',
            'Máy chủ chuyển hướng nhưng thiếu tiêu đề Location.',
            502,
          );
        }
        if (hop >= maxRedirects) {
          throw new SafeFetchError(
            'UPSTREAM_ERROR',
            `Vượt quá số lần chuyển hướng cho phép (${maxRedirects}).`,
            502,
          );
        }
        currentRawUrl = new URL(pinned.location, safeUrl).toString();
        continue;
      }

      return {
        ok: pinned.status >= 200 && pinned.status < 300,
        status: pinned.status,
        finalUrl: safeUrl.toString(),
        contentType: pinned.contentType,
        text: pinned.text,
      };
    }

    let response: Response;
    try {
      response = await fetchFn(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: requestHeaders,
      });
    } catch (error) {
      throw mapRequestFailure(error, signal);
    }

    if (REDIRECT_STATUSES.has(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (!location) {
        throw new SafeFetchError(
          'UPSTREAM_ERROR',
          'Máy chủ chuyển hướng nhưng thiếu tiêu đề Location.',
          502,
        );
      }
      if (hop >= maxRedirects) {
        throw new SafeFetchError(
          'UPSTREAM_ERROR',
          `Vượt quá số lần chuyển hướng cho phép (${maxRedirects}).`,
          502,
        );
      }
      currentRawUrl = new URL(location, safeUrl).toString();
      continue;
    }

    let text: string;
    try {
      text = await readStreamWithLimit(response, maxBytes);
    } catch (error) {
      if (error instanceof SafeFetchError) {
        throw error;
      }
      if (isAbortOrTimeoutError(error)) {
        throw new SafeFetchError(
          'UPSTREAM_TIMEOUT',
          'Đọc dữ liệu từ máy chủ nguồn vượt quá thời gian chờ.',
          504,
        );
      }
      throw new SafeFetchError(
        'UPSTREAM_ERROR',
        'Lỗi khi đọc nội dung phản hồi từ máy chủ nguồn.',
        502,
      );
    }

    return {
      ok: response.ok,
      status: response.status,
      finalUrl: safeUrl.toString(),
      contentType: response.headers.get('content-type'),
      text,
    };
  }

  throw new SafeFetchError(
    'UPSTREAM_ERROR',
    'Không thể hoàn tất yêu cầu chuyển hướng.',
    502,
  );
}
