import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { CampusPlace } from '../types';

interface PopularPlacesCarouselProps {
  places: CampusPlace[];
  onSelectPlace: (place: CampusPlace) => void;
  onSeeAllPress?: () => void;
}

export const PopularPlacesCarousel: React.FC<PopularPlacesCarouselProps> = ({
  places,
  onSelectPlace,
  onSeeAllPress,
}) => {
  const { colors, shadows } = useTheme();

  return (
    <View className="py-2">
      {/* Section Header */}
      <View className="flex-row items-center justify-between px-4 mb-3">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-lg font-extrabold tracking-tight"
        >
          Popular Places
        </Text>
        <Pressable
          onPress={onSeeAllPress}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="flex-row items-center active:opacity-70"
        >
          <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold">
            See all
          </Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={colors.textSecondary}
            style={{ marginLeft: 2 }}
          />
        </Pressable>
      </View>

      {/* Horizontal Carousel */}
      <FlatList
        horizontal
        data={places}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onSelectPlace(item);
            }}
            style={[
              shadows.card,
              {
                backgroundColor: colors.surface,
                width: 190,
              },
            ]}
            className="rounded-2xl active:opacity-85"
          >
            <View className="rounded-2xl overflow-hidden">
            {/* Building Photo */}
            <View className="w-full h-28 bg-gray-800 relative">
              <Image
                source={{ uri: item.imageUrl }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                transition={200}
                cachePolicy="memory-disk"
              />
              {/* Category pill */}
              <View className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60">
                <Text className="text-[10px] font-bold text-white capitalize">
                  {item.category}
                </Text>
              </View>
            </View>

            {/* Info Container */}
            <View className="p-3">
              {/* Title */}
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold mb-1"
                numberOfLines={1}
              >
                {item.name}
              </Text>

              {/* Tags / Subtitle */}
              <Text
                style={{ color: colors.textSecondary }}
                className="text-[11px] font-medium mb-2 leading-4"
                numberOfLines={1}
              >
                {item.tags}
              </Text>

              {/* Walk Time Footer */}
              <View className="flex-row items-center gap-1">
                <Ionicons
                  name="location-outline"
                  size={12}
                  color={colors.active}
                />
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-[11px] font-semibold"
                >
                  {item.walkTime}
                </Text>
              </View>
            </View>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
};

