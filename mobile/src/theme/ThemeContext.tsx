import React, { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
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

  // Initialize NativeWind to dark mode on startup
  useEffect(() => {
    setColorScheme(initialMode);
  }, []);

  const setMode = (newMode: ThemeMode) => {
    setModeState(newMode);
    setColorScheme(newMode);
  };

  const toggleTheme = () => {
    const nextMode = mode === 'dark' ? 'light' : 'dark';
    setModeState(nextMode);
    setColorScheme(nextMode);
  };

  const theme: Theme = useMemo(() => {
    return mode === 'dark' ? darkTheme : lightTheme;
  }, [mode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      mode,
      isDark: mode === 'dark',
      setMode,
      toggleTheme,
    }),
    [theme, mode]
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
