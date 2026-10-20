import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/context/AuthContext';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { LostFoundListSkeleton } from '@/components/common';
import {
  ItemDetailModal,
  LostFoundCard,
  LostFoundItem,
  LostFoundType,
  PostItemModal,
  SavedItemsModal,
  YourPostsModal,
  lostFoundService,
} from '@/features/lostfound';
import { useTheme } from '@/theme';

export default function LostFoundScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();

  // State
  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeType, setActiveType] = useState<'all' | LostFoundType>('all');
  const [savedItemIds, setSavedItemIds] = useState<string[]>([]);

  // Menu Dropdown State
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Modals State
  const [selectedItem, setSelectedItem] = useState<LostFoundItem | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [isYourPostsOpen, setIsYourPostsOpen] = useState(false);
  const [isSavedModalOpen, setIsSavedModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Load saved item IDs
  useEffect(() => {
    lostFoundService.getSavedItemIds().then(setSavedItemIds);
  }, []);

  // Fetch items from backend
  const fetchItems = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      const res = await lostFoundService.getItems({
        type: activeType === 'all' ? undefined : activeType,
        search: searchQuery.trim() || undefined,
        limit: 50,
      });
      setItems(res.items);
    } catch (e) {
      if (__DEV__) console.warn('[LostFoundScreen] fetchItems error:', e);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [activeType, searchQuery]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleRefresh = () => {
    fetchItems(true);
  };

  // Toggle bookmark / save
  const handleToggleSave = async (item: LostFoundItem) => {
    const updated = await lostFoundService.toggleSaveItem(item.id);
    setSavedItemIds(updated);
  };

  // Open item detail
  const handleSelectItem = (item: LostFoundItem) => {
    setSelectedItem(item);
    setIsDetailModalOpen(true);
  };

  // Handle status update
  const handleStatusChange = async (itemId: string, newStatus: 'active' | 'resolved' | 'closed') => {
    const updated = await lostFoundService.updateItem(itemId, { status: newStatus });
    setItems((prev) => prev.map((it) => (it.id === itemId ? updated : it)));
    if (selectedItem?.id === itemId) {
      setSelectedItem(updated);
    }
  };

  // Handle delete item
  const handleDeleteItem = async (itemId: string) => {
    await lostFoundService.deleteItem(itemId);
    setItems((prev) => prev.filter((it) => it.id !== itemId));
    if (selectedItem?.id === itemId) {
      setIsDetailModalOpen(false);
      setSelectedItem(null);
    }
  };

  // Newly created item callback
  const handleItemCreated = (newItem: LostFoundItem) => {
    setItems((prev) => [newItem, ...prev]);
  };

  // Authenticated user's posts
  const userPosts = useMemo(() => {
    if (!user?.id) return [];
    return items.filter((i) => i.user_id === user.id);
  }, [items, user]);

  return (
    <SafeAreaView
      style={{ backgroundColor: colors.background }}
      className="flex-1"
      edges={['top']}
    >
      {/* 1. Top Header - Styled exactly like Chat */}
      <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-3xl font-extrabold tracking-tight"
        >
          Lost Item
        </Text>

        {/* Vertical Three-Dot Menu Trigger */}
        <TouchableOpacity
          onPress={() => setIsMenuOpen(true)}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}
          className="w-10 h-10 rounded-full items-center justify-center active:bg-gray-100 dark:active:bg-[#1F2228]"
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
            {/* Post Item */}
            <Pressable
              onPress={() => {
                setIsMenuOpen(false);
                if (!isAuthenticated) {
                  setIsAuthModalOpen(true);
                  return;
                }
                setIsPostModalOpen(true);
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
                className="text-sm font-medium ml-3"
              >
                Post Item
              </Text>
            </Pressable>

            {/* My Posts */}
            <Pressable
              onPress={() => {
                setIsMenuOpen(false);
                if (!isAuthenticated) {
                  setIsAuthModalOpen(true);
                  return;
                }
                setIsYourPostsOpen(true);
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
              className="flex-row items-center justify-between px-4 py-3"
            >
              <View className="flex-row items-center">
                <Ionicons name="cube-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-medium ml-3"
                >
                  My Posts
                </Text>
              </View>
              {userPosts.length > 0 ? (
                <View
                  style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                  className="px-2 py-0.5 rounded-full border"
                >
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[11px] font-bold"
                  >
                    {userPosts.length}
                  </Text>
                </View>
              ) : null}
            </Pressable>

            {/* Saved */}
            <Pressable
              onPress={() => {
                setIsMenuOpen(false);
                setIsSavedModalOpen(true);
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
              className="flex-row items-center justify-between px-4 py-3"
            >
              <View className="flex-row items-center">
                <Ionicons name="bookmark-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-medium ml-3"
                >
                  Saved
                </Text>
              </View>
              {savedItemIds.length > 0 ? (
                <View
                  style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                  className="px-2 py-0.5 rounded-full border"
                >
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[11px] font-bold"
                  >
                    {savedItemIds.length}
                  </Text>
                </View>
              ) : null}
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
                fetchItems(true);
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
                className="text-sm font-medium ml-3"
              >
                Refresh
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* 3. Search Bar */}
      <View className="px-5 pt-3 pb-2.5">
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
          className="flex-row items-center px-3.5 py-2.5 rounded-2xl border"
        >
          <Ionicons name="search" size={18} color={colors.iconSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={() => fetchItems()}
            placeholder="Search items"
            placeholderTextColor={colors.iconSecondary}
            returnKeyType="search"
            style={{ color: colors.textPrimary }}
            className="flex-1 ml-2.5 text-sm font-medium py-0"
          />
          {searchQuery.length > 0 ? (
            <Pressable hitSlop={8} onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.iconSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* 4. Filter Tabs Row: All Items | Lost Only | Found Only */}
      <View
        style={{ borderBottomColor: colors.borderSubtle }}
        className="px-5 pt-1 pb-3 border-b"
      >
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
          className="flex-row p-1 rounded-xl border"
        >
          <Pressable
            onPress={() => setActiveType('all')}
            style={{
              backgroundColor: activeType === 'all' ? colors.active : 'transparent',
            }}
            className="flex-1 py-2 rounded-lg items-center justify-center"
          >
            <Text
              style={{
                color: activeType === 'all' ? colors.activeText : colors.textSecondary,
              }}
              className="text-xs font-bold"
            >
              All Items
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveType('lost')}
            style={{
              backgroundColor: activeType === 'lost' ? colors.active : 'transparent',
            }}
            className="flex-1 py-2 rounded-lg items-center justify-center"
          >
            <Text
              style={{
                color: activeType === 'lost' ? colors.activeText : colors.textSecondary,
              }}
              className="text-xs font-bold"
            >
              Lost Only
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveType('found')}
            style={{
              backgroundColor: activeType === 'found' ? colors.active : 'transparent',
            }}
            className="flex-1 py-2 rounded-lg items-center justify-center"
          >
            <Text
              style={{
                color: activeType === 'found' ? colors.activeText : colors.textSecondary,
              }}
              className="text-xs font-bold"
            >
              Found Only
            </Text>
          </Pressable>
        </View>
      </View>

      {/* 5. Main Feed List or Skeleton Loading */}
      {isLoading && !isRefreshing ? (
        <LostFoundListSkeleton />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 30 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.active}
            />
          }
          ListEmptyComponent={
            <View className="items-center justify-center py-20 px-6">
              <View
                style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                className="w-16 h-16 rounded-full items-center justify-center mb-4 border"
              >
                <Ionicons name="search-outline" size={28} color={colors.textSecondary} />
              </View>
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-bold text-center"
              >
                No Items Found
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs text-center mt-1.5 max-w-xs leading-relaxed"
              >
                No lost or found items matched your search. Tap below to report a new item.
              </Text>

              <Pressable
                onPress={() => {
                  if (!isAuthenticated) {
                    setIsAuthModalOpen(true);
                    return;
                  }
                  setIsPostModalOpen(true);
                }}
                style={{ backgroundColor: colors.active }}
                className="mt-5 px-5 py-2.5 rounded-xl flex-row items-center gap-1.5 active:opacity-90"
              >
                <Ionicons name="add" size={18} color={colors.activeText} />
                <Text style={{ color: colors.activeText }} className="font-bold text-xs">
                  Post an Item
                </Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => (
            <LostFoundCard
              item={item}
              isSaved={savedItemIds.includes(item.id)}
              onToggleSave={handleToggleSave}
              onPress={handleSelectItem}
            />
          )}
        />
      )}

      {/* 6. Modals */}
      <ItemDetailModal
        item={selectedItem}
        visible={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setSelectedItem(null);
        }}
        isSaved={selectedItem ? savedItemIds.includes(selectedItem.id) : false}
        onToggleSave={handleToggleSave}
        onStatusChange={handleStatusChange}
        onDeleteItem={handleDeleteItem}
      />

      <PostItemModal
        visible={isPostModalOpen}
        onClose={() => setIsPostModalOpen(false)}
        onItemCreated={handleItemCreated}
      />

      <YourPostsModal
        visible={isYourPostsOpen}
        items={userPosts}
        onClose={() => setIsYourPostsOpen(false)}
        onSelectItem={handleSelectItem}
        onToggleSave={handleToggleSave}
        savedItemIds={savedItemIds}
      />

      <SavedItemsModal
        visible={isSavedModalOpen}
        items={items}
        onClose={() => setIsSavedModalOpen(false)}
        onSelectItem={handleSelectItem}
        onToggleSave={handleToggleSave}
        savedItemIds={savedItemIds}
      />

      <AuthModal
        visible={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        initialStep="login"
      />
    </SafeAreaView>
  );
}
