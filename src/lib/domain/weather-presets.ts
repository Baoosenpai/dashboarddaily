// Pre-worktree bootstrap stub — full implementation in Worktree A (Task A3)
import type { VnCityPreset, WeatherIconKey } from '@/lib/domain/contracts';

export const VN_CITY_PRESETS: readonly VnCityPreset[] = [
  { cityId: 'hanoi', cityName: 'Hà Nội', lat: 21.0285, lon: 105.8542 },
  { cityId: 'hcm', cityName: 'TP. Hồ Chí Minh', lat: 10.8231, lon: 106.6297 },
];

export function describeWmoCodeVi(_code: number): {
  label: string;
  iconKey: WeatherIconKey;
} {
  return { label: 'Trời quang', iconKey: 'sun' };
}
