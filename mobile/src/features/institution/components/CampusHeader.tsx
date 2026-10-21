import React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Institution } from '../types';

interface CampusHeaderProps {
  institution: Institution;
  onOpenInstitutionPicker: () => void;
  searchQuery: string;
  onSearchChange: (text: string) => void;
}

export const CampusHeader: React.FC<CampusHeaderProps> = ({
  institution,
  onOpenInstitutionPicker,
  searchQuery,
  onSearchChange,
}) => {
  const { colors, isDark } = useTheme();

  return (
    <View className="px-4 pt-2 pb-3">
      {/* Top Campus Selector Row */}
      <View className="flex-row items-center justify-between mb-3">
        <Pressable
          onPress={onOpenInstitutionPicker}
          className="flex-row items-center active:opacity-75"
          accessibilityRole="button"
          accessibilityLabel={`Selected institution: ${institution.shortName}. Tap to change university.`}
        >
          <View
            style={{
              backgroundColor: isDark ? '#1F2430' : '#E2E8F0',
              borderColor: colors.border,
            }}
            className="w-10 h-10 rounded-full items-center justify-center border mr-2.5"
          >
            <Ionicons
              name="school-outline"
              size={20}
              color={colors.active}
            />
          </View>

          <View>
            <View className="flex-row items-center gap-1">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xl font-extrabold tracking-tight"
              >
                {institution.shortName}
              </Text>
              <Ionicons
                name="chevron-down"
                size={16}
                color={colors.textSecondary}
              />
            </View>
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-medium"
              numberOfLines={1}
            >
              {institution.city}, {institution.countryCode}
            </Text>
          </View>
        </Pressable>

        {/* University Switch Pill */}
        <Pressable
          onPress={onOpenInstitutionPicker}
          style={{
            backgroundColor: isDark ? '#191C24' : '#F1F5F9',
            borderColor: colors.border,
          }}
          className="px-3 py-1.5 rounded-full border flex-row items-center gap-1 active:opacity-70"
        >
          <Ionicons
            name="swap-horizontal"
            size={14}
            color={colors.textSecondary}
          />
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-semibold"
          >
            Switch
          </Text>
        </Pressable>
      </View>

      {/* Search Input Bar */}
      <View
        style={{
          backgroundColor: isDark ? '#161922' : '#F8FAFC',
          borderColor: colors.border,
        }}
        className="flex-row items-center px-3.5 py-2.5 rounded-2xl border"
      >
        <Ionicons
          name="search-outline"
          size={18}
          color={colors.textSecondary}
          style={{ marginRight: 8 }}
        />
        <TextInput
          value={searchQuery}
          onChangeText={onSearchChange}
          placeholder="Search places, buildings, or services..."
          placeholderTextColor={colors.textSecondary}
          style={{ color: colors.textPrimary }}
          className="flex-1 text-sm font-medium p-0"
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {searchQuery.length > 0 && (
          <Pressable onPress={() => onSearchChange('')} className="p-1">
            <Ionicons
              name="close-circle"
              size={18}
              color={colors.textSecondary}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
};

