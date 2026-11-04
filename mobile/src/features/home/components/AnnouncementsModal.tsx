import React, { memo, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useTheme } from '@/theme';
import { Announcement } from '../types';

export interface AnnouncementsModalProps {
  visible: boolean;
  onClose: () => void;
  announcements: Announcement[];
  onAnnouncementPress?: (ann: Announcement) => void;
}

type TabType = 'all' | 'official' | 'scholarship' | 'opportunities';

export const AnnouncementsModal = memo(function AnnouncementsModal({
  visible,
  onClose,
  announcements = [],
  onAnnouncementPress,
}: AnnouncementsModalProps) {
  const { colors, isDark } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('all');

  const filteredAnnouncements = useMemo(() => {
    let list = announcements;

    // Filter by tab
    if (activeTab === 'official') {
      list = list.filter((a) => a.isOfficial || a.category?.toLowerCase() === 'official');
    } else if (activeTab === 'scholarship') {
      list = list.filter(
        (a) =>
          a.badgeLabel?.toLowerCase().includes('scholarship') ||
          a.category?.toLowerCase().includes('scholarship') ||
          a.title.toLowerCase().includes('scholarship')
      );
    } else if (activeTab === 'opportunities') {
      list = list.filter(
        (a) =>
          a.type === 'internship' ||
          a.type === 'opportunities' ||
          a.title.toLowerCase().includes('support') ||
          a.title.toLowerCase().includes('internship') ||
          a.title.toLowerCase().includes('opportunity')
      );
    }

    // Filter by search query
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.organization.toLowerCase().includes(q) ||
          a.badgeLabel.toLowerCase().includes(q)
      );
    }

    return list;
  }, [announcements, activeTab, searchQuery]);

  const tabs: { key: TabType; label: string; icon?: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'all', label: 'All' },
    { key: 'official', label: 'Official', icon: 'megaphone-outline' },
    { key: 'scholarship', label: 'Scholarships', icon: 'school-outline' },
    { key: 'opportunities', label: 'Opportunities', icon: 'briefcase-outline' },
  ];

  const renderItem = ({ item }: { item: Announcement }) => (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }}
      className="p-4 mx-4 mb-3 rounded-2xl border bg-surface-light dark:bg-surface border-border-light dark:border-border justify-between"
    >
      <View>
        {/* Top Meta Row: Category Badge + Date */}
        <View className="flex-row items-center justify-between mb-3">
          <View
            style={{
              backgroundColor: isDark ? '#26282E' : '#E5E7EB',
              borderColor: isDark ? '#374151' : '#D1D5DB',
            }}
            className="px-2.5 py-0.5 rounded-md border"
          >
            <Text
              style={{ color: isDark ? '#E5E7EB' : '#1F2937' }}
              className="text-[11px] font-bold tracking-wider uppercase"
            >
              {item.badgeLabel || 'OFFICIAL'}
            </Text>
          </View>

          {item.date && (
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-medium text-textSecondary-light dark:text-textSecondary"
            >
              {item.date}
            </Text>
          )}
        </View>

        {/* Institution / Org Row: Logo, Name, Verified Badge */}
        <View className="flex-row items-center mb-2.5">
          {item.orgLogoUrl ? (
            <Image
              source={{ uri: item.orgLogoUrl }}
              className="w-8 h-8 rounded-full mr-2.5"
              resizeMode="cover"
            />
          ) : (
            <View
              style={{
                backgroundColor: item.orgLogoBg || (isDark ? '#1F2430' : '#E2E8F0'),
              }}
              className="w-8 h-8 rounded-full items-center justify-center mr-2.5 shadow-sm"
            >
              <Ionicons
                name="person"
                size={15}
                color={isDark ? '#9CA3AF' : '#64748B'}
              />
            </View>
          )}

          <View className="flex-row items-center flex-1 min-w-0">
            <Text
              numberOfLines={1}
              style={{ color: colors.textPrimary }}
              className="text-[16px] font-bold text-textPrimary-light dark:text-textPrimary shrink"
            >
              {item.organization}
            </Text>

            {item.isOfficial && <VerificationBadge size={16} className="ml-1 shrink-0" />}
          </View>
        </View>

        {/* Announcement Title (16px font-bold, distinct color separated from name) */}
        <Text
          numberOfLines={2}
          style={{ color: isDark ? '#60A5FA' : '#0284C7' }}
          className="text-[16px] font-bold tracking-tight leading-snug mb-1.5"
        >
          {item.title}
        </Text>

        {/* Bio / Description with ellipsis '...' sign (textSecondary color) */}
        <Text
          numberOfLines={2}
          style={{ color: colors.textSecondary }}
          className="text-[14px] leading-relaxed"
        >
          {item.subtitle || item.description || `${item.title} for verified university students and campus faculty...`}
        </Text>
      </View>

      {/* Action Button: View Details */}
      <Pressable
        onPress={() => {
          onAnnouncementPress?.(item);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${item.actionText || 'View Details'} for ${item.title}`}
        style={{
          backgroundColor: isDark ? '#18202D' : '#F1F5F9',
          borderColor: colors.border,
        }}
        className="w-full py-2.5 mt-3 rounded-xl items-center justify-center border active:opacity-75"
      >
        <Text
          style={{ color: colors.textPrimary }}
          className="text-xs font-semibold"
        >
          {item.actionText || 'View Details'}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={{ backgroundColor: colors.background }}
        className="flex-1 bg-background-light dark:bg-background"
      >
        {/* Pinned Top Navigation Bar with Return Option */}
        <View
          style={{ borderBottomColor: colors.border }}
          className="flex-row items-center justify-between px-4 h-14 border-b"
        >
          <View className="flex-row items-center">
            {/* Return Arrow Button */}
            <Pressable
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              className="w-10 h-10 items-center justify-center -ml-2 mr-2 rounded-full active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel="Return back to home"
            >
              <Ionicons
                name="arrow-back"
                size={24}
                color={colors.textPrimary}
              />
            </Pressable>

            {/* Title & Total Count */}
            <Text
              style={{ color: colors.textPrimary }}
              className="text-lg font-bold tracking-tight text-textPrimary-light dark:text-textPrimary"
            >
              Announcements
            </Text>
          </View>

          {/* Total Counter Pill */}
          <View
            style={{
              backgroundColor: isDark ? '#1E232E' : '#E8EBEF',
              borderColor: colors.border,
            }}
            className="px-2.5 py-0.5 rounded-full border"
          >
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-bold"
            >
              {filteredAnnouncements.length}
            </Text>
          </View>
        </View>

        {/* Search Bar Input */}
        <View className="px-4 py-2.5">
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="flex-row items-center px-3 h-10 rounded-xl border"
          >
            <Ionicons
              name="search-outline"
              size={18}
              color={colors.textSecondary}
              style={{ marginRight: 8 }}
            />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search announcements or institutions..."
              placeholderTextColor={colors.textSecondary}
              style={{ color: colors.textPrimary }}
              className="flex-1 text-sm py-0"
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <Pressable
                onPress={() => setSearchQuery('')}
                className="p-1 active:opacity-70"
                accessibilityRole="button"
                accessibilityLabel="Clear search text"
              >
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={colors.textSecondary}
                />
              </Pressable>
            )}
          </View>
        </View>

        {/* Filter Category Tabs (Horizontal Scrollable) */}
        <View className="mb-3">
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={tabs}
            keyExtractor={(item) => item.key}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
            renderItem={({ item }) => {
              const isSelected = activeTab === item.key;
              return (
                <Pressable
                  onPress={() => setActiveTab(item.key)}
                  style={{
                    backgroundColor: isSelected
                      ? colors.active
                      : isDark
                      ? '#171A20'
                      : '#E8EBEF',
                    borderColor: isSelected ? colors.active : colors.border,
                  }}
                  className="flex-row items-center px-3.5 py-1.5 rounded-xl border active:opacity-75"
                >
                  {item.icon && (
                    <Ionicons
                      name={item.icon}
                      size={14}
                      color={isSelected ? '#FFFFFF' : colors.textSecondary}
                      style={{ marginRight: 5 }}
                    />
                  )}
                  <Text
                    style={{
                      color: isSelected ? '#FFFFFF' : colors.textSecondary,
                    }}
                    className={`text-xs ${isSelected ? 'font-bold' : 'font-medium'}`}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>

        {/* Vertically Scrollable Announcements List */}
        <FlatList
          data={filteredAnnouncements}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 28 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View className="items-center justify-center py-16 px-6">
              <View
                style={{
                  backgroundColor: isDark ? '#1F2430' : '#E2E8F0',
                }}
                className="w-16 h-16 rounded-full items-center justify-center mb-3"
              >
                <Ionicons
                  name="newspaper-outline"
                  size={30}
                  color={colors.textSecondary}
                />
              </View>
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-bold text-center mb-1"
              >
                No announcements found
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs text-center max-w-xs"
              >
                {searchQuery
                  ? `No updates matching "${searchQuery}". Try different keywords.`
                  : 'There are currently no items in this category.'}
              </Text>

              {searchQuery.length > 0 && (
                <Pressable
                  onPress={() => setSearchQuery('')}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                  className="mt-4 px-4 py-2 rounded-xl border active:opacity-70"
                >
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-xs font-semibold"
                  >
                    Clear Search
                  </Text>
                </Pressable>
              )}
            </View>
          }
        />
      </SafeAreaView>
    </Modal>
  );
});

export default AnnouncementsModal;

