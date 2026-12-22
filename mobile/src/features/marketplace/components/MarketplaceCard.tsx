import { Image } from 'expo-image';
import React, { memo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaUrl } from '@/services/storage/imageUploadService';
import { useTheme } from '@/theme';
import { MarketplaceItem } from '../types';

interface MarketplaceCardProps {
  item: MarketplaceItem;
  onPress: (item: MarketplaceItem) => void;
}

export const MarketplaceCard = memo(function MarketplaceCard({
  item,
  onPress,
}: MarketplaceCardProps) {
  const { colors, isDark } = useTheme();
  const [imageError, setImageError] = useState(false);

  const imageUrl = resolveMediaUrl(item.image_url || item.image_key);
  const isSold = item.status === 'sold';

  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.price} ${item.currency || 'ETB'}, ${item.location}`}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }}
      className="flex-1 rounded-2xl border overflow-hidden active:opacity-90"
    >
      {/* Product Photo */}
      <View
        style={{ backgroundColor: isDark ? '#1A1E26' : '#F3F4F6' }}
        className="w-full h-40 relative overflow-hidden"
      >
        {imageUrl && !imageError ? (
          <Image
            source={{ uri: imageUrl }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            transition={200}
            onError={() => setImageError(true)}
          />
        ) : (
          <View className="flex-1 items-center justify-center">
            <Ionicons
              name="image-outline"
              size={30}
              color={colors.textTertiary}
            />
          </View>
        )}

        {isSold ? (
          <View
            style={{ backgroundColor: 'rgba(17, 24, 39, 0.82)' }}
            className="absolute top-2 left-2 px-2.5 py-1 rounded-full"
          >
            <Text className="text-white text-[11px] font-bold uppercase tracking-wider">
              Sold
            </Text>
          </View>
        ) : null}
      </View>

      {/* Product Info */}
      <View className="p-3">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-base font-extrabold"
          numberOfLines={1}
        >
          {item.price.toLocaleString()} {item.currency || 'ETB'}
        </Text>

        <Text
          style={{ color: colors.textPrimary }}
          className="text-sm font-semibold mt-1"
          numberOfLines={2}
        >
          {item.title}
        </Text>

        <View className="flex-row items-center gap-1 mt-1.5">
          <Ionicons
            name="location-outline"
            size={13}
            color={colors.textSecondary}
          />
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs flex-1"
            numberOfLines={1}
          >
            {item.location}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});
