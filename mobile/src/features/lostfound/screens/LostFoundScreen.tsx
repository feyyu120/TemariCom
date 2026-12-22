import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Keyboard,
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
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/features/auth/context/AuthContext';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { Conversation, DirectChatModal, chatApiService } from '@/features/chat';
import { LostFoundListSkeleton, ScreenContainer } from '@/components/common';
import {
  ItemFilterQuery,
  LostFoundItem,
  LostFoundType,
} from '@/features/lostfound/types';
import { LostFoundCard } from '@/features/lostfound/components/LostFoundCard';
import { ItemDetailModal } from '@/features/lostfound/components/ItemDetailModal';
import { PostItemModal } from '@/features/lostfound/components/PostItemModal';
import { SavedItemsModal } from '@/features/lostfound/components/SavedItemsModal';
import { YourPostsModal } from '@/features/lostfound/components/YourPostsModal';
import {
  useDeleteLostFoundItem,
  useLostFoundItems,
  useSavedLostFound,
  useUpdateLostFoundItem,
} from '@/features/lostfound/hooks/useLostFoundQuery';
import { useTheme } from '@/theme';

const FILTER_OPTIONS: { key: 'all' | LostFoundType; label: string }[] = [
  { key: 'all', label: 'All Items' },
  { key: 'lost', label: 'Lost Only' },
  { key: 'found', label: 'Found Only' },
];

