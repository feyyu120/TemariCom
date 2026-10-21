import React, { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import { Platform } from 'react-native';
import { useColorScheme } from 'nativewind';
import { darkTheme } from './darkTheme';
import { lightTheme } from './lightTheme';
import {
  Theme,
  ThemeColors,
  ThemeContextValue,
  ThemeMode,
  ThemeRadius,
  ThemeShadows,
  ThemeSpacing,
  ThemeTypography,
} from './types';

// Synchronous NativeWind observable hook.
// In nativewind v4, setColorScheme() calls Appearance.setColorScheme() which notifies
// the native OS immediately, but react-native-css-interop only updates its JS observable
// asynchronously via Appearance.addChangeListener (causing a 50-150ms delay between
// native OS bars changing and React components re-rendering).
// Calling systemColorScheme.set(mode) directly forces NativeWind's observable to update
// in the EXACT same tick, eliminating all cascade and visual delay.
let nativeSystemColorScheme: { set: (mode: 'light' | 'dark') => void } | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    nativeSystemColorScheme = require('react-native-css-interop/dist/runtime/native/appearance-observables').systemColorScheme;
  } catch {
    nativeSystemColorScheme = null;
  }
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export interface ThemeProviderProps {
  children: ReactNode;
  initialMode?: ThemeMode;
}

/**
 * ThemeProvider wraps the application and keeps NativeWind + React Theme state in perfect sync.
 * Defaults to 'dark' mode.
 */
export function ThemeProvider({
  children,
  initialMode = 'dark',
}: ThemeProviderProps) {
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const { colorScheme, setColorScheme } = useColorScheme();
  const setColorSchemeRef = useRef(setColorScheme);

  useEffect(() => {
    setColorSchemeRef.current = setColorScheme;
  }, [setColorScheme]);

  // Initialize NativeWind to the requested mode on first mount.
  useEffect(() => {
    try {
      nativeSystemColorScheme?.set?.(initialMode);
    } catch {}
    setColorScheme(initialMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync if system colorScheme changes externally (e.g. Android system settings)
  useEffect(() => {
    if (colorScheme === 'light' || colorScheme === 'dark') {
      setModeState(colorScheme);
    }
  }, [colorScheme]);

  // NativeWind's observable must be updated before mode state so class-based surfaces
  // (screen backgrounds, labels, and borders) commit with token-based surfaces.
  useEffect(() => {
    try {
      setColorSchemeRef.current(mode);
    } catch {}
  }, [mode]);

  const setMode = useCallback((newMode: ThemeMode) => {
    try {
      nativeSystemColorScheme?.set?.(newMode);
    } catch {}
    setModeState(newMode);
  }, []);

  const toggleTheme = useCallback(() => {
    const nextMode = mode === 'dark' ? 'light' : 'dark';
    try {
      nativeSystemColorScheme?.set?.(nextMode);
    } catch {}
    setModeState(nextMode);
  }, [mode]);

  const theme: Theme = useMemo(
    () => (mode === 'dark' ? darkTheme : lightTheme),
    [mode]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      mode,
      isDark: mode === 'dark',
      setMode,
      toggleTheme,
    }),
    [theme, mode, setMode, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export type UseThemeResult = ThemeContextValue & {
  colors: ThemeColors;
  spacing: ThemeSpacing;
  radius: ThemeRadius;
  typography: ThemeTypography;
  shadows: ThemeShadows;
};

/**
 * useTheme Hook
 * Primary hook to access theme tokens, mode, and toggle methods.
 */
export function useTheme(): UseThemeResult {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }

  return {
    ...context,
    colors: context.theme.colors,
    spacing: context.theme.spacing,
    radius: context.theme.radius,
    typography: context.theme.typography,
    shadows: context.theme.shadows,
  };
}

/**
 * Convenience hook for colors.
 */
export function useThemeColors(): ThemeColors {
  const { colors } = useTheme();
  return colors;
}
