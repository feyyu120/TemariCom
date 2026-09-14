import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export type ProfileTab = 'posts' | 'reposts' | 'saved';

interface ProfileTabsProps {
  activeTab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
  postsCount?: number;
  repostsCount?: number;
  savedCount?: number;
}

export const ProfileTabs = memo(function ProfileTabs({
  activeTab,
  onTabChange,
}: ProfileTabsProps) {
  const { colors } = useTheme();

  const tabs: { key: ProfileTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'posts', label: 'Posts', icon: 'document-text-outline' },
    { key: 'reposts', label: 'Reposts', icon: 'repeat-outline' },
    { key: 'saved', label: 'Saved', icon: 'bookmark-outline' },
  ];

  return (
    <View
      style={{
        borderBottomColor: colors.border,
        borderBottomWidth: 1,
        backgroundColor: colors.background,
      }}
      className="flex-row items-center justify-around mt-4"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onTabChange(tab.key)}
            className="flex-1 items-center py-3 relative active:opacity-75 flex-row justify-center"
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
          >
            <Ionicons
              name={tab.icon}
              size={18}
              color={isActive ? colors.iconPrimary : colors.iconSecondary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{
                color: isActive ? colors.textPrimary : colors.textSecondary,
                fontWeight: isActive ? '700' : '500',
              }}
              className="text-sm"
            >
              {tab.label}
            </Text>

            {/* Active Indicator Underline */}
            {isActive && (
              <View
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: '20%',
                  right: '20%',
                  height: 2,
                  backgroundColor: colors.textPrimary,
                  borderRadius: 1,
                }}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
});

export default ProfileTabs;
