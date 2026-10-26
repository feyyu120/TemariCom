import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { SkeletonCircle, SkeletonText } from '@/components/common/Skeleton';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';
import { UserSearchResult } from '../types';
import { getInitials } from '../utils/chatUtils';

interface UserSearchResultsProps {
  results: UserSearchResult[];
  isSearching: boolean;
  query: string;
  isCreatingChat?: boolean;
  onSelectUser: (user: UserSearchResult) => void;
}

export const UserSearchResults: React.FC<UserSearchResultsProps> = ({
  results,
  isSearching,
  query,
  isCreatingChat = false,
  onSelectUser,
}) => {
  const { colors, isDark } = useTheme();

  if (isSearching) {
    return (
      <View className="px-5 py-3">
        <Text
          style={{ color: colors.textSecondary }}
          className="text-xs font-semibold uppercase tracking-wider mb-2"
        >
          Searching Contacts...
        </Text>
        {[...Array(5)].map((_, i) => (
          <View
            key={`search-skel-${i}`}
            className="flex-row items-center py-3 border-b border-border-light/40 dark:border-border/40"
          >
            <SkeletonCircle size={48} className="mr-3.5" />
            <View className="flex-1 justify-center">
              <SkeletonText width={130} height={15} />
              <SkeletonText width={95} height={12} className="mt-1.5" />
            </View>
          </View>
        ))}
      </View>
    );
  }

  if (query.trim().length > 0 && results.length === 0) {
    return (
      <View className="py-8 items-center justify-center px-6">
        <Ionicons
          name="person-outline"
          size={36}
          color={isDark ? '#4B5563' : '#9CA3AF'}
        />
        <Text
          style={{ color: colors.textPrimary }}
          className="text-sm font-medium mt-2 text-center"
        >
          No students found matching &quot;{query}&quot;
        </Text>
        <Text
          style={{ color: colors.textSecondary }}
          className="text-xs mt-1 text-center"
        >
          Try searching by username, full name, or campus.
        </Text>
      </View>
    );
  }

  return (
    <View className="px-5 py-2">
      <Text
        style={{ color: colors.textSecondary }}
        className="text-xs font-semibold uppercase tracking-wider mb-2"
      >
        Students & Contacts ({results.length})
      </Text>

      {results.map((user) => {
        const resolvedAvatar = resolveAvatarUrl(user.avatar_url || (user as any).avatar_key);

        return (
          <TouchableOpacity
            key={user.id}
            onPress={() => onSelectUser(user)}
            disabled={isCreatingChat}
            activeOpacity={0.7}
            className="flex-row items-center justify-between py-3 border-b border-border-light/40 dark:border-border/40"
          >
            <View className="flex-row items-center flex-1 mr-3">
              {/* User Avatar */}
              <View className="w-12 h-12 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-800 items-center justify-center mr-3">
                {resolvedAvatar ? (
                  <Image
                    source={{ uri: resolvedAvatar }}
                    style={{ width: '100%', height: '100%', borderRadius: 24 }}
                    contentFit="cover"
                    transition={150}
                    cachePolicy="memory-disk"
                  />
                ) : (
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="font-bold text-base"
                  >
                    {getInitials(user.full_name || user.username)}
                  </Text>
                )}
              </View>

              {/* User Details */}
              <View className="flex-1">
                <View className="flex-row items-center">
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textPrimary }}
                    className="font-semibold text-sm"
                  >
                    {user.full_name || user.username}
                  </Text>
                </View>

                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs mt-0.5"
                >
                  @{user.username}
                </Text>
              </View>
            </View>

            {/* Chat Icon or Mini Action */}
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={20}
              color={colors.iconSecondary}
            />
          </TouchableOpacity>
        );
      })}
    </View>
  );
};
