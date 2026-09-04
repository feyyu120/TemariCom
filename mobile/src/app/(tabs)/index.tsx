import React from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Badge, Button, Card, ScreenContainer, TopBar } from "@/components";
import { useDrawer } from "@/context/DrawerContext";
import { useTheme } from "@/theme";

export default function HomeScreen() {
  const { mode, toggleTheme, isDark } = useTheme();
  const { openDrawer } = useDrawer();

  return (
    <ScreenContainer activeItem="Home">
      <SafeAreaView
        edges={["top"]}
        className="flex-1 bg-background-light dark:bg-background"
      >
        {/* 1. TopBar Navigation: Left Menu + Title, Right Search + Bell Badge */}
        <TopBar
          title="TemariCom"
          notificationCount={3}
          onSearchPress={() => {}}
          onNotificationsPress={() => {}}
        />

        {/* 2. Main Scrollable Content */}
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 24 }}
          className="flex-1"
          showsVerticalScrollIndicator={false}
        >
          {/* Title & Subtitle */}
          <Text className="text-3xl font-bold text-textPrimary-light dark:text-textPrimary mb-1 tracking-tight">
            TemariCom
          </Text>

          <Text className="text-base text-textSecondary-light dark:text-textSecondary mb-6">
            This is the home page.
          </Text>

          {/* Overview Card */}
          <Card className="mb-6">
            <Text className="text-lg font-semibold text-textPrimary-light dark:text-textPrimary mb-1">
              Welcome to TemariCom
            </Text>
            <Text className="text-xs text-textSecondary-light dark:text-textSecondary mb-4 leading-relaxed">
              Your all-in-one mobile campus ecosystem. Active theme:{" "}
              <Text className="font-semibold text-textPrimary-light dark:text-textPrimary">
                {mode.toUpperCase()}
              </Text>
            </Text>

            {/* Badges */}
            <View className="flex-row items-center">
              <Badge label="3 NEW" variant="unread" className="mr-2" />
              <Badge label="✓ Verified Student" variant="verification" />
            </View>
          </Card>

          {/* Theme Switcher Button */}
          <Button
            title={`Switch to ${isDark ? "Light" : "Dark"} Mode`}
            variant="primary"
            size="md"
            onPress={toggleTheme}
            className="mb-3"
          />

          {/* Open Drawer Button */}
          <Button
            title="Open Campus Menu (Sidebar)"
            variant="secondary"
            size="md"
            onPress={openDrawer}
          />
        </ScrollView>
      </SafeAreaView>
    </ScreenContainer>
  );
}
