import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import "@/global.css";
import { DrawerProvider, useDrawer } from "@/context/DrawerContext";
import { SideBar } from "@/components/navigation/SideBar";
import { AuthProvider } from "@/features/auth";
import { ThemeProvider, useTheme } from "@/theme";

function RootStack() {
  const { isDark, colors } = useTheme();
  const { isOpen, closeDrawer } = useDrawer();

  return (
    <>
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
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ThemeProvider initialMode="dark">
          <AuthProvider>
            <DrawerProvider>
              <RootStack />
            </DrawerProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
