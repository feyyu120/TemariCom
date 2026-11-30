import React, { memo } from 'react';
import { Pressable, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { MarketplaceItem } from '../types';
import { useTheme } from '@/theme';

interface MarketplaceCardProps {
  item: MarketplaceItem;
  onPress: (item: MarketplaceItem) => void;
  onToggleLike?: (item: MarketplaceItem) => void;
}

export const MarketplaceCard = memo(function MarketplaceCard({
  item,
  onPress,
  onToggleLike,
}: MarketplaceCardProps) {
  const { colors, shadows } = useTheme();

  return (
    <Pressable
      onPress={() => onPress(item)}
      style={({ pressed }) => [
        shadows.card,
        {
          backgroundColor: colors.surface,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
      className="flex-1 m-1.5 rounded-2xl"
    >
      <View className="flex-1 rounded-2xl overflow-hidden">
      {/* Product Image Container */}
      <View className="w-full aspect-[4/3] bg-gray-100 dark:bg-gray-800 relative">
        <Image
          source={{ uri: item.imageUrl }}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          transition={200}
        />

        {/* Condition Badge (Top Left) */}
        <View
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
          }}
          className="absolute top-2 left-2 px-2 py-0.5 rounded-full"
        >
          <Text className="text-[10px] font-semibold text-white tracking-wide">
            {item.condition}
          </Text>
        </View>

        {/* Favorite / Like Button (Top Right) */}
        <TouchableOpacity
          onPress={() => onToggleLike?.(item)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
          }}
          className="absolute top-2 right-2 w-7 h-7 rounded-full items-center justify-center"
        >
          <Ionicons
            name={item.isLiked ? 'heart' : 'heart-outline'}
            size={16}
            color={item.isLiked ? '#EF4444' : '#FFFFFF'}
          />
        </TouchableOpacity>
      </View>

      {/* Content Body */}
      <View className="p-3 justify-between flex-1">
        {/* Price Tag */}
        <View className="flex-row items-baseline mb-1">
          <Text
            style={{ color: colors.textPrimary }}
            className="text-base font-extrabold tracking-tight"
          >
            {item.price.toLocaleString()}
          </Text>
          <Text
            style={{ color: colors.activeText }}
            className="text-xs font-bold ml-1"
          >
            {item.currency}
          </Text>
        </View>

        {/* Item Title */}
        <Text
          numberOfLines={2}
          style={{ color: colors.textPrimary }}
          className="text-xs font-semibold leading-snug mb-2"
        >
          {item.title}
        </Text>

        {/* Campus Location Tag */}
        <View className="flex-row items-center mt-auto pt-1">
          <Ionicons
            name="location-outline"
            size={12}
            color={colors.textSecondary}
            style={{ marginRight: 2 }}
          />
          <Text
            numberOfLines={1}
            style={{ color: colors.textSecondary }}
            className="text-[11px] font-medium flex-1"
          >
            {item.location}
          </Text>
        </View>
      </View>
      </View>
    </Pressable>
  );
});

