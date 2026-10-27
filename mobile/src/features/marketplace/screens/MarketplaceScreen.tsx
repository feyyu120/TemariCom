import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ScreenContainer } from '@/components/common';
import { useInAppToast } from '@/context/InAppToastContext';
import { useTheme } from '@/theme';
import { MarketplaceCategory, MarketplaceItem } from '../types';
import { MOCK_MARKETPLACE_ITEMS } from '../data/mockMarketplaceItems';
import { MarketplaceCard } from '../components/MarketplaceCard';
import { MarketplaceItemDetailModal } from '../components/MarketplaceItemDetailModal';
import { CreateMarketplaceItemModal } from '../components/CreateMarketplaceItemModal';

const CATEGORIES: { key: MarketplaceCategory; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'all', label: 'All Items', icon: 'grid-outline' },
  { key: 'textbooks', label: 'Textbooks', icon: 'book-outline' },
  { key: 'electronics', label: 'Electronics', icon: 'laptop-outline' },
  { key: 'dorm', label: 'Dorm', icon: 'bed-outline' },
  { key: 'stationery', label: 'Stationery', icon: 'pencil-outline' },
  { key: 'fashion', label: 'Fashion', icon: 'shirt-outline' },
];

export default function MarketplaceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { showSystemToast } = useInAppToast();

  const [items, setItems] = useState<MarketplaceItem[]>(MOCK_MARKETPLACE_ITEMS);
  const [selectedCategory, setSelectedCategory] = useState<MarketplaceCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // 3-Dot Menu Dropdown State
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Modals
  const [selectedItem, setSelectedItem] = useState<MarketplaceItem | null>(null);
  const [isDetailVisible, setIsDetailVisible] = useState(false);
  const [isCreateVisible, setIsCreateVisible] = useState(false);

  // Filter items
  const filteredItems = useMemo(() => {
    let result = items;

    if (selectedCategory !== 'all') {
      result = result.filter((item) => item.category === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q)
      );
    }

    return result;
  }, [items, selectedCategory, searchQuery]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setTimeout(() => {
      setRefreshing(false);
    }, 600);
  }, []);

  const handleCardPress = useCallback((item: MarketplaceItem) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedItem(item);
    setIsDetailVisible(true);
  }, []);

  const handleToggleLike = useCallback((targetItem: MarketplaceItem) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === targetItem.id) {
          const wasLiked = Boolean(item.isLiked);
          return {
            ...item,
            isLiked: !wasLiked,
            likesCount: (item.likesCount || 0) + (wasLiked ? -1 : 1),
          };
        }
        return item;
      })
    );

    if (selectedItem?.id === targetItem.id) {
      setSelectedItem((prev) => {
        if (!prev) return null;
        const wasLiked = Boolean(prev.isLiked);
        return {
          ...prev,
          isLiked: !wasLiked,
          likesCount: (prev.likesCount || 0) + (wasLiked ? -1 : 1),
        };
      });
    }
  }, [selectedItem]);

  const handleCreateSubmit = useCallback((newItem: MarketplaceItem) => {
    setItems((prev) => [newItem, ...prev]);
    showSystemToast({
      title: 'Item Listed!',
      message: 'Your item is now visible on the campus marketplace.',
    });
  }, [showSystemToast]);

  const handleChatWithSeller = useCallback((_sellerId: string, sellerName: string) => {
    showSystemToast({
      title: 'Direct Chat',
      message: `Opening conversation with ${sellerName}...`,
    });
    router.push('/chat' as any);
  }, [router, showSystemToast]);

  return (
    <ScreenContainer activeItem="Marketplace">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* 1. Header: Text Title on Left, 3-Dot Vertical Icon on Right (Matches Chat & LostFound) */}
        <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
          <Text
            style={{ color: colors.textPrimary }}
            className="text-3xl font-extrabold tracking-tight text-textPrimary-light dark:text-textPrimary"
          >
            Marketplace
          </Text>

          <TouchableOpacity
            onPress={() => setIsMenuOpen(true)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
            className="w-10 h-10 rounded-full items-center justify-center active:bg-gray-100 dark:active:bg-[#1F2228]"
            accessibilityRole="button"
            accessibilityLabel="Marketplace menu"
          >
            <Ionicons
              name="ellipsis-vertical"
              size={22}
              color={isDark ? '#F2F3F5' : '#17191D'}
            />
          </TouchableOpacity>
        </View>

        {/* 2. Three-Dot Popup Menu Modal */}
        <Modal
          visible={isMenuOpen}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setIsMenuOpen(false)}
        >
          <Pressable
            onPress={() => setIsMenuOpen(false)}
            className="flex-1 bg-black/35"
          >
            <View
              style={{
                position: 'absolute',
                top: insets.top + 48,
                right: 16,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
                width: 190,
                borderRadius: 16,
                borderWidth: 1,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.25,
                shadowRadius: 10,
                elevation: 8,
                paddingVertical: 6,
              }}
            >
              {/* Sell an Item */}
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  setIsCreateVisible(true);
                }}
                style={({ pressed }) => [
                  {
                    backgroundColor: pressed
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  },
                ]}
                className="flex-row items-center px-4 py-3"
              >
                <Ionicons name="add-circle-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-medium ml-3"
                >
                  Sell an Item
                </Text>
              </Pressable>

              {/* Reset Filters */}
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                style={({ pressed }) => [
                  {
                    backgroundColor: pressed
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  },
                ]}
                className="flex-row items-center px-4 py-3"
              >
                <Ionicons name="filter-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-medium ml-3"
                >
                  Reset Filters
                </Text>
              </Pressable>

              {/* Divider */}
              <View
                style={{ backgroundColor: colors.borderSubtle }}
                className="h-[1px] my-1"
              />

              {/* Refresh */}
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  onRefresh();
                }}
                style={({ pressed }) => [
                  {
                    backgroundColor: pressed
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  },
                ]}
                className="flex-row items-center px-4 py-3"
              >
                <Ionicons name="reload-outline" size={18} color={colors.iconSecondary} />
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-base font-medium ml-3"
                >
                  Refresh
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Modal>

        {/* 3. Search Bar Input */}
        <View className="px-4 pt-1 pb-2">
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="flex-row items-center px-3.5 py-2.5 rounded-2xl border shadow-xs"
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
              placeholder="Search textbooks, calculators, dorm items..."
              placeholderTextColor={colors.textSecondary}
              style={{ color: colors.textPrimary }}
              className="flex-1 text-sm p-0 font-medium"
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* 4. Category Horizontal Filter Pills */}
        <View className="py-1">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16 }}
            className="flex-row"
          >
            {CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.key;
              return (
                <TouchableOpacity
                  key={cat.key}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSelectedCategory(cat.key);
                  }}
                  style={{
                    backgroundColor: isSelected
                      ? colors.textPrimary
                      : colors.surface,
                    borderColor: isSelected
                      ? colors.textPrimary
                      : colors.border,
                  }}
                  className="flex-row items-center px-3.5 py-1.5 rounded-full border mr-2 shadow-xs"
                >
                  <Ionicons
                    name={cat.icon}
                    size={14}
                    color={isSelected ? colors.background : colors.textPrimary}
                    style={{ marginRight: 5 }}
                  />
                  <Text
                    style={{
                      color: isSelected ? colors.background : colors.textPrimary,
                    }}
                    className="text-xs font-semibold"
                  >
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Results Count Header */}
        <View className="flex-row items-center justify-between px-5 py-2">
          <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold">
            {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'} available
          </Text>
          <Text style={{ color: colors.activeText }} className="text-xs font-medium">
            Campus Pickups Only
          </Text>
        </View>

        {/* 2-Column Marketplace Grid */}
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={{
            paddingHorizontal: 10,
            paddingBottom: 90,
          }}
          columnWrapperStyle={{
            justifyContent: 'space-between',
          }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <MarketplaceCard
              item={item}
              onPress={handleCardPress}
              onToggleLike={handleToggleLike}
            />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={isDark ? '#F2F3F5' : '#17191D'}
              colors={['#1D2B53', '#3B82F6']}
            />
          }
          ListEmptyComponent={
            <View className="items-center justify-center py-20 px-6">
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="w-16 h-16 rounded-full items-center justify-center border mb-3"
              >
                <Ionicons name="search" size={28} color={colors.textSecondary} />
              </View>
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-bold text-center mb-1"
              >
                No Items Found
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs text-center max-w-[240px] mb-4"
              >
                No products match your current search or category filter.
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                className="px-4 py-2 rounded-xl border active:opacity-70"
              >
                <Text style={{ color: colors.textPrimary }} className="text-xs font-bold">
                  Reset Filters
                </Text>
              </TouchableOpacity>
            </View>
          }
        />

        {/* Floating Action Button: + Sell an Item */}
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            setIsCreateVisible(true);
          }}
          style={{
            backgroundColor: colors.textPrimary,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 5,
            elevation: 6,
          }}
          className="absolute bottom-6 right-5 flex-row items-center px-4 py-3 rounded-full active:scale-95"
          accessibilityRole="button"
          accessibilityLabel="Sell an item"
        >
          <Ionicons name="add" size={20} color={colors.background} style={{ marginRight: 4 }} />
          <Text
            style={{ color: colors.background }}
            className="text-sm font-bold tracking-wide"
          >
            Sell
          </Text>
        </TouchableOpacity>

        {/* Item Detail Modal */}
        <MarketplaceItemDetailModal
          item={selectedItem}
          visible={isDetailVisible}
          onClose={() => setIsDetailVisible(false)}
          onChatWithSeller={handleChatWithSeller}
          onToggleLike={handleToggleLike}
        />

        {/* Create / Sell Modal */}
        <CreateMarketplaceItemModal
          visible={isCreateVisible}
          onClose={() => setIsCreateVisible(false)}
          onSubmit={handleCreateSubmit}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}
