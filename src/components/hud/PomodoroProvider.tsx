'use client';

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from 'react';
import { usePomodoro } from '@/hooks/usePomodoro';

export interface PomodoroControlContextValue {
  durationMinutes: number;
  isRunning: boolean;
  completedCycleCount: number;
  showProgress: boolean;
  canDecrease: boolean;
  canIncrease: boolean;
  decreaseDuration: () => void;
  increaseDuration: () => void;
  toggleRun: () => void;
  startFocus: () => void;
  pause: () => void;
  reset: () => void;
}

export interface PomodoroTickContextValue {
  secondsLeft: number;
  formattedTime: string;
  progressRatio: number;
}

const PomodoroControlContext = createContext<PomodoroControlContextValue | null>(
  null,
);
const PomodoroTickContext = createContext<PomodoroTickContextValue | null>(null);

export function usePomodoroControl(): PomodoroControlContextValue {
  const ctx = useContext(PomodoroControlContext);
  if (!ctx) {
    throw new Error('usePomodoroControl must be used within PomodoroProvider');
  }
  return ctx;
}

export function useOptionalPomodoroControl(): PomodoroControlContextValue | null {
  return useContext(PomodoroControlContext);
}

export function usePomodoroTick(): PomodoroTickContextValue {
  const ctx = useContext(PomodoroTickContext);
  if (!ctx) {
    throw new Error('usePomodoroTick must be used within PomodoroProvider');
  }
  return ctx;
}

export function useOptionalPomodoroTick(): PomodoroTickContextValue | null {
  return useContext(PomodoroTickContext);
}

export interface PomodoroProviderProps {
  onComplete?: (completedMinutes: number) => void;
  children: ReactNode;
}

export function PomodoroProvider({
  onComplete,
  children,
}: PomodoroProviderProps) {
  const {
    durationMinutes,
    secondsLeft,
    formattedTime,
    isRunning,
    completedCycleCount,
    progressRatio,
    showProgress,
    canDecrease,
    canIncrease,
    decreaseDuration,
    increaseDuration,
    toggleRun,
    startFocus,
    pause,
    reset,
  } = usePomodoro({ onComplete });

  const controlValue = useMemo<PomodoroControlContextValue>(
    () => ({
      durationMinutes,
      isRunning,
      completedCycleCount,
      showProgress,
      canDecrease,
      canIncrease,
      decreaseDuration,
      increaseDuration,
      toggleRun,
      startFocus,
      pause,
      reset,
    }),
    [
      durationMinutes,
      isRunning,
      completedCycleCount,
      showProgress,
      canDecrease,
      canIncrease,
      decreaseDuration,
      increaseDuration,
      toggleRun,
      startFocus,
      pause,
      reset,
    ],
  );

  const tickValue = useMemo<PomodoroTickContextValue>(
    () => ({
      secondsLeft,
      formattedTime,
      progressRatio,
    }),
    [secondsLeft, formattedTime, progressRatio],
  );

  return (
    <PomodoroControlContext.Provider value={controlValue}>
      <PomodoroTickContext.Provider value={tickValue}>
        {children}
      </PomodoroTickContext.Provider>
    </PomodoroControlContext.Provider>
  );
}
