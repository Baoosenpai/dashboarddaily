'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'vn_dashboard_theme_v1';
const THEME_CHANGE_EVENT = 'vn-dashboard-theme-change';

let activeRafId: number | null = null;

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'system';
}

function getSystemIsDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveTheme(pref: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (pref === 'dark') return 'dark';
  if (pref === 'light') return 'light';
  return systemDark ? 'dark' : 'light';
}

function applyThemeToDocument(pref: ThemePreference, disableTransitions: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = resolveTheme(pref, getSystemIsDark()) === 'dark';

  if (disableTransitions) {
    if (activeRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(activeRafId);
      activeRafId = null;
    }
    root.classList.add('theme-switching');
  }

  if (isDark) {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }

  if (disableTransitions) {
    // Force style recalculation before scheduling removal in next animation frame
    void window.getComputedStyle(root).color;
    if (typeof requestAnimationFrame === 'function') {
      activeRafId = requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
        activeRafId = null;
      });
    } else {
      root.classList.remove('theme-switching');
    }
  }
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      applyThemeToDocument(readStoredPreference(), true);
      onStoreChange();
    }
  };

  const handleThemeEvent = () => {
    onStoreChange();
  };

  const mediaQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  const handleMediaChange = () => {
    if (readStoredPreference() === 'system') {
      applyThemeToDocument('system', true);
    }
    onStoreChange();
  };

  window.addEventListener('storage', handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, handleThemeEvent);
  mediaQuery?.addEventListener('change', handleMediaChange);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, handleThemeEvent);
    mediaQuery?.removeEventListener('change', handleMediaChange);
  };
}

function getThemeSnapshot(): string {
  const pref = readStoredPreference();
  const sysDark = getSystemIsDark();
  return `${pref}:${sysDark ? '1' : '0'}`;
}

function getServerThemeSnapshot(): string {
  return 'system:0';
}

const emptySubscribe = () => () => {};

export function useTheme() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const snapshot = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const [prefRaw, darkFlag] = snapshot.split(':');
  const theme: ThemePreference =
    prefRaw === 'light' || prefRaw === 'dark' || prefRaw === 'system'
      ? prefRaw
      : 'system';
  const resolvedTheme: ResolvedTheme = resolveTheme(theme, darkFlag === '1');

  const setTheme = useCallback((next: ThemePreference) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    applyThemeToDocument(next, true);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  const cycleTheme = useCallback(() => {
    const order: ThemePreference[] = ['light', 'dark', 'system'];
    const currentIndex = order.indexOf(theme);
    const next = order[(currentIndex + 1) % order.length] ?? 'light';
    setTheme(next);
  }, [theme, setTheme]);

  return {
    theme,
    resolvedTheme,
    mounted,
    setTheme,
    cycleTheme,
  };
}
