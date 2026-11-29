import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Appearance, AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { colorScheme as nativewindColorScheme } from 'nativewind';
import { colorScheme as cssInteropColorScheme } from 'react-native-css-interop';
import { darkTheme } from '@/theme/darkTheme';
import { lightTheme } from '@/theme/lightTheme';
import { Theme, ThemeColors, ThemeMode, UseThemeResult } from '@/theme/types';

const THEME_STORAGE_KEY = 'temaricom_theme_mode';

type AppearanceListener = (preferences: {
  colorScheme: 'light' | 'dark' | null | undefined;
}) => void;
type AppearanceSchemeInput = 'light' | 'dark' | 'unspecified' | null | undefined;

interface AppearanceBridge {
  getColorScheme: () => ThemeMode;
  setColorScheme: (value: AppearanceSchemeInput) => void;
  addChangeListener: (listener: AppearanceListener) => { remove: () => void };
}

const rnAppearance = Appearance as unknown as {
  getColorScheme?: () => 'light' | 'dark' | 'unspecified' | null;
  setColorScheme?: (value: AppearanceSchemeInput) => void;
};

let authoritativeNativeMode: ThemeMode = 'dark';
const nativeBridgeListeners = new Set<AppearanceListener>();
let nativeBridgesInstalled = false;

/**
 * Installs a synchronous Appearance bridge onto every active NativeWind /
 * react-native-css-interop colorScheme singleton (nested and hoisted copies).
 *
 * In nativewind v4 / react-native-css-interop 0.2.6:
 * 1. `nativewind` can resolve a nested `react-native-css-interop` copy
 *    separately from top-level imports, so importing internals directly by path
 *    misses the copy driving JSX `dark:` styles.
 * 2. `colorScheme.set()` delegates only to native `Appearance.setColorScheme()`,
 *    which on Android updates asynchronously via `AppCompatDelegate` /
 *    `onConfigurationChanged` (staggering after `useTheme()` React updates or
 *    stalling until `AppState` returns to `'active'`).
 *
 * Attaching a bridge via `colorScheme`'s internal reset symbol lets us notify
 * every mounted `dark:` subscriber synchronously in the same React event batch
 * as `setModeState()`, while isolating JS styles from slow/stale OS events.
 */
function installNativeWindAppearanceBridges(): void {
  if (Platform.OS === 'web' || nativeBridgesInstalled) return;

  const bridge: AppearanceBridge = {
    getColorScheme: () => authoritativeNativeMode,
    setColorScheme: (value) => {
      try {
        rnAppearance.setColorScheme?.(value);
      } catch {
        // Ignore if native Appearance override is unavailable
      }
    },
    addChangeListener: (listener) => {
      nativeBridgeListeners.add(listener);
      return {
        remove: () => {
          nativeBridgeListeners.delete(listener);
        },
      };
    },
  };

  try {
    const targets = new Set<object>();
    if (nativewindColorScheme) {
      targets.add(nativewindColorScheme as object);
    }
    if (cssInteropColorScheme) {
      targets.add(cssInteropColorScheme as object);
    }

    for (const target of targets) {
      const symbols = Object.getOwnPropertySymbols(target);
      if (symbols.length === 1) {
        const resetFn = (target as Record<symbol, unknown>)[symbols[0]];
        if (typeof resetFn === 'function') {
          (resetFn as (appearance: AppearanceBridge) => void)(bridge);
        }
      }
    }
  } catch {
    // Fall back safely if NativeWind internals differ
  }

  nativeBridgesInstalled = true;
}

async function loadPersistedThemeMode(): Promise<ThemeMode | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? typeof localStorage !== 'undefined'
          ? localStorage.getItem(THEME_STORAGE_KEY)
          : null
        : await SecureStore.getItemAsync(THEME_STORAGE_KEY);
    return raw === 'dark' || raw === 'light' ? raw : null;
  } catch {
    return null;
  }
}

async function savePersistedThemeMode(nextMode: ThemeMode): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(THEME_STORAGE_KEY, nextMode);
      }
      return;
    }
    await SecureStore.setItemAsync(THEME_STORAGE_KEY, nextMode);
  } catch {
    // Non-fatal if storage is unavailable
  }
}

function applyImmediateThemeSync(targetMode: ThemeMode): void {
  authoritativeNativeMode = targetMode;
  try {
    if (Platform.OS === 'web') {
      nativewindColorScheme.set(targetMode);
      return;
    }

    if (!nativeBridgesInstalled) {
      installNativeWindAppearanceBridges();
    }

    if (nativeBridgeListeners.size > 0) {
      for (const listener of Array.from(nativeBridgeListeners)) {
        listener({ colorScheme: targetMode });
      }
      return;
    }

    nativewindColorScheme.set(targetMode);
    if ((cssInteropColorScheme as unknown) !== (nativewindColorScheme as unknown)) {
      cssInteropColorScheme.set(targetMode);
    }
  } catch {
    // Ignore if NativeWind runtime is not initialized
  }
}

