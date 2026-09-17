import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { Ionicons, Entypo, MaterialCommunityIcons, Feather } from "@expo/vector-icons";
import "@/global.css";
import { DrawerProvider, useDrawer } from "@/context/DrawerContext";
import { InAppToastProvider } from "@/context";
import { SideBar } from "@/components/navigation/SideBar";
import { AuthProvider } from "@/features/auth/context/AuthContext";
import { ThemeProvider, useTheme } from "@/theme";
import { ChatUnreadProvider } from "@/features/chat";
import { QueryProvider } from "@/services/query";
import { initDatabase } from "@/services/database";

// Keep native splash screen visible until fonts and layout are ready
SplashScreen.preventAutoHideAsync().catch(() => {
  /* reloading in development */
});

function RootStack({ onLayout }: { onLayout: () => void }) {
  const { isDark, colors } = useTheme();
  const { isOpen, closeDrawer } = useDrawer();

  return (
    <View onLayout={onLayout} className="flex-1 bg-background-light dark:bg-background">
      <StatusBar
        style={isDark ? "light" : "dark"}
        backgroundColor={colors.background}
      />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: colors.background,
          },
        }}
      >
        <Stack.Screen name="(tabs)" />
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
    ...Feather.font,
  });

  const [appIsReady, setAppIsReady] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    initDatabase().catch((err) => {
      if (__DEV__) console.warn('[RootLayout] SQLite initialization warning:', err);
    });
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      setAppIsReady(true);
    }
  }, [fontsLoaded, fontError]);

  const onLayoutRootView = useCallback(async () => {
    if (appIsReady) {
      // Hide native splash screen
      await SplashScreen.hideAsync().catch(() => {});

      // Smooth fade-in transition
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [appIsReady, fadeAnim]);

  if (!appIsReady) {
    return null;
  }

  return (
    <ThemeProvider initialMode="dark">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <AuthProvider>
            <QueryProvider>
              <InAppToastProvider>
                <ChatUnreadProvider>
                  <DrawerProvider>
                    <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
                      <RootStack onLayout={onLayoutRootView} />
                    </Animated.View>
                  </DrawerProvider>
                </ChatUnreadProvider>
              </InAppToastProvider>
            </QueryProvider>
          </AuthProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}
