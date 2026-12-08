'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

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
  onComplete?: (completedMinutes: number) => void;
}

export function usePomodoro(options?: UsePomodoroOptions) {
  const [durationMinutes, setDurationMinutes] = useState(POMODORO_DEFAULT_MINUTES);
  const [secondsLeft, setSecondsLeft] = useState(POMODORO_DEFAULT_MINUTES * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [completedCycleCount, setCompletedCycleCount] = useState(0);

  const remainingMsRef = useRef(POMODORO_DEFAULT_MINUTES * 60_000);
  const durationMinutesRef = useRef(POMODORO_DEFAULT_MINUTES);
  const deadlineRef = useRef<number | null>(null);
  const onCompleteRef = useRef(options?.onComplete);

  useEffect(() => {
    onCompleteRef.current = options?.onComplete;
  }, [options?.onComplete]);

  const syncRemainingTime = useCallback(() => {
    const deadline = deadlineRef.current;
    if (deadline === null) return;

    const remainingMs = Math.max(0, deadline - Date.now());
    remainingMsRef.current = remainingMs;
    setSecondsLeft(Math.ceil(remainingMs / 1000));
    if (remainingMs === 0) {
      deadlineRef.current = null;
      setIsRunning(false);
      setCompletedCycleCount((prev) => prev + 1);
      onCompleteRef.current?.(durationMinutesRef.current);
    }
  }, []);

  useEffect(() => {
    if (!isRunning) return;

    const timer = setInterval(syncRemainingTime, 1000);
    document.addEventListener('visibilitychange', syncRemainingTime);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', syncRemainingTime);
    };
  }, [isRunning, syncRemainingTime]);

  const adjustDuration = useCallback((deltaMinutes: number) => {
    const prevDuration = durationMinutesRef.current;
    const nextDuration = Math.max(
      POMODORO_MIN_MINUTES,
      Math.min(POMODORO_MAX_MINUTES, prevDuration + deltaMinutes),
    );
    if (nextDuration !== prevDuration) {
      syncRemainingTime();
      durationMinutesRef.current = nextDuration;
      const nextRemainingMs =
        remainingMsRef.current === 0
          ? nextDuration * 60_000
          : Math.max(
              60_000,
              Math.min(
                POMODORO_MAX_MINUTES * 60_000,
                remainingMsRef.current + (nextDuration - prevDuration) * 60_000,
              ),
            );
      remainingMsRef.current = nextRemainingMs;
      if (deadlineRef.current !== null) {
        deadlineRef.current = Date.now() + nextRemainingMs;
      }
      setDurationMinutes(nextDuration);
      setSecondsLeft(Math.ceil(nextRemainingMs / 1000));
    }
  }, [syncRemainingTime]);

  const decreaseDuration = useCallback(() => {
    adjustDuration(-POMODORO_STEP_MINUTES);
  }, [adjustDuration]);

  const increaseDuration = useCallback(() => {
    adjustDuration(POMODORO_STEP_MINUTES);
  }, [adjustDuration]);

  const startFocus = useCallback(() => {
    if (deadlineRef.current !== null) return;
    if (remainingMsRef.current === 0) {
      remainingMsRef.current = durationMinutesRef.current * 60_000;
      setSecondsLeft(remainingMsRef.current / 1000);
    }
    deadlineRef.current = Date.now() + remainingMsRef.current;
    setIsRunning(true);
  }, []);

  const pause = useCallback(() => {
    syncRemainingTime();
    deadlineRef.current = null;
    setIsRunning(false);
  }, [syncRemainingTime]);

  const toggleRun = useCallback(() => {
    if (deadlineRef.current === null) {
      startFocus();
    } else {
      pause();
    }
  }, [pause, startFocus]);

  const reset = useCallback(() => {
    remainingMsRef.current = durationMinutesRef.current * 60_000;
    deadlineRef.current = null;
    setIsRunning(false);
    setSecondsLeft(remainingMsRef.current / 1000);
  }, []);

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
    completedCycleCount,
    progressRatio,
    showProgress,
    canDecrease: durationMinutes > POMODORO_MIN_MINUTES,
    canIncrease: durationMinutes < POMODORO_MAX_MINUTES,
    decreaseDuration,
    increaseDuration,
    toggleRun,
    startFocus,
    pause,
    reset,
  };
}
