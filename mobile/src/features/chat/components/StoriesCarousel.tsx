import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { StoryItem } from '../types';

interface StoriesCarouselProps {
  stories?: StoryItem[];
  onAddStoryPress?: () => void;
  onStoryPress?: (story: StoryItem) => void;
}

const DEFAULT_STORIES: StoryItem[] = [
  {
    id: '1',
    name: 'Berek',
    avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    is_online: true,
    has_unseen: true,
  },
  {
    id: '2',
    name: 'Nebiyu',
    avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
    is_online: true,
    has_unseen: true,
  },
  {
    id: '3',
    name: 'ASTU SE',
    avatar_url: '',
    badge_text: 'SE',
    is_online: false,
    has_unseen: true,
  },
  {
    id: '4',
    name: 'Tech Club',
    avatar_url: '',
    badge_text: '🧠',
    is_online: false,
    has_unseen: false,
  },
  {
    id: '5',
    name: 'ASTU Admin',
    avatar_url: '',
    badge_text: '🏛️',
    is_online: false,
    has_unseen: true,
  },
];

export const StoriesCarousel: React.FC<StoriesCarouselProps> = ({
  stories = DEFAULT_STORIES,
  onAddStoryPress,
  onStoryPress,
}) => {
  const { isDark } = useTheme();

  return (
    <View className="py-2.5">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16 }}
      >
        {/* "+ Your Story" Item */}
        <TouchableOpacity
          onPress={onAddStoryPress}
          activeOpacity={0.8}
          className="items-center mr-4"
        >
          <View className="w-[66px] h-[66px] rounded-full border-2 border-dashed border-gray-400 dark:border-gray-600 items-center justify-center bg-gray-100 dark:bg-[#1A1C20] mb-1.5">
            <Ionicons
              name="add"
              size={26}
              color={isDark ? '#E5E7EB' : '#1F2937'}
            />
          </View>
          <Text
            numberOfLines={1}
            className="text-xs font-medium text-textSecondary-light dark:text-textSecondary text-center max-w-[68px]"
          >
            Your Story
          </Text>
        </TouchableOpacity>

        {/* Story Items */}
        {stories.map((item) => {
          const borderStyle = item.has_unseen
            ? 'border-2 border-red-500 dark:border-red-400'
            : 'border-2 border-gray-300 dark:border-gray-700';

          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => onStoryPress?.(item)}
              activeOpacity={0.8}
              className="items-center mr-4"
            >
              <View className="relative mb-1.5">
                {/* Outer Ring */}
                <View
                  className={`w-[66px] h-[66px] rounded-full p-[2.5px] items-center justify-center ${borderStyle}`}
                >
                  {item.avatar_url ? (
                    <Image
                      source={{ uri: item.avatar_url }}
                      className="w-full h-full rounded-full"
                      contentFit="cover"
                    />
                  ) : (
                    <View className="w-full h-full rounded-full bg-gray-800 dark:bg-[#1E2024] items-center justify-center">
                      <Text className="text-activeText font-bold text-sm tracking-wider">
                        {item.badge_text || item.name.substring(0, 2).toUpperCase()}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Online Indicator Badge */}
                {item.is_online ? (
                  <View className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-background-light dark:border-background" />
                ) : null}
              </View>

              <Text
                numberOfLines={1}
                className="text-xs font-medium text-textPrimary-light dark:text-textPrimary text-center max-w-[68px]"
              >
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

