'use client';

import { useEffect, useMemo } from 'react';
import {
  AlertCircle,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  MapPin,
  RotateCcw,
  Sun,
  Wind,
} from 'lucide-react';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import {
  WIDGET_REFRESH_INTERVALS_MS,
  useWidgetQuery,
} from '@/hooks/useWidgetQuery';
import type { WeatherIconKey } from '@/lib/domain/contracts';
import { describeWmoCodeVi, VN_CITY_PRESETS } from '@/lib/domain/weather-presets';
import type { WidgetComponentProps } from '@/lib/registry/types';
import type { WeatherPayload } from '@/lib/schemas/api';
import type { WeatherConfig } from '@/lib/schemas/widgets';

function formatTemp(celsius: number, unit: WeatherConfig['unit']): number {
  if (unit === 'fahrenheit') {
    return Math.round((celsius * 9) / 5 + 32);
  }
  return Math.round(celsius);
}

function renderWeatherIcon(iconKey: WeatherIconKey, sizeClass = 'h-6 w-6') {
  const props = {
    className: `${sizeClass} shrink-0 text-[var(--text-primary)]`,
    strokeWidth: 1.5,
    'aria-hidden': true as const,
  };
  switch (iconKey) {
    case 'sun':
      return <Sun {...props} />;
    case 'cloud-sun':
      return <CloudSun {...props} />;
    case 'cloud':
      return <Cloud {...props} />;
    case 'fog':
      return <CloudFog {...props} />;
    case 'rain':
      return <CloudRain {...props} />;
    case 'storm':
      return <CloudLightning {...props} />;
  }
}

