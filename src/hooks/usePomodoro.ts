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

  const secondsLeftRef = useRef(secondsLeft);
  const durationMinutesRef = useRef(durationMinutes);
  const isRunningRef = useRef(isRunning);
  const onCompleteRef = useRef(options?.onComplete);

  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);

  useEffect(() => {
    durationMinutesRef.current = durationMinutes;
  }, [durationMinutes]);

  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  useEffect(() => {
    onCompleteRef.current = options?.onComplete;
  }, [options?.onComplete]);

  useEffect(() => {
    if (!isRunning) return;

    const timer = setInterval(() => {
      const next = secondsLeftRef.current - 1;
      if (next <= 0) {
        clearInterval(timer);
        secondsLeftRef.current = 0;
        isRunningRef.current = false;
        setSecondsLeft(0);
        setIsRunning(false);
        setCompletedCycleCount((prev) => prev + 1);
        onCompleteRef.current?.(durationMinutesRef.current);
        return;
      }
      secondsLeftRef.current = next;
      setSecondsLeft(next);
    }, 1000);

    return () => clearInterval(timer);
  }, [isRunning]);

  const adjustDuration = useCallback((deltaMinutes: number) => {
    const prevDuration = durationMinutesRef.current;
    const nextDuration = Math.max(
      POMODORO_MIN_MINUTES,
      Math.min(POMODORO_MAX_MINUTES, prevDuration + deltaMinutes),
    );
    if (nextDuration !== prevDuration) {
      durationMinutesRef.current = nextDuration;
      const nextSeconds =
        secondsLeftRef.current === 0
          ? nextDuration * 60
          : Math.max(
              60,
              Math.min(
                POMODORO_MAX_MINUTES * 60,
                secondsLeftRef.current + deltaMinutes * 60,
              ),
            );
      secondsLeftRef.current = nextSeconds;
      setDurationMinutes(nextDuration);
      setSecondsLeft(nextSeconds);
    }
  }, []);

  const decreaseDuration = useCallback(() => {
    adjustDuration(-POMODORO_STEP_MINUTES);
  }, [adjustDuration]);

  const increaseDuration = useCallback(() => {
    adjustDuration(POMODORO_STEP_MINUTES);
  }, [adjustDuration]);

  const toggleRun = useCallback(() => {
    const nextRunning = !isRunningRef.current;
    if (nextRunning && secondsLeftRef.current === 0) {
      const restartedSeconds = durationMinutesRef.current * 60;
      secondsLeftRef.current = restartedSeconds;
      setSecondsLeft(restartedSeconds);
    }
    isRunningRef.current = nextRunning;
    setIsRunning(nextRunning);
  }, []);

  const startFocus = useCallback(() => {
    if (isRunningRef.current) return;
    if (secondsLeftRef.current === 0) {
      const restartedSeconds = durationMinutesRef.current * 60;
      secondsLeftRef.current = restartedSeconds;
      setSecondsLeft(restartedSeconds);
    }
    isRunningRef.current = true;
    setIsRunning(true);
  }, []);

  const pause = useCallback(() => {
    isRunningRef.current = false;
    setIsRunning(false);
  }, []);

  const reset = useCallback(() => {
    const resetSeconds = durationMinutesRef.current * 60;
    secondsLeftRef.current = resetSeconds;
    isRunningRef.current = false;
    setIsRunning(false);
    setSecondsLeft(resetSeconds);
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
