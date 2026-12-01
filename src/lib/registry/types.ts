import type { ComponentType } from 'react';
import type { ZodType } from 'zod';
import type { WidgetType } from '@/lib/schemas/widgets';

export interface HudFocusSyncBridge {
  isRunning: boolean;
  formattedTime?: string;
  durationMinutes: number;
  sessionsCompletedToday?: number;
  startFocus: () => void;
}

export interface WidgetComponentProps<TConfig> {
  instanceId: string;
  config: TConfig;
  isExpanded?: boolean;
  onConfigChange: (next: TConfig) => void;
  focusSync?: HudFocusSyncBridge;
  onNotify?: (message: string) => void;
}

export interface WidgetDefinition<TConfig = unknown> {
  type: WidgetType;
  title: string;
  description: string;
  iconName:
    | 'CloudSun'
    | 'CalendarClock'
    | 'Fuel'
    | 'Zap'
    | 'Activity'
    | 'Cpu'
    | 'Coins'
    | 'TrendingUp'
    | 'Music2';
  hiddenFromCatalog?: boolean;
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  configSchema: ZodType<TConfig>;
  defaultConfig: () => TConfig;
  Component: ComponentType<WidgetComponentProps<TConfig>>;
}
