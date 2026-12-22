import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { enableFreeze } from "react-native-screens";
import { useFonts } from "expo-font";
import { Ionicons, Entypo, MaterialCommunityIcons } from "@expo/vector-icons";
import "@/global.css";
import { AnimatedSplashOverlay } from "@/components/common/AnimatedSplashOverlay";
import { DrawerProvider, useDrawer } from "@/context/DrawerContext";
import { InAppToastProvider } from "@/context";
import { SideBar } from "@/components/navigation/SideBar";
import { AuthProvider } from "@/features/auth/context/AuthContext";
import { ThemeProvider, useTheme } from "@/theme";
import { ChatUnreadProvider } from "@/features/chat";
import { NotificationProvider } from "@/features/notification";
import { QueryProvider, useAppCacheWarmer } from "@/services/query";
import { initDatabase } from "@/services/database";
import { KeyboardProvider } from "react-native-keyboard-controller";

// Keep native splash screen visible until fonts and root layout are ready
SplashScreen.preventAutoHideAsync().catch(() => {
  /* reloading in development */
});

// Freeze inactive tabs and stack screens so theme toggles only re-render visible UI
enableFreeze(true);

function RootStack({ onLayout }: { onLayout: () => void }) {
  const { isDark, colors } = useTheme();
  const { isOpen, openDrawer, closeDrawer } = useDrawer();

  // Fetch /api/v1/profile/me on app open when authenticated and keep in TanStack Query
  useAppCacheWarmer();

  // Edge swipe responder: captures rightward swipes from the left edge anywhere in the app
  const edgePanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gestureState) => {
          const { dx, dy, x0 } = gestureState;
          const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.4;
          return !isOpen && x0 <= 50 && isHorizontal && dx > 10;
        },
        onMoveShouldSetPanResponder: (_, gestureState) => {
          const { dx, dy, x0 } = gestureState;
          const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.4;
          return !isOpen && x0 <= 50 && isHorizontal && dx > 10;
        },
        onPanResponderRelease: (_, gestureState) => {
          const { dx, vx } = gestureState;
          if (dx > 25 || vx > 0.2) {
            openDrawer();
          }
        },
      }),
    [isOpen, openDrawer]
  );

  const stackScreenOptions = useMemo(
    () => ({
      headerShown: false,
      contentStyle: {
        backgroundColor: colors.background,
      },
    }),
    [colors.background]
  );

  return (
    <View
      onLayout={onLayout}
      className="flex-1 bg-background-light dark:bg-background"
      {...edgePanResponder.panHandlers}
    >
      <StatusBar
        style={isDark ? "light" : "dark"}
      />
      <Stack screenOptions={stackScreenOptions}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="library" options={{ animation: "none" }} />
        <Stack.Screen name="tutor" />
        <Stack.Screen name="campus" options={{ animation: "none" }} />
        <Stack.Screen name="lostfound" options={{ animation: "none" }} />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="connections" />
      </Stack>
      <SideBar visible={isOpen} onClose={closeDrawer} />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
    ...Entypo.font,
    ...MaterialCommunityIcons.font,
  });

  const [layoutReady, setLayoutReady] = useState(false);
  const [overlayImageReady, setOverlayImageReady] = useState(false);
  const [showSplashOverlay, setShowSplashOverlay] = useState(true);
  const nativeSplashHiddenRef = useRef(false);

  useEffect(() => {
    initDatabase().catch((err) => {
      if (__DEV__) console.warn('[RootLayout] SQLite initialization warning:', err);
    });
  }, []);

  const hideNativeSplash = useCallback(() => {
    if (nativeSplashHiddenRef.current) return;
    nativeSplashHiddenRef.current = true;
    try {
      SplashScreen.setOptions({ duration: 0, fade: false });
    } catch {
      // Ignored on platforms where setOptions is unavailable
    }
    try {
      SplashScreen.hide();
    } catch {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, []);

  const onLayoutRootView = useCallback(() => {
    if (fontsLoaded || fontError) {
      setLayoutReady(true);
    }
  }, [fontsLoaded, fontError]);

  const onSplashImageReady = useCallback(() => {
    setOverlayImageReady(true);
  }, []);

  const onSplashComplete = useCallback(() => {
    setShowSplashOverlay(false);
  }, []);

  useEffect(() => {
    if (layoutReady && overlayImageReady) {
      hideNativeSplash();
    }
  }, [layoutReady, overlayImageReady, hideNativeSplash]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ThemeProvider initialMode="dark">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
          <AuthProvider>
            <QueryProvider>
              <InAppToastProvider>
                <NotificationProvider>
                  <ChatUnreadProvider>
                    <DrawerProvider>
                      <View style={{ flex: 1 }}>
                        <RootStack onLayout={onLayoutRootView} />
                        {showSplashOverlay && (
                          <AnimatedSplashOverlay
                            canStart={layoutReady}
                            onImageReady={onSplashImageReady}
                            onComplete={onSplashComplete}
                          />
                        )}
                      </View>
                    </DrawerProvider>
                  </ChatUnreadProvider>
                </NotificationProvider>
              </InAppToastProvider>
            </QueryProvider>
          </AuthProvider>
          </KeyboardProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}
