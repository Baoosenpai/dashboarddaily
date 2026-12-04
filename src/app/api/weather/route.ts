import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { weatherCache } from '@/lib/cache/ttl-cache';
import {
  CircuitBreakerOpenError,
  upstreamCircuitBreaker,
} from '@/lib/http/circuit-breaker';
import { SafeFetchError, safeFetchText } from '@/lib/http/safe-fetch';
import {
  WeatherPayloadSchema,
  WeatherQuerySchema,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type WeatherPayload,
} from '@/lib/schemas/api';
import {
  FORCE_REFRESH_COOLDOWN_MS,
  apiErrorResponse,
  cdnCacheHeaders,
  enforceApiRateLimit,
} from '@/lib/security/api-guards';

export const dynamic = 'force-dynamic';

const OpenMeteoResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string().optional(),
  current: z.object({
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    relative_humidity_2m: z.number(),
    wind_speed_10m: z.number(),
    weather_code: z.number(),
    time: z.string(),
  }),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
    precipitation_probability_max: z.array(z.number().nullable()).optional(),
  }),
});

export async function GET(
  request: NextRequest,
): Promise<NextResponse<ApiSuccessResponse<WeatherPayload> | ApiErrorResponse>> {
  const rateLimited = enforceApiRateLimit(request, 'weather');
  if (rateLimited) {
    return rateLimited;
  }

  const { searchParams } = request.nextUrl;
  const rawLat = searchParams.get('lat');
  const rawLon = searchParams.get('lon');
  const rawDays = searchParams.get('days');

  if (
    rawLat === null ||
    rawLat.trim() === '' ||
    rawLon === null ||
    rawLon.trim() === ''
  ) {
    return apiErrorResponse(
      'VALIDATION_ERROR',
      'Thiếu tham số tọa độ lat hoặc lon.',
      400,
    );
  }

  const queryParsed = WeatherQuerySchema.safeParse({
    lat: rawLat,
    lon: rawLon,
    days: rawDays !== null && rawDays.trim() !== '' ? rawDays : undefined,
  });

  if (!queryParsed.success) {
    return apiErrorResponse(
      'VALIDATION_ERROR',
      'Tham số tọa độ hoặc số ngày dự báo không hợp lệ.',
      400,
    );
  }

  const roundedLat = Math.round(queryParsed.data.lat * 100) / 100;
  const roundedLon = Math.round(queryParsed.data.lon * 100) / 100;
  const days = queryParsed.data.days;
  const cacheKey = `${roundedLat.toFixed(2)},${roundedLon.toFixed(2)},days=${days}`;

  const requestedRefresh = request.nextUrl.searchParams.get('refresh') === '1';

  const cached = weatherCache.getEntry(cacheKey);
  const allowForceRefresh =
    requestedRefresh &&
    (!cached || Date.now() - cached.createdAt >= FORCE_REFRESH_COOLDOWN_MS);

  if (cached && cached.fresh && !allowForceRefresh) {
    return NextResponse.json(
      {
        data: cached.value,
        updatedAt: new Date(cached.createdAt).toISOString(),
        source: 'cache',
      },
      { headers: cdnCacheHeaders(900, { forceRefresh: requestedRefresh }) },
    );
  }

  const openMeteoUrl = new URL('https://api.open-meteo.com/v1/forecast');
  openMeteoUrl.searchParams.set('latitude', String(roundedLat));
  openMeteoUrl.searchParams.set('longitude', String(roundedLon));
  openMeteoUrl.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',
  );
  openMeteoUrl.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  );
  openMeteoUrl.searchParams.set('forecast_days', String(days));
  openMeteoUrl.searchParams.set('timezone', 'Asia/Ho_Chi_Minh');

  const WEATHER_CIRCUIT_KEY = 'open-meteo';

  try {
    const circuitCheck = upstreamCircuitBreaker.canRequest(WEATHER_CIRCUIT_KEY);
    if (!circuitCheck.allowed) {
      console.warn('[circuit-breaker]', {
        source: WEATHER_CIRCUIT_KEY,
        state: circuitCheck.state,
        retryAfterMs: circuitCheck.retryAfterMs,
      });
      throw new CircuitBreakerOpenError(
        WEATHER_CIRCUIT_KEY,
        circuitCheck.retryAfterMs,
      );
    }

    const response = await safeFetchText(openMeteoUrl.toString(), {
      timeoutMs: 8000,
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new SafeFetchError(
        'UPSTREAM_ERROR',
        `Open-Meteo trả về mã lỗi HTTP ${response.status}.`,
        response.status,
      );
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(response.text);
    } catch {
      throw new SafeFetchError(
        'PARSE_FAILED',
        'Phản hồi từ Open-Meteo không phải JSON hợp lệ.',
      );
    }

    const upstreamParsed = OpenMeteoResponseSchema.safeParse(rawJson);
    if (!upstreamParsed.success) {
      throw new SafeFetchError(
        'PARSE_FAILED',
        'Cấu trúc dữ liệu thời tiết từ Open-Meteo không khớp định dạng mong đợi.',
      );
    }

    const upstream = upstreamParsed.data;
    const dailyItems = upstream.daily.time
      .map((date, idx) => {
        const weatherCode = upstream.daily.weather_code[idx];
        const tempMax = upstream.daily.temperature_2m_max[idx];
        const tempMin = upstream.daily.temperature_2m_min[idx];
        if (
          weatherCode === undefined ||
          tempMax === undefined ||
          tempMin === undefined
        ) {
          return null;
        }
        return {
          date,
          weatherCode: Math.round(weatherCode),
          tempMax,
          tempMin,
          precipitationProbabilityMax:
            upstream.daily.precipitation_probability_max?.[idx] ?? null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .slice(0, days);

    const payload = WeatherPayloadSchema.parse({
      latitude: upstream.latitude,
      longitude: upstream.longitude,
      timezone: upstream.timezone ?? 'Asia/Ho_Chi_Minh',
      current: {
        temperature: upstream.current.temperature_2m,
        apparentTemperature: upstream.current.apparent_temperature,
        humidity: upstream.current.relative_humidity_2m,
        windSpeed: upstream.current.wind_speed_10m,
        weatherCode: Math.round(upstream.current.weather_code),
        observedAt: upstream.current.time,
      },
      daily: dailyItems,
    });

    upstreamCircuitBreaker.recordSuccess(WEATHER_CIRCUIT_KEY);

    const entry = weatherCache.set(cacheKey, payload);
    return NextResponse.json(
      {
        data: payload,
        updatedAt: new Date(entry.createdAt).toISOString(),
        source: 'live',
      },
      { headers: cdnCacheHeaders(900, { forceRefresh: requestedRefresh }) },
    );
  } catch (error) {
    const circuitOpen = error instanceof CircuitBreakerOpenError;
    if (!circuitOpen) {
      upstreamCircuitBreaker.recordFailure(WEATHER_CIRCUIT_KEY);
    }

    if (cached) {
      return NextResponse.json(
        {
          data: cached.value,
          updatedAt: new Date(cached.createdAt).toISOString(),
          source: 'stale-cache',
          stale: true,
          ...(circuitOpen ? { circuitOpen: true } : {}),
          warning:
            'Không thể kết nối Open-Meteo lúc này; đang hiển thị dữ liệu thời tiết đã lưu gần nhất.',
        },
        {
          headers: cdnCacheHeaders(900, {
            forceRefresh: requestedRefresh,
            stale: true,
          }),
        },
      );
    }

    if (circuitOpen) {
      return apiErrorResponse(
        'UPSTREAM_ERROR',
        'Nguồn Open-Meteo đang tạm ngưng tự động (circuit breaker mở).',
        503,
      );
    }

    if (error instanceof SafeFetchError) {
      const status =
        error.code === 'UPSTREAM_TIMEOUT'
          ? 504
          : error.code === 'PAYLOAD_TOO_LARGE'
            ? 413
            : 502;
      return apiErrorResponse(error.code, error.message, status);
    }

    return apiErrorResponse(
      'UPSTREAM_ERROR',
      'Không thể tải dữ liệu thời tiết từ Open-Meteo.',
      502,
    );
  }
}
