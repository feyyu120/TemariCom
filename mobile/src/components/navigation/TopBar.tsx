import React, { memo } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useDrawer } from '@/context/DrawerContext';
import { useTheme } from '@/theme';

export interface TopBarProps {
  title?: string;
  onMenuPress?: () => void;
  onSearchPress?: () => void;
  onNotificationsPress?: () => void;
  notificationCount?: number;
  showBack?: boolean;
  onBackPress?: () => void;
  className?: string;
  translateY?: Animated.Value;
}

export const TopBar = memo(function TopBar({
  title = 'TemariCom',
  onMenuPress,
  onSearchPress,
  onNotificationsPress,
  notificationCount = 3,
  showBack = false,
  onBackPress,
  className = '',
  translateY,
}: TopBarProps) {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { openDrawer } = useDrawer();

  const handleBack = () => {
    if (onBackPress) {
      onBackPress();
    } else if (router.canGoBack()) {
      router.back();
    }
  };

  const handleMenu = () => {
    if (onMenuPress) {
      onMenuPress();
    } else {
      openDrawer();
    }
  };

  const iconColor = isDark ? colors.iconPrimary : colors.iconPrimary;

  const topBarContent = (
    <View
      className={`w-full flex-row items-center justify-between px-4 py-2 bg-background-light dark:bg-background ${className}`}
    >
      {/* Left Area: Menu button + Title aligned side-by-side */}
      <View className="flex-row items-center">
        {showBack ? (
          <Pressable
            onPress={handleBack}
            className="p-1 -ml-1 mr-2 rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color={iconColor} />
          </Pressable>
        ) : (
          <Pressable
            onPress={handleMenu}
            className="p-1 -ml-1 mr-3 rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Open navigation menu"
          >
            <Ionicons name="menu" size={26} color={iconColor} />
          </Pressable>
        )}

        <Text className="text-xl font-bold tracking-tight text-textPrimary-light dark:text-textPrimary">
          {title}
        </Text>
      </View>

      {/* Right Area: Search Icon + Bell Icon with Red Badge */}
      <View className="flex-row items-center gap-2">
        {/* Search Action */}
        <Pressable
          onPress={onSearchPress}
          className="p-2 rounded-full active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel="Search"
        >
          <Ionicons name="search-outline" size={22} color={iconColor} />
        </Pressable>

        {/* Notifications with RED Unread Counter Badge */}
        <Pressable
          onPress={onNotificationsPress}
          className="p-2 relative rounded-full active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel={`Notifications, ${notificationCount} unread`}
        >
          <Ionicons name="notifications-outline" size={22} color={iconColor} />

          {notificationCount > 0 && (
            <View className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-unread items-center justify-center border-2 border-background-light dark:border-background">
              <Text className="text-[9px] font-bold text-active-text text-center">
                {notificationCount > 99 ? '99+' : notificationCount}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );

  if (translateY) {
    return (
      <Animated.View style={{ transform: [{ translateY }] }}>
        {topBarContent}
      </Animated.View>
    );
  }

  return topBarContent;
});

export default TopBar;