if (Platform.OS !== 'web') {
  installNativeWindAppearanceBridges();
  applyImmediateThemeSync(authoritativeNativeMode);
}

function applyNativeWindowSync(targetMode: ThemeMode): void {
  if (Platform.OS === 'web') return;
  try {
    if (rnAppearance.getColorScheme?.() !== targetMode) {
      rnAppearance.setColorScheme?.(targetMode);
    }
  } catch {
    // Ignore if Appearance API is unavailable
  }
  const rootBg =
    targetMode === 'dark'
      ? darkTheme.colors.background
      : lightTheme.colors.background;
  SystemUI.setBackgroundColorAsync(rootBg).catch(() => {});
}

const ThemeContext = createContext<UseThemeResult | undefined>(undefined);

export interface ThemeProviderProps {
  children: ReactNode;
  initialMode?: ThemeMode;
}

export type { UseThemeResult };

/**
 * ThemeProvider wraps the application and keeps NativeWind + React Theme state
 * synchronized in a single batched pass, without letting delayed Appearance
 * events stagger or override user-selected theme changes.
 */
export function ThemeProvider({
  children,
  initialMode = 'dark',
}: ThemeProviderProps) {
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const modeRef = useRef<ThemeMode>(initialMode);
  const hasUserChangedRef = useRef<boolean>(false);
  const frameIdRef = useRef<number | null>(null);

  const clearPendingWindowSync = useCallback(() => {
    if (frameIdRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(frameIdRef.current);
      frameIdRef.current = null;
    }
  }, []);

  const scheduleNativeWindowSync = useCallback(
    (targetMode: ThemeMode) => {
      if (Platform.OS === 'web') return;
      clearPendingWindowSync();
      if (typeof requestAnimationFrame === 'function') {
        frameIdRef.current = requestAnimationFrame(() => {
          frameIdRef.current = null;
          if (modeRef.current === targetMode) {
            applyNativeWindowSync(targetMode);
          }
        });
      } else if (modeRef.current === targetMode) {
        applyNativeWindowSync(targetMode);
      }
    },
    [clearPendingWindowSync]
  );

  // Initialize NativeWind + native root window background and restore persisted theme
  useEffect(() => {
    let cancelled = false;
    modeRef.current = initialMode;
    applyImmediateThemeSync(initialMode);
    applyNativeWindowSync(initialMode);

    const appStateSub =
      Platform.OS === 'web'
        ? null
        : AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active') {
              applyImmediateThemeSync(modeRef.current);
            }
          });

    void loadPersistedThemeMode().then((savedMode) => {
      if (
        cancelled ||
        hasUserChangedRef.current ||
        !savedMode ||
        savedMode === modeRef.current
      ) {
        return;
      }
      modeRef.current = savedMode;
      applyImmediateThemeSync(savedMode);
      setModeState(savedMode);
      scheduleNativeWindowSync(savedMode);
    });

    return () => {
      cancelled = true;
      appStateSub?.remove();
      clearPendingWindowSync();
    };
  }, [initialMode, clearPendingWindowSync, scheduleNativeWindowSync]);

  const setMode = useCallback(
    (newMode: ThemeMode) => {
      hasUserChangedRef.current = true;
      if (newMode === modeRef.current) return;

      modeRef.current = newMode;
      applyImmediateThemeSync(newMode);
      setModeState(newMode);
      scheduleNativeWindowSync(newMode);
      void savePersistedThemeMode(newMode);
    },
    [scheduleNativeWindowSync]
  );

  const toggleTheme = useCallback(() => {
    const nextMode: ThemeMode = modeRef.current === 'dark' ? 'light' : 'dark';
    setMode(nextMode);
  }, [setMode]);

  const theme: Theme = useMemo(
    () => (mode === 'dark' ? darkTheme : lightTheme),
    [mode]
  );

  const value = useMemo<UseThemeResult>(
    () => ({
      theme,
      mode,
      isDark: mode === 'dark',
      setMode,
      toggleTheme,
      colors: theme.colors,
      spacing: theme.spacing,
      radius: theme.radius,
      typography: theme.typography,
      shadows: theme.shadows,
    }),
    [theme, mode, setMode, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * useTheme Hook
 * Primary hook to access theme tokens, mode, and toggle methods.
 */
export function useTheme(): UseThemeResult {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

/**
 * Convenience hook for colors.
 */
export function useThemeColors(): ThemeColors {
  const { colors } = useTheme();
  return colors;
}
