import React from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenContainer } from "@/components";

export default function CampusScreen() {
  return (
    <ScreenContainer activeItem="Campus">
      <SafeAreaView
        edges={["top"]}
        className="flex-1 bg-background-light dark:bg-background"
      >

        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 24,
            paddingVertical: 32,
          }}
          className="flex-1"
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-2xl font-bold text-textPrimary-light dark:text-textPrimary mb-2 text-center">
            Campus
          </Text>
          <Text className="text-sm text-textSecondary-light dark:text-textSecondary text-center leading-relaxed">
            University announcements, institutional clubs, campus delivery, and student events.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </ScreenContainer>
  );
}
