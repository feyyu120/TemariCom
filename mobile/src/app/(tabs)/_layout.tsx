import React from "react";
import { Pressable, PressableProps, View } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons, Octicons } from "@expo/vector-icons";
import Entypo from '@expo/vector-icons/Entypo';
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme";
import { useChatUnread } from "@/features/chat";

export default function TabsLayout() {
  const { colors, isDark } = useTheme();
  const { unreadCount } = useChatUnread();
  const insets = useSafeAreaInsets();

  const activeColor = isDark ? colors.iconPrimary : colors.textPrimary;
  const inactiveColor = isDark ? colors.iconSecondary : colors.textSecondary;

  const TAB_BAR_CONTENT_HEIGHT = 54;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor: isDark ? colors.background : colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 0.5,
          height: TAB_BAR_CONTENT_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom > 0 ? insets.bottom : 4,
          paddingTop: 8,
        },
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarButton: ({
          children,
          onPress,
          onLongPress,
          accessibilityLabel,
          accessibilityRole,
          accessibilityState,
          testID,
          style,
        }) => (
          <Pressable
            onPress={onPress as PressableProps["onPress"]}
            onLongPress={onLongPress}
            accessibilityLabel={accessibilityLabel}
            accessibilityRole={accessibilityRole}
            accessibilityState={accessibilityState}
            testID={testID}
            style={style}
            android_ripple={undefined}
          >
            {children}
          </Pressable>
        ),
      }}
    >
      {/* 1. HOME TAB */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => (
            <Octicons
              name="home"
              size={24}
              color={color as string}
            />
          ),
        }}
      />

      {/* 2. MARKETPLACE TAB (After Home, Left Side of Create) */}
      <Tabs.Screen
        name="marketplace"
        options={{
          title: "Market",
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={focused ? "cart" : "cart-outline"}
              size={27}
              color={color as string}
            />
          ),
        }}
      />

      {/* Hidden Posts Tab (Integrated directly into Home) */}
      <Tabs.Screen
        name="posts"
        options={{
          href: null,
        }}
      />

      {/* 3. CREATE TAB (TikTok-Style Bold Center Plus Button) */}
      <Tabs.Screen
        name="create"
        options={{
          title: "Create",
          tabBarIcon: () => (
            <View
              style={{
                width: 46,
                height: 30,
                borderRadius: 9,
                backgroundColor: colors.textPrimary,
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1.5 },
                shadowOpacity: 0.25,
                shadowRadius: 2.5,
                elevation: 3,
              }}
            >
              <Entypo
                name="plus"
                size={23}
                color={colors.background}
              />
            </View>
          ),
        }}
      />


      {/* 4. CHAT TAB (With Red Unread Badge) */}
      <Tabs.Screen
        name="chat"
        options={{
          title: "Messenger",
          tabBarBadge: unreadCount > 0 ? (unreadCount > 99 ? "99+" : unreadCount) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.unread,
            color: '#FFFFFF',
            fontSize: 10,
            minWidth: 18,
            height: 18,
            lineHeight: 18,
          },
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={focused ? "chatbubble-ellipses" : "chatbubble-ellipses-outline"}
              size={28}
              color={color as string}
            />
          ),
        }}
      />

      {/* 5. PROFILE TAB */}
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={28}
              color={color as string}
            />
          ),
        }}
      />
    </Tabs>
  );
}