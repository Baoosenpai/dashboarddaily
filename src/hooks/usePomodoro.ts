'use client';

import { useCallback, useEffect, useState } from 'react';

export const POMODORO_MIN_MINUTES = 5;
export const POMODORO_MAX_MINUTES = 60;
export const POMODORO_STEP_MINUTES = 5;
export const POMODORO_DEFAULT_MINUTES = 25;

export function formatPomodoroTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface UsePomodoroOptions {
  onComplete?: () => void;
}

export function usePomodoro(options?: UsePomodoroOptions) {
  const [durationMinutes, setDurationMinutes] = useState(POMODORO_DEFAULT_MINUTES);
  const [secondsLeft, setSecondsLeft] = useState(POMODORO_DEFAULT_MINUTES * 60);
  const [isRunning, setIsRunning] = useState(false);

  const onComplete = options?.onComplete;

  useEffect(() => {
    if (!isRunning) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          onComplete?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isRunning, onComplete]);

  const adjustDuration = useCallback((deltaMinutes: number) => {
    setDurationMinutes((prevDuration) => {
      const nextDuration = Math.max(
        POMODORO_MIN_MINUTES,
        Math.min(POMODORO_MAX_MINUTES, prevDuration + deltaMinutes),
      );
      if (nextDuration !== prevDuration) {
        setSecondsLeft((prevSeconds) => {
          const updated = prevSeconds + deltaMinutes * 60;
          return Math.max(60, Math.min(POMODORO_MAX_MINUTES * 60, updated));
        });
      }
      return nextDuration;
    });
  }, []);

  const decreaseDuration = useCallback(() => {
    adjustDuration(-POMODORO_STEP_MINUTES);
  }, [adjustDuration]);

  const increaseDuration = useCallback(() => {
    adjustDuration(POMODORO_STEP_MINUTES);
  }, [adjustDuration]);

  const toggleRun = useCallback(() => {
    setIsRunning((prev) => {
      if (!prev && secondsLeft === 0) {
        setSecondsLeft(durationMinutes * 60);
      }
      return !prev;
    });
  }, [secondsLeft, durationMinutes]);

  const reset = useCallback(() => {
    setIsRunning(false);
    setSecondsLeft(durationMinutes * 60);
  }, [durationMinutes]);

  const totalSeconds = durationMinutes * 60;
  const elapsedSeconds = Math.max(0, totalSeconds - secondsLeft);
  const progressRatio =
    totalSeconds > 0 ? Math.min(1, elapsedSeconds / totalSeconds) : 0;
  const showProgress = isRunning || secondsLeft < totalSeconds;

  return {
    durationMinutes,
    secondsLeft,
    formattedTime: formatPomodoroTime(secondsLeft),
    isRunning,
    progressRatio,
    showProgress,
    canDecrease: durationMinutes > POMODORO_MIN_MINUTES,
    canIncrease: durationMinutes < POMODORO_MAX_MINUTES,
    decreaseDuration,
    increaseDuration,
    toggleRun,
    reset,
  };
}