export default function LostFoundScreen() {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();

  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [activeType, setActiveType] = useState<'all' | LostFoundType>('all');
  const searchInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const filter = useMemo<ItemFilterQuery>(
    () => ({
      type: activeType === 'all' ? undefined : activeType,
      search: searchQuery.trim() || undefined,
      limit: 50,
    }),
    [activeType, searchQuery]
  );

  const {
    items,
    isLoading,
    isRefetching,
    refetch,
  } = useLostFoundItems(filter);

  const { savedItemIds, toggleSave } = useSavedLostFound();
  const updateMutation = useUpdateLostFoundItem();
  const deleteMutation = useDeleteLostFoundItem();

  // Menu Dropdown State
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Modals State
  const [selectedItem, setSelectedItem] = useState<LostFoundItem | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [isYourPostsOpen, setIsYourPostsOpen] = useState(false);
  const [isSavedModalOpen, setIsSavedModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [chatConversation, setChatConversation] = useState<Conversation | null>(null);
  const [isChatModalVisible, setIsChatModalVisible] = useState(false);

  const handleRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleOpenPostModal = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setIsPostModalOpen(true);
  }, [isAuthenticated]);

  const handleOpenSearch = useCallback(() => {
    setIsSearchOpen(true);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
  }, []);

  const handleCloseSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearchQuery('');
    setIsSearchOpen(false);
  }, []);

  const handleToggleSave = useCallback(
    async (item: LostFoundItem) => {
      await toggleSave(item.id);
    },
    [toggleSave]
  );

  // Open item detail
  const handleSelectItem = useCallback((item: LostFoundItem) => {
    setSelectedItem(item);
    setIsDetailModalOpen(true);
  }, []);

  // Handle status update
  const handleStatusChange = useCallback(
    async (itemId: string, newStatus: 'active' | 'resolved' | 'closed') => {
      const updated = await updateMutation.mutateAsync({
        id: itemId,
        payload: { status: newStatus },
      });
      if (selectedItem?.id === itemId) {
        setSelectedItem(updated);
      }
    },
    [updateMutation, selectedItem?.id]
  );

  // Handle delete item
  const handleDeleteItem = useCallback(
    async (itemId: string) => {
      await deleteMutation.mutateAsync(itemId);
      if (selectedItem?.id === itemId) {
        setIsDetailModalOpen(false);
        setSelectedItem(null);
      }
    },
    [deleteMutation, selectedItem?.id]
  );

  // Newly created item callback
  const handleItemCreated = useCallback((_newItem: LostFoundItem) => {
    // TanStack Query cache is automatically updated/invalidated
  }, []);

  const handleOpenChatWithReporter = useCallback(
    (reporter: { id: string; username?: string; full_name?: string; avatar_url?: string }) => {
      if (!isAuthenticated) {
        setIsAuthModalOpen(true);
        return;
      }

      setIsDetailModalOpen(false);

      // Instant optimistic conversation (0ms delay)
      const optimisticConv: Conversation = {
        id: `pending-${reporter.id}`,
        type: 'direct',
        title: reporter.full_name || reporter.username || 'Reporter',
        avatar_url: reporter.avatar_url || '',
        last_message_preview: '',
        unread_count: 0,
        is_muted: false,
        is_pinned: false,
        peer: {
          id: reporter.id,
          username: reporter.username || 'student',
          full_name: reporter.full_name || 'Campus Student',
          avatar_url: reporter.avatar_url || '',
        },
      };

      setChatConversation(optimisticConv);
      setIsChatModalVisible(true);

      // Concurrently in background resolve real conversation ID from server
      chatApiService
        .createDirectConversation(reporter.id)
        .then((realConv) => {
          if (realConv) {
            setChatConversation((current) => {
              if (
                current &&
                (current.id === `pending-${reporter.id}` || current.peer?.id === reporter.id)
              ) {
                return { ...realConv, unread_count: 0 };
              }
              return current;
            });
          }
        })
        .catch((err) => {
          if (__DEV__) console.warn('[LostFoundScreen] createDirectConversation failed:', err);
        });
    },
    [isAuthenticated]
  );

  // Authenticated user's posts
  const userPosts = useMemo(() => {
    if (!user?.id) return [];
    return items.filter((i) => i.user_id === user.id);
  }, [items, user]);

  return (
    <ScreenContainer activeItem="Lost Item">
      <SafeAreaView
        style={{ backgroundColor: colors.background }}
        className="flex-1"
        edges={['top']}
      >
      {/* 1. Top Header */}
      <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
        <Text className="text-xl font-bold tracking-tight text-textPrimary-light dark:text-textPrimary">
          Lost Item
        </Text>

        {/* Header Actions: Search Icon (when collapsed) + Three-Dot Menu */}
        <View className="flex-row items-center gap-1">
          {!isSearchOpen ? (
            <TouchableOpacity
              onPress={handleOpenSearch}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 8 }}
              activeOpacity={0.7}
              className="w-10 h-10 rounded-full items-center justify-center active:opacity-60"
              accessibilityRole="button"
              accessibilityLabel="Search lost and found items"
            >
              <Ionicons
                name="search-outline"
                size={22}
                color={colors.iconPrimary}
              />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={() => setIsMenuOpen(true)}
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }}
            activeOpacity={0.7}
            className="w-10 h-10 rounded-full items-center justify-center active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel="Open options menu"
          >
            <Ionicons
              name="ellipsis-vertical"
              size={22}
              color={colors.iconPrimary}
            />
          </TouchableOpacity>
        </View>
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
                handleOpenPostModal();
              }}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed ? colors.active : 'transparent',
                },
              ]}
              className="flex-row items-center px-4 py-3"
            >
              <Ionicons name="add-circle-outline" size={19} color={colors.iconPrimary} />
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-medium ml-3"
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
                  backgroundColor: pressed ? colors.active : 'transparent',
                },
              ]}
              className="flex-row items-center justify-between px-4 py-3"
            >
              <View className="flex-row items-center">
                <Ionicons name="cube-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-medium ml-3"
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
                  backgroundColor: pressed ? colors.active : 'transparent',
                },
              ]}
              className="flex-row items-center justify-between px-4 py-3"
            >
              <View className="flex-row items-center">
                <Ionicons name="bookmark-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-medium ml-3"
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
                handleRefresh();
              }}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed ? colors.active : 'transparent',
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

      {/* 3. Collapsible Search Bar (shown when header search icon is clicked) */}
      {isSearchOpen ? (
        <View className="px-5 pt-2 pb-2.5">
          <View className="flex-row items-center gap-2.5">
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="flex-1 flex-row items-center px-3.5 py-2.5 rounded-2xl border"
            >
              <Ionicons name="search" size={18} color={colors.iconSecondary} />
              <TextInput
                ref={searchInputRef}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={() => handleRefresh()}
                placeholder="Search items"
                placeholderTextColor={colors.textTertiary}
                returnKeyType="search"
                autoFocus
                style={{ color: colors.textPrimary }}
                className="flex-1 ml-2.5 text-base font-medium py-0"
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  hitSlop={8}
                  onPress={() => setSearchQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search query"
                >
                  <Ionicons name="close-circle" size={18} color={colors.iconSecondary} />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              hitSlop={8}
              onPress={handleCloseSearch}
              className="py-1.5 px-1 active:opacity-60"
              accessibilityRole="button"
              accessibilityLabel="Close search"
            >
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm font-semibold"
              >
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* 4. Filter Options Capsule Row: All Items | Lost Only | Found Only */}
      <View className="w-full px-3 pt-2 pb-4">
        <View
          style={[
            shadows.card,
            {
              width: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              padding: 4,
              borderRadius: 9999,
              backgroundColor: colors.surface,
            },
          ]}
        >
          {FILTER_OPTIONS.map((option) => {
            const isSelected = activeType === option.key;

            return (
              <TouchableOpacity
                key={option.key}
                activeOpacity={0.7}
                onPress={() => setActiveType(option.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={option.label}
                style={{
                  flex: 1,
                  backgroundColor: isSelected ? colors.active : 'transparent',
                  borderRadius: 9999,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    color: isSelected ? colors.activeText : colors.textSecondary,
                  }}
                  className="text-sm font-semibold"
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 5. Main Feed List or Skeleton Loading */}
      {isLoading && !isRefetching ? (
        <LostFoundListSkeleton />
      ) : (
        <FlatList
          data={items}
          extraData={colors}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={6}
          maxToRenderPerBatch={4}
          windowSize={5}
          contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 112 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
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
                className="text-lg font-bold text-center"
              >
                No Items Found
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm text-center mt-1.5 max-w-xs leading-relaxed"
              >
                No lost or found items matched your search. Tap + Post to report an item.
              </Text>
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

      {/* Floating Action Button: + Post (Fixed bottom-right, matches Marketplace + Sell) */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={handleOpenPostModal}
        style={[
          {
            position: 'absolute',
            bottom: Math.max(insets.bottom, 16) + 40,
            right: 20,
            backgroundColor: colors.active,
          },
          shadows.card,
        ]}
        className="z-20 flex-row items-center px-5 py-3.5 rounded-full gap-1.5"
        accessibilityRole="button"
        accessibilityLabel="Post lost or found item"
      >
        <Ionicons name="add" size={20} color={colors.activeText} />
        <Text
          style={{ color: colors.activeText }}
          className="text-sm font-bold"
        >
          Post
        </Text>
      </TouchableOpacity>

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
        onOpenChat={handleOpenChatWithReporter}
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

      <DirectChatModal
        isVisible={isChatModalVisible}
        conversation={chatConversation}
        onClose={() => {
          setIsChatModalVisible(false);
          setChatConversation(null);
        }}
      />
    </SafeAreaView>
  </ScreenContainer>
  );
}

