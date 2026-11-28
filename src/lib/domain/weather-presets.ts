import type { VnCityPreset, WeatherIconKey } from '@/lib/domain/contracts';

export const VN_CITY_PRESETS: readonly VnCityPreset[] = [
  { cityId: 'hanoi', cityName: 'Hà Nội', lat: 21.0285, lon: 105.8542 },
  { cityId: 'hcm', cityName: 'TP. Hồ Chí Minh', lat: 10.8231, lon: 106.6297 },
  { cityId: 'danang', cityName: 'Đà Nẵng', lat: 16.0544, lon: 108.2022 },
  { cityId: 'haiphong', cityName: 'Hải Phòng', lat: 20.8449, lon: 106.6881 },
  { cityId: 'cantho', cityName: 'Cần Thơ', lat: 10.0452, lon: 105.7469 },
  { cityId: 'nhatrang', cityName: 'Nha Trang', lat: 12.2388, lon: 109.1967 },
  { cityId: 'dalat', cityName: 'Đà Lạt', lat: 11.9404, lon: 108.4583 },
  { cityId: 'hue', cityName: 'Huế', lat: 16.4637, lon: 107.5909 },
];

const WMO_CODE_MAP: ReadonlyMap<
  number,
  { label: string; iconKey: WeatherIconKey }
> = new Map([
  [0, { label: 'Trời quang', iconKey: 'sun' }],
  [1, { label: 'Ít mây', iconKey: 'cloud-sun' }],
  [2, { label: 'Mây rải rác', iconKey: 'cloud-sun' }],
  [3, { label: 'Nhiều mây', iconKey: 'cloud' }],
  [45, { label: 'Sương mù', iconKey: 'fog' }],
  [48, { label: 'Sương mù dày', iconKey: 'fog' }],
  [51, { label: 'Mưa phùn nhẹ', iconKey: 'rain' }],
  [53, { label: 'Mưa phùn vừa', iconKey: 'rain' }],
  [55, { label: 'Mưa phùn dày', iconKey: 'rain' }],
  [56, { label: 'Mưa phùn lạnh nhẹ', iconKey: 'rain' }],
  [57, { label: 'Mưa phùn lạnh dày', iconKey: 'rain' }],
  [61, { label: 'Mưa nhẹ', iconKey: 'rain' }],
  [63, { label: 'Mưa vừa', iconKey: 'rain' }],
  [65, { label: 'Mưa to', iconKey: 'rain' }],
  [66, { label: 'Mưa lạnh nhẹ', iconKey: 'rain' }],
  [67, { label: 'Mưa lạnh nặng hạt', iconKey: 'rain' }],
  [71, { label: 'Tuyết rơi nhẹ', iconKey: 'cloud' }],
  [73, { label: 'Tuyết rơi vừa', iconKey: 'cloud' }],
  [75, { label: 'Tuyết rơi dày', iconKey: 'cloud' }],
  [77, { label: 'Mưa tuyết hạt', iconKey: 'cloud' }],
  [80, { label: 'Mưa rào nhẹ', iconKey: 'rain' }],
  [81, { label: 'Mưa rào vừa', iconKey: 'rain' }],
  [82, { label: 'Mưa rào rất to', iconKey: 'rain' }],
  [85, { label: 'Mưa tuyết nhẹ', iconKey: 'cloud' }],
  [86, { label: 'Mưa tuyết nặng', iconKey: 'cloud' }],
  [95, { label: 'Dông bão', iconKey: 'storm' }],
  [96, { label: 'Dông kèm mưa đá nhẹ', iconKey: 'storm' }],
  [99, { label: 'Dông kèm mưa đá lớn', iconKey: 'storm' }],
]);

export function describeWmoCodeVi(code: number): {
  label: string;
  iconKey: WeatherIconKey;
} {
  return (
    WMO_CODE_MAP.get(code) ?? {
      label: 'Thời tiết biến đổi',
      iconKey: 'cloud',
    }
  );
}