function formatDayShort(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function WeatherWidget({
  instanceId,
  config,
  onConfigChange,
}: WidgetComponentProps<WeatherConfig>) {
  const shell = useWidgetShell();
  const settingsOpen = shell?.settingsOpen ?? false;
  const registerRefresh = shell?.registerRefresh;

  const hasValidLocation =
    Number.isFinite(config.lat) &&
    Number.isFinite(config.lon) &&
    config.cityName.trim().length > 0;

  const queryUrl = useMemo(() => {
    if (!hasValidLocation) return null;
    const params = new URLSearchParams({
      lat: String(config.lat),
      lon: String(config.lon),
      days: String(config.forecastDays),
    });
    return `/api/weather?${params.toString()}`;
  }, [hasValidLocation, config.lat, config.lon, config.forecastDays]);

  const { data, meta, error, isLoading, refetch } = useWidgetQuery<WeatherPayload>({
    url: queryUrl,
    enabled: hasValidLocation,
    refreshIntervalMs: WIDGET_REFRESH_INTERVALS_MS.weather,
  });

  useEffect(() => {
    if (!registerRefresh) return;
    registerRefresh(refetch);
    return () => registerRefresh(null);
  }, [registerRefresh, refetch]);

  const unitLabel = config.unit === 'fahrenheit' ? '°F' : '°C';
  const citySelectId = `weather-city-${instanceId}`;
  const daysSelectId = `weather-days-${instanceId}`;

  const handleCityChange = (cityId: string) => {
    const found = VN_CITY_PRESETS.find((c) => c.cityId === cityId);
    if (!found) return;
    onConfigChange({
      ...config,
      cityId: found.cityId,
      cityName: found.cityName,
      lat: found.lat,
      lon: found.lon,
    });
  };

  if (!hasValidLocation) {
    return (
      <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2.5 text-center">
        <MapPin className="h-5 w-5 text-[var(--text-secondary)]" strokeWidth={1.5} />
        <p className="text-xs text-[var(--text-secondary)]">
          Chưa chọn địa điểm thời tiết.
        </p>
        <button
          type="button"
          onClick={() => {
            const fallback = VN_CITY_PRESETS[0] ?? {
              cityId: 'hanoi',
              cityName: 'Hà Nội',
              lat: 21.0285,
              lon: 105.8542,
            };
            onConfigChange({
              ...config,
              cityId: fallback.cityId,
              cityName: fallback.cityName,
              lat: fallback.lat,
              lon: fallback.lon,
            });
          }}
          className="inline-flex h-8 items-center rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
        >
          Chọn Hà Nội mặc định
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {settingsOpen ? (
        <div className="space-y-2.5 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <label
              htmlFor={citySelectId}
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Thành phố / Khu vực
            </label>
            <select
              id={citySelectId}
              value={config.cityId}
              onChange={(event) => handleCityChange(event.target.value)}
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
            >
              {VN_CITY_PRESETS.map((city) => (
                <option key={city.cityId} value={city.cityId}>
                  {city.cityName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Đơn vị nhiệt độ
              </span>
              <div className="inline-flex h-8 w-full overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                {(['celsius', 'fahrenheit'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => onConfigChange({ ...config, unit })}
                    className={`flex-1 rounded text-xs font-medium ${
                      config.unit === unit
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {unit === 'celsius' ? '°C' : '°F'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor={daysSelectId}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Số ngày dự báo
              </label>
              <select
                id={daysSelectId}
                value={config.forecastDays}
                onChange={(event) =>
                  onConfigChange({
                    ...config,
                    forecastDays: Number(event.target.value) === 5 ? 5 : 3,
                  })
                }
                className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
              >
                <option value={3}>3 ngày</option>
                <option value={5}>5 ngày</option>
              </select>
            </div>
          </div>
        </div>
      ) : null}

      {!data && isLoading ? (
        <div
          aria-busy="true"
          aria-label="Đang tải dữ liệu thời tiết"
          className="space-y-3 min-h-[160px]"
        >
          <div className="flex items-center justify-between">
            <div className="h-8 w-20 rounded bg-[var(--bg-subtle)]" />
            <div className="h-4 w-24 rounded bg-[var(--bg-subtle)]" />
          </div>
          <div className="h-3 w-40 rounded bg-[var(--bg-subtle)]" />
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="h-4 w-full rounded bg-[var(--bg-subtle)]" />
            <div className="h-4 w-full rounded bg-[var(--bg-subtle)]" />
            <div className="h-4 w-full rounded bg-[var(--bg-subtle)]" />
          </div>
        </div>
      ) : !data && error ? (
        <div className="flex min-h-[160px] flex-col items-center justify-center gap-2.5 text-center">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" strokeWidth={1.5} />
          <p className="max-w-xs text-xs text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            Thử lại
          </button>
        </div>
      ) : !data ? (
        <div className="min-h-[160px]" aria-hidden="true" />
      ) : (
        <>
          {error || meta?.stale ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              <span className="min-w-0 truncate">
                {error
                  ? `Cập nhật lỗi, đang giữ dữ liệu cũ: ${error}`
                  : meta?.warning ?? 'Đang hiển thị dữ liệu thời tiết đã lưu.'}
              </span>
              <button
                type="button"
                onClick={() => void refetch()}
                className="shrink-0 font-medium underline underline-offset-2"
              >
                Thử lại
              </button>
            </div>
          ) : null}

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {config.cityName}
                </span>
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="tabular-nums text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {formatTemp(data.current.temperature, config.unit)}
                  {unitLabel}
                </span>
                <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                  Cảm giác {formatTemp(data.current.apparentTemperature, config.unit)}
                  {unitLabel}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {describeWmoCodeVi(data.current.weatherCode).label}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1.5">
              {renderWeatherIcon(
                describeWmoCodeVi(data.current.weatherCode).iconKey,
                'h-7 w-7',
              )}
              <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
                <span className="tabular-nums inline-flex items-center gap-1">
                  <Droplets className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {Math.round(data.current.humidity)}%
                </span>
                <span className="tabular-nums inline-flex items-center gap-1">
                  <Wind className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {Math.round(data.current.windSpeed)} km/h
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-2.5">
            <div className="divide-y divide-[var(--border-subtle)]">
              {data.daily.slice(0, config.forecastDays).map((day) => {
                const desc = describeWmoCodeVi(day.weatherCode);
                return (
                  <div
                    key={day.date}
                    className="flex items-center justify-between gap-2 py-1.5 text-xs"
                  >
                    <span className="w-24 shrink-0 truncate font-medium text-[var(--text-primary)]">
                      {formatDayShort(day.date)}
                    </span>
                    <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[var(--text-secondary)]">
                      {renderWeatherIcon(desc.iconKey, 'h-3.5 w-3.5')}
                      <span className="hidden truncate @xs:inline">{desc.label}</span>
                    </span>
                    {day.precipitationProbabilityMax !== null ? (
                      <span className="tabular-nums shrink-0 text-[11px] text-[var(--text-secondary)]">
                        {Math.round(day.precipitationProbabilityMax)}% mưa
                      </span>
                    ) : null}
                    <span className="tabular-nums shrink-0 text-right font-medium text-[var(--text-primary)]">
                      {formatTemp(day.tempMin, config.unit)}° /{' '}
                      {formatTemp(day.tempMax, config.unit)}°
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
