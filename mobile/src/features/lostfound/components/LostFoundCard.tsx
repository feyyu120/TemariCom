import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LostFoundItem, LostFoundType } from '@/features/lostfound/types';
import { resolveMediaUrl } from '@/services/storage/imageUploadService';
import { useTheme } from '@/theme';

interface LostFoundCardProps {
  item: LostFoundItem;
  isSaved?: boolean;
  onToggleSave?: (item: LostFoundItem) => void;
  onPress?: (item: LostFoundItem) => void;
}

function formatTimeAgo(dateString: string): string {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffHours < 1) return 'Just now';
    if (diffHours === 1) return '1h ago';
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'Recently';
  }
}

function getCategoryIconName(category?: string, title?: string, type?: LostFoundType): keyof typeof Ionicons.glyphMap {
  const t = (title || '').toLowerCase();
  const c = (category || '').toLowerCase();

  if (c === 'phone' || t.includes('phone') || t.includes('iphone') || t.includes('samsung')) {
    return 'phone-portrait-outline';
  }
  if (c === 'id_card' || t.includes('id') || t.includes('card')) {
    return 'card-outline';
  }
  if (c === 'backpack' || t.includes('backpack') || t.includes('bag')) {
    return 'bag-handle-outline';
  }
  if (c === 'keys' || t.includes('key')) {
    return 'key-outline';
  }
  if (c === 'documents' || t.includes('book') || t.includes('doc')) {
    return 'document-text-outline';
  }
  if (type === 'lost') {
    return 'help-circle-outline';
  }
  return 'search-outline';
}

export const LostFoundCard = memo(function LostFoundCard({
  item,
  isSaved = false,
  onToggleSave,
  onPress,
}: LostFoundCardProps) {
  const { colors, isDark } = useTheme();
  const isLost = item.type === 'lost';
  const isResolved = item.status === 'resolved';
  const displayImage = resolveMediaUrl(item.image_url || item.image_key);

  const subtitle = isLost
    ? `Last seen: ${item.location || 'Campus'}`
    : `Found: ${item.location || 'Campus'}`;

  const timeAgo = formatTimeAgo(item.created_at);

  const reporterName =
    item.reporter?.full_name?.trim() ||
    item.reporter?.username?.trim() ||
    (item.reporter?.email ? item.reporter.email.split('@')[0] : 'Student');

  return (
    <Pressable
      onPress={() => onPress?.(item)}
      style={({ pressed }) => [
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
      className="border rounded-2xl p-3.5 mb-3 flex-row items-start shadow-xs"
    >
      {/* 1. Item Image / Icon Thumbnail */}
      <View
        style={{
          backgroundColor: colors.surfaceElevated || (isDark ? '#171A20' : '#F1F3F6'),
          borderColor: colors.borderSubtle,
        }}
        className="w-20 h-20 rounded-xl overflow-hidden shrink-0 border items-center justify-center mr-3.5"
      >
        {displayImage ? (
          <Image
            source={{ uri: displayImage }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View className="items-center justify-center p-1 w-full h-full">
            <Ionicons
              name={getCategoryIconName(item.category, item.title, item.type)}
              size={26}
              color={colors.textSecondary}
            />
            <View
              style={{
                backgroundColor: isLost
                  ? 'rgba(229,57,53,0.12)'
                  : isDark ? 'rgba(29,43,83,0.35)' : 'rgba(29,43,83,0.1)',
              }}
              className="px-1.5 py-0.5 rounded mt-1"
            >
              <Text
                style={{
                  color: isLost ? colors.danger : isDark ? '#829BE3' : colors.active,
                }}
                className="text-[10px] font-bold uppercase tracking-wider"
              >
                {item.type}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* 2. Item Content */}
      <View className="flex-1 min-w-0 justify-between self-stretch">
        {/* Title & Bookmark Button */}
        <View className="flex-row items-start justify-between">
          <View className="flex-1 mr-2">
            <View className="flex-row items-center gap-1.5 mb-1">
              <View
                style={{
                  backgroundColor: isResolved
                    ? isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'
                    : isLost
                    ? 'rgba(229,57,53,0.12)'
                    : isDark ? 'rgba(29,43,83,0.35)' : 'rgba(29,43,83,0.1)',
                }}
                className="px-2 py-0.5 rounded-full"
              >
                <Text
                  style={{
                    color: isResolved
                      ? colors.textTertiary
                      : isLost
                      ? colors.danger
                      : isDark ? '#829BE3' : colors.active,
                  }}
                  className="text-xs font-bold uppercase tracking-wider"
                >
                  {isResolved ? 'Resolved' : item.type}
                </Text>
              </View>

              {item.category ? (
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-medium capitalize"
                >
                  • {item.category.replace('_', ' ')}
                </Text>
              ) : null}
            </View>

            <Text
              style={{ color: colors.textPrimary }}
              className="text-base font-bold leading-snug"
              numberOfLines={1}
            >
              {item.title}
            </Text>
          </View>

          <Pressable
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation();
              onToggleSave?.(item);
            }}
            className="p-1 -mr-1"
          >
            <Ionicons
              name={isSaved ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={isSaved ? colors.active : colors.iconSecondary}
            />
          </Pressable>
        </View>

        {/* Subtitle / Location */}
        <Text
          style={{ color: colors.textSecondary }}
          className="text-sm mt-1 font-medium"
          numberOfLines={1}
        >
          {subtitle}
        </Text>

        {/* Footer: Reporter, Location Pin & Time */}
        <View className="flex-row items-center justify-between mt-2 pt-1">
          <View className="flex-row items-center flex-1 mr-2">
            <Ionicons
              name="location-outline"
              size={14}
              color={colors.iconSecondary}
            />
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs ml-1 flex-1 font-medium"
              numberOfLines={1}
            >
              {item.location || 'Campus'}
            </Text>
          </View>

          <View className="flex-row items-center">
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-medium"
            >
              {timeAgo} • {reporterName}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
});
