import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { QUICK_ACCESS_ITEMS } from '@/features/post/constants/postConstants';
import { QuickActionItem } from '@/features/post/types';

interface PostQuickAccessProps {
  onActionPress: (action: QuickActionItem['action']) => void;
  activeAction?: string;
}

export function PostQuickAccess({
  onActionPress,
  activeAction,
}: PostQuickAccessProps) {
  const { colors } = useTheme();

  return (
    <View className="py-2">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 16 }}
      >
        {QUICK_ACCESS_ITEMS.map((item) => {
          const isCreate = item.action === 'create';
          const isActive = activeAction === item.action;

          // For the Create button or active button, we highlight with active color #1D2B53
          const circleBg = isCreate || isActive ? colors.active : colors.surface;
          const iconColor = isCreate || isActive ? colors.activeText : colors.textPrimary;
          const borderColor = isCreate || isActive ? colors.active : colors.border;

          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.7}
              onPress={() => onActionPress(item.action)}
              className="items-center"
              style={{ width: 64 }}
            >
              <View
                style={{
                  backgroundColor: circleBg,
                  borderColor: borderColor,
                }}
                className="w-14 h-14 rounded-full items-center justify-center border shadow-sm"
              >
                <Ionicons
                  name={item.icon as any}
                  size={24}
                  color={iconColor}
                />
              </View>
              <Text
                numberOfLines={1}
                style={{ color: colors.textSecondary }}
                className="text-xs font-medium text-center mt-1.5"
              >
                {item.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

