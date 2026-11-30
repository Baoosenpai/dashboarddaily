'use client';

import { useState } from 'react';
import { Check, CloudSun } from 'lucide-react';
import { renderWidgetIcon } from '@/components/grid/WidgetShell';
import type { WidgetIconName } from '@/components/grid/WidgetShell';
import type { WidgetType } from '@/lib/schemas/widgets';

export interface OnboardingPanelProps {
  onCompleteOnboarding: (selectedTypes: WidgetType[]) => void;
}

interface OnboardingOption {
  type: Exclude<WidgetType, 'weather'>;
  title: string;
  subtitle: string;
  iconName: WidgetIconName;
  defaultSelected: boolean;
}

const ONBOARDING_OPTIONS: readonly OnboardingOption[] = [
  {
    type: 'gold-price',
    title: 'Giá vàng',
    subtitle: 'Thế giới XAU/USD, BT Mạnh Hải, BT Minh Châu & SJC',
    iconName: 'Coins',
    defaultSelected: true,
  },
  {
    type: 'petrolimex',
    title: 'Xăng dầu',
    subtitle: 'Xăng E10 RON 95, E5 RON 92 & Dầu DO Vùng 1/2',
    iconName: 'Fuel',
    defaultSelected: true,
  },
  {
    type: 'stock-watchlist',
    title: 'Chứng khoán',
    subtitle: 'Theo dõi tối đa 3 mã (^VNINDEX, FPT, VCB, AAPL...)',
    iconName: 'TrendingUp',
    defaultSelected: true,
  },
  {
    type: 'exam-countdown',
    title: 'Đếm ngược lịch thi',
    subtitle: 'Theo dõi các mốc thi & deadline theo giờ Việt Nam',
    iconName: 'CalendarClock',
    defaultSelected: false,
  },
  {
    type: 'evn-calculator',
    title: 'Tiền điện EVN',
    subtitle: 'Biểu giá sinh hoạt 5 bậc (01/11/2026) & VAT 8%/10%',
    iconName: 'Zap',
    defaultSelected: true,
  },
  {
    type: 'personal-metrics',
    title: 'Chỉ số cá nhân',
    subtitle: 'Ghi nhận thói quen, mục tiêu hằng ngày với +/- nhanh',
    iconName: 'Activity',
    defaultSelected: false,
  },
  {
    type: 'pc-price-tracker',
    title: 'RAM & Linh kiện',
    subtitle: 'Theo dõi RAM DDR5, SSD, GPU từ các shop VN theo giá mục tiêu',
    iconName: 'Cpu',
    defaultSelected: false,
  },
  {
    type: 'yt-music-queue',
    title: 'Nhạc YouTube',
    subtitle: 'Hàng đợi nhạc YouTube không quảng cáo phát liên tục cả Focus Mode',
    iconName: 'Music2',
    defaultSelected: false,
  },
];

export function OnboardingPanel({ onCompleteOnboarding }: OnboardingPanelProps) {
  const [selectedSet, setSelectedSet] = useState<Set<WidgetType>>(
    () =>
      new Set(
        ONBOARDING_OPTIONS.filter((opt) => opt.defaultSelected).map(
          (opt) => opt.type,
        ),
      ),
  );

  const toggleOption = (type: WidgetType) => {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const handleFinish = () => {
    const ordered = ONBOARDING_OPTIONS.filter((opt) =>
      selectedSet.has(opt.type),
    ).map((opt) => opt.type);
    onCompleteOnboarding(ordered);
  };

  return (
    <section
      data-testid="onboarding-panel"
      aria-label="Thiết lập nhanh lần đầu"
      className="flex flex-col gap-3.5 px-3.5 py-3.5"
    >
      <div>
        <h2 className="text-sm font-semibold text-[#fafafa]">
          Chọn thông tin bạn quan tâm
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Đồng hồ, Thời tiết và Pomodoro Focus được bật sẵn. Bạn có thể đổi lại bất kỳ lúc nào trong Tùy biến.
        </p>
      </div>

      <div className="divide-y divide-white/10 rounded-lg border border-white/12 bg-white/[0.03]">
        {/* Locked Always-On Core: Clock + Weather */}
        <label className="flex items-start gap-2.5 px-3 py-2.5 opacity-90">
          <input
            type="checkbox"
            checked
            disabled
            aria-label="Đồng hồ & Thời tiết (mặc định bật sẵn)"
            className="mt-0.5 h-3.5 w-3.5 rounded accent-[var(--accent)]"
          />
          <CloudSun
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#fafafa]">
                Đồng hồ &amp; Thời tiết
              </span>
              <span className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[#fafafa]">
                Mặc định
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Giờ hiện tại trên thanh HUD &amp; nhiệt độ theo tỉnh/thành.
            </p>
          </div>
        </label>

        {/* Selectable Widgets */}
        {ONBOARDING_OPTIONS.map((opt) => {
          const checked = selectedSet.has(opt.type);
          return (
            <label
              key={opt.type}
              className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5 transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/[0.03]"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleOption(opt.type)}
                aria-label={opt.title}
                className="mt-0.5 h-3.5 w-3.5 rounded accent-[var(--accent)]"
              />
              {renderWidgetIcon(
                opt.iconName,
                'mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]',
              )}
              <div className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-[#fafafa]">
                  {opt.title}
                </span>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {opt.subtitle}
                </p>
              </div>
            </label>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="complete-onboarding-btn"
        onClick={handleFinish}
        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] transition-[transform,opacity] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-90"
      >
        <Check className="h-4 w-4" strokeWidth={2} />
        <span>Bắt đầu sử dụng</span>
      </button>
    </section>
  );
}
