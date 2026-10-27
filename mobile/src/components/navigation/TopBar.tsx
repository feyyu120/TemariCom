import React, { memo } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useDrawer } from '@/context/DrawerContext';
import { useTheme } from '@/theme';

export interface TopBarProps {
  title?: string;
  onTitlePress?: () => void;
  onMenuPress?: () => void;
  onSearchPress?: () => void;
  onNotificationsPress?: () => void;
  notificationCount?: number;
  showBack?: boolean;
  onBackPress?: () => void;
  className?: string;
  translateY?: Animated.Value;
  // Optional searchMode props for backwards compatibility
  searchMode?: boolean;
  searchQuery?: string;
  onSearchChange?: (text: string) => void;
  onSearchClose?: () => void;
}

export const TopBar = memo(function TopBar({
  title = 'TemariCom',
  onTitlePress,
  onMenuPress,
  onSearchPress,
  onNotificationsPress,
  notificationCount = 0,
  showBack = false,
  onBackPress,
  className = '',
  translateY,
}: TopBarProps) {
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

  const iconColor = isDark ? '#F2F3F5' : '#17191D';

  const topBarContent = (
    <View
      style={{ backgroundColor: colors.background }}
      className={`w-full h-14 flex-row items-center justify-between px-4 bg-background-light dark:bg-background ${className}`}
    >
      {/* Left Area: Menu button + Title */}
      <View className="flex-row items-center">
        {showBack ? (
          <Pressable
            onPress={handleBack}
            className="w-10 h-10 items-center justify-center -ml-2 mr-2 rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color={iconColor} />
          </Pressable>
        ) : (
          <Pressable
            onPress={handleMenu}
            className="w-10 h-10 items-center justify-center -ml-2 mr-2 rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Open navigation menu"
          >
            <Ionicons name="menu" size={26} color={iconColor} />
          </Pressable>
        )}

        <Pressable
          onPress={onTitlePress}
          disabled={!onTitlePress}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 12 }}
          className="active:opacity-70"
          accessibilityRole={onTitlePress ? 'button' : undefined}
          accessibilityLabel={
            onTitlePress ? `${title}, scroll to top and refresh` : title
          }
        >
          <Text
            style={{ color: colors.textPrimary }}
            className="text-xl font-bold tracking-tight text-textPrimary-light dark:text-textPrimary"
          >
            {title}
          </Text>
        </Pressable>
      </View>

      {/* Right Area: Search Icon + Bell Icon */}
      <View className="flex-row items-center gap-1">
        {/* Search Action */}
        <Pressable
          onPress={onSearchPress}
          className="w-10 h-10 items-center justify-center rounded-full active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel="Search"
        >
          <Ionicons name="search-outline" size={22} color={iconColor} />
        </Pressable>

        {/* Notifications with RED Counter Badge */}
        <Pressable
          onPress={onNotificationsPress}
          className="w-10 h-10 items-center justify-center relative rounded-full active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel={`Notifications, ${notificationCount} unread`}
        >
          <Ionicons name="notifications-outline" size={22} color={iconColor} />

          {notificationCount > 0 && (
            <View
              style={{
                backgroundColor: colors.unread,
                borderColor: colors.background,
              }}
              className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full items-center justify-center border-2"
            >
              <Text style={{ color: '#FFFFFF' }} className="text-[9px] font-bold text-center">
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
