import React from 'react';
import { ActivityIndicator, Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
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
  const { isDark } = useTheme();

  if (isSearching) {
    return (
      <View className="py-8 items-center justify-center">
        <ActivityIndicator size="small" color="#EF4444" />
        <Text className="text-xs text-textSecondary-light dark:text-textSecondary mt-2">
          Searching students in database...
        </Text>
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
        <Text className="text-sm font-medium text-textPrimary-light dark:text-textPrimary mt-2 text-center">
          No students found matching &quot;{query}&quot;
        </Text>
        <Text className="text-xs text-textSecondary-light dark:text-textSecondary mt-1 text-center">
          Try searching by exact username or full name.
        </Text>
      </View>
    );
  }

  return (
    <View className="px-5 py-2">
      <Text className="text-xs font-semibold uppercase tracking-wider text-textSecondary-light dark:text-textSecondary mb-2">
        Students & Contacts ({results.length})
      </Text>

      {results.map((user) => (
        <TouchableOpacity
          key={user.id}
          onPress={() => onSelectUser(user)}
          disabled={isCreatingChat}
          activeOpacity={0.7}
          className="flex-row items-center justify-between py-3 border-b border-gray-100 dark:border-[#1F2228]"
        >
          <View className="flex-row items-center flex-1 mr-3">
            {/* User Avatar */}
            <View className="w-12 h-12 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-800 items-center justify-center mr-3">
              {user.avatar_url ? (
                <Image
                  source={{ uri: user.avatar_url }}
                  className="w-full h-full"
                  resizeMode="cover"
                />
              ) : (
                <Text className="text-sm font-bold text-gray-700 dark:text-gray-200">
                  {getInitials(user.full_name || user.username)}
                </Text>
              )}
            </View>

            {/* User Info */}
            <View className="flex-1">
              <Text
                numberOfLines={1}
                className="text-sm font-bold text-textPrimary-light dark:text-textPrimary"
              >
                {user.full_name || user.username}
              </Text>
              <Text
                numberOfLines={1}
                className="text-xs text-textSecondary-light dark:text-textSecondary mt-0.5"
              >
                @{user.username}
              </Text>
            </View>
          </View>

          {/* Action Button */}
          <View className="flex-row items-center bg-red-50 dark:bg-red-950/40 px-3 py-1.5 rounded-full">
            <Ionicons name="chatbubble-ellipses-outline" size={14} color="#EF4444" style={{ marginRight: 4 }} />
            <Text className="text-xs font-semibold text-red-500">
              Chat
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
};
