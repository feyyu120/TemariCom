import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { ScreenContainer, Skeleton } from '@/components/common';
import { useInAppToast } from '@/context/InAppToastContext';
import { useTheme } from '@/theme';
import {
  MarketplaceItem,
} from '../types';
import {
  useDeleteMarketplaceItem,
  useMarketplaceItems,
  useUpdateMarketplaceItem,
} from '../hooks/useMarketplaceQuery';
import { MarketplaceCard } from '../components/MarketplaceCard';
import { MarketplaceItemDetailModal } from '../components/MarketplaceItemDetailModal';
import { CreateMarketplaceItemModal } from '../components/CreateMarketplaceItemModal';

function MarketplaceGridSkeleton() {
  const { colors } = useTheme();
  return (
    <View className="px-4 pt-3 flex-row flex-wrap justify-between gap-y-3">
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <View
          key={idx}
          style={{
            width: '48.5%',
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
          className="rounded-2xl border overflow-hidden"
        >
          <Skeleton width="100%" height={156} borderRadius={0} />
          <View className="p-3 gap-2">
            <Skeleton width="55%" height={16} borderRadius={6} />
            <Skeleton width="90%" height={14} borderRadius={6} />
            <Skeleton width="70%" height={12} borderRadius={6} />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function MarketplaceScreen() {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();
  const { showSystemToast } = useInAppToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [menuVisible, setMenuVisible] = useState(false);

  const [selectedItem, setSelectedItem] = useState<MarketplaceItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);

  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [chatModalVisible, setChatModalVisible] = useState(false);
  const [isOpeningDM, setIsOpeningDM] = useState(false);

  const currentUserId = user?.id;

  // Debounce search text cleanly before querying backend
  useEffect(() => {
    const trimmed = searchQuery.trim();
    const timer = setTimeout(
      () => {
        setDebouncedSearch(trimmed);
      },
      trimmed ? 300 : 0
    );
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const {
    data: items = [],
    isLoading,
    isFetching,
    isRefetching,
    isError,
    refetch,
  } = useMarketplaceItems({
    search: debouncedSearch || undefined,
    limit: 40,
  });

  const updateMutation = useUpdateMarketplaceItem();
  const deleteMutation = useDeleteMarketplaceItem();

  const handleOpenCreate = useCallback(() => {
    setMenuVisible(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!isAuthenticated) {
      setAuthModalVisible(true);
      return;
    }
    setCreateModalVisible(true);
  }, [isAuthenticated]);

  const handleCardPress = useCallback((item: MarketplaceItem) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedItem(item);
    setDetailModalVisible(true);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setDetailModalVisible(false);
    setSelectedItem(null);
  }, []);

  const handleItemCreated = useCallback(
    (created: MarketplaceItem) => {
      showSystemToast({
        title: 'Listing Posted',
        message: `"${created.title}" is now visible in Marketplace.`,
      });
    },
    [showSystemToast]
  );

  const handleMessageSeller = useCallback(
    async (item: MarketplaceItem) => {
      if (isOpeningDM) return;

      if (!isAuthenticated) {
        setDetailModalVisible(false);
        setAuthModalVisible(true);
        return;
      }

      if (currentUserId && item.user_id === currentUserId) {
        showSystemToast({
          title: 'Your Listing',
          message: 'You are the seller of this listing.',
        });
        return;
      }

      setIsOpeningDM(true);
      try {
        const conversation = await chatApiService.createDirectConversation(item.user_id);
        setDetailModalVisible(false);
        setSelectedItem(null);
        setActiveConversation(conversation);
        setChatModalVisible(true);
      } catch (err: any) {
        showSystemToast({
          title: 'Could Not Start Chat',
          message: err?.message || 'Unable to message this seller right now.',
        });
      } finally {
        setIsOpeningDM(false);
      }
    },
    [isOpeningDM, isAuthenticated, currentUserId, showSystemToast]
  );

  const handleToggleSold = useCallback(
    async (item: MarketplaceItem) => {
      const nextStatus = item.status === 'sold' ? 'active' : 'sold';
      const updated = await updateMutation.mutateAsync({
        id: item.id,
        payload: { status: nextStatus },
      });

      if (nextStatus === 'sold') {
        setDetailModalVisible(false);
        setSelectedItem(null);
        showSystemToast({
          title: 'Marked as Sold',
          message: `"${item.title}" has been removed from active listings.`,
        });
      } else {
        setSelectedItem(updated);
        showSystemToast({
          title: 'Listing Restored',
          message: `"${item.title}" is now active.`,
        });
      }
    },
    [updateMutation, showSystemToast]
  );

  const handleDeleteItem = useCallback(
    async (item: MarketplaceItem) => {
      await deleteMutation.mutateAsync(item.id);
      setDetailModalVisible(false);
      setSelectedItem(null);
      showSystemToast({
        title: 'Listing Deleted',
        message: `"${item.title}" was deleted.`,
      });
    },
    [deleteMutation, showSystemToast]
  );

  const renderItem = useCallback(
    ({ item }: { item: MarketplaceItem }) => (
      <View style={{ width: '48.5%' }}>
        <MarketplaceCard item={item} onPress={handleCardPress} />
      </View>
    ),
    [handleCardPress]
  );

  return (
    <ScreenContainer activeItem="Marketplace">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* Top Header */}
        <View
          style={{
            backgroundColor: colors.background,
            borderBottomColor: colors.borderSubtle,
          }}
          className="px-4 py-3 border-b flex-row items-center justify-between"
        >
          <Text
            style={{ color: colors.textPrimary }}
            className="text-2xl font-bold tracking-tight"
          >
            Marketplace
          </Text>

          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setMenuVisible(true);
            }}
            hitSlop={10}
            accessibilityLabel="Marketplace menu"
            style={{ backgroundColor: colors.surface }}
            className="w-10 h-10 rounded-full items-center justify-center active:opacity-80"
          >
            <Ionicons
              name="ellipsis-vertical"
              size={20}
              color={colors.iconPrimary}
            />
          </Pressable>
        </View>

        {/* Search Bar */}
        <View
          style={{ backgroundColor: colors.background }}
          className="px-4 pt-3 pb-2"
        >
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="h-12 px-3.5 rounded-full border flex-row items-center"
          >
            <Ionicons
              name="search"
              size={18}
              color={colors.iconSecondary}
              style={{ marginRight: 8 }}
            />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search products or campus location..."
              placeholderTextColor={colors.textTertiary}
              style={{ color: colors.textPrimary }}
              className="flex-1 text-base"
              returnKeyType="search"
            />
            {isFetching && debouncedSearch ? (
              <ActivityIndicator
                size="small"
                color={colors.textSecondary}
                style={{ marginRight: 6 }}
              />
            ) : null}
            {searchQuery.length > 0 ? (
              <Pressable hitSlop={8} onPress={() => setSearchQuery('')}>
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={colors.iconSecondary}
                />
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Listings Content */}
        {isLoading && items.length === 0 ? (
          <MarketplaceGridSkeleton />
        ) : isError && items.length === 0 ? (
          <View className="flex-1 items-center justify-center px-6">
            <View
              style={{ backgroundColor: colors.surface }}
              className="w-16 h-16 rounded-full items-center justify-center mb-4"
            >
              <Ionicons
                name="cloud-offline-outline"
                size={30}
                color={colors.textSecondary}
              />
            </View>
            <Text
              style={{ color: colors.textPrimary }}
              className="text-lg font-bold text-center"
            >
              Unable to load listings
            </Text>
            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm text-center mt-1 mb-5"
            >
              Check your connection and try refreshing Marketplace.
            </Text>
            <Pressable
              onPress={() => refetch()}
              style={{ backgroundColor: colors.active }}
              className="px-6 py-3 rounded-full active:opacity-90"
            >
              <Text
                style={{ color: colors.activeText }}
                className="text-sm font-bold"
              >
                Retry
              </Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            numColumns={2}
            columnWrapperStyle={{ justifyContent: 'space-between' }}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 8,
              paddingBottom: 112,
              gap: 12,
              flexGrow: items.length === 0 ? 1 : 0,
            }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={() => {
                  void refetch();
                }}
                tintColor={colors.textPrimary}
              />
            }
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center px-6 py-16">
                <View
                  style={{ backgroundColor: colors.surface }}
                  className="w-20 h-20 rounded-full items-center justify-center mb-4"
                >
                  <Ionicons
                    name="storefront-outline"
                    size={36}
                    color={colors.textSecondary}
                  />
                </View>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-lg font-bold text-center"
                >
                  {debouncedSearch
                    ? 'No matching listings'
                    : 'No items listed yet'}
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-sm text-center mt-1.5 mb-5"
                >
                  {debouncedSearch
                    ? 'Try a different product name or pickup location.'
                    : 'Be the first to sell books, electronics, or essentials on campus.'}
                </Text>
                {debouncedSearch ? (
                  <Pressable
                    onPress={() => setSearchQuery('')}
                    style={{
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    }}
                    className="px-5 py-2.5 rounded-full border active:opacity-80"
                  >
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-sm font-bold"
                    >
                      Clear Search
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={handleOpenCreate}
                    style={{ backgroundColor: colors.active }}
                    className="px-6 py-3 rounded-full active:opacity-90"
                  >
                    <Text
                      style={{ color: colors.activeText }}
                      className="text-sm font-bold"
                    >
                      Sell an Item
                    </Text>
                  </Pressable>
                )}
              </View>
            }
          />
        )}

        {/* Fixed Sell Floating Action Button (bottom: 40) */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={handleOpenCreate}
          accessibilityLabel="Sell an item"
          style={[
            {
              position: 'absolute',
              bottom: 40,
              right: 20,
              backgroundColor: colors.active,
            },
            shadows.card,
          ]}
          className="px-5 py-3.5 rounded-full flex-row items-center gap-1.5"
        >
          <Ionicons name="add" size={20} color={colors.activeText} />
          <Text
            style={{ color: colors.activeText }}
            className="font-bold text-sm"
          >
            Sell
          </Text>
        </TouchableOpacity>

        {/* 3-Dot Overflow Menu Modal */}
        <Modal
          visible={menuVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setMenuVisible(false)}
        >
          <Pressable
            className="flex-1 bg-black/40"
            onPress={() => setMenuVisible(false)}
          >
            <View
              style={{
                top: insets.top + 56,
                right: 16,
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="absolute w-52 rounded-2xl border overflow-hidden shadow-lg"
            >
              <Pressable
                onPress={handleOpenCreate}
                style={{ borderBottomColor: colors.borderSubtle }}
                className="px-4 py-3.5 border-b flex-row items-center gap-3 active:opacity-80"
              >
                <Ionicons
                  name="add-circle-outline"
                  size={20}
                  color={colors.textPrimary}
                />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold"
                >
                  Sell an Item
                </Text>
              </Pressable>

              {searchQuery.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setSearchQuery('');
                    setMenuVisible(false);
                  }}
                  style={{ borderBottomColor: colors.borderSubtle }}
                  className="px-4 py-3.5 border-b flex-row items-center gap-3 active:opacity-80"
                >
                  <Ionicons
                    name="refresh-outline"
                    size={20}
                    color={colors.textPrimary}
                  />
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-semibold"
                  >
                    Reset Search
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => {
                  setMenuVisible(false);
                  refetch();
                }}
                className="px-4 py-3.5 flex-row items-center gap-3 active:opacity-80"
              >
                <Ionicons
                  name="sync-outline"
                  size={20}
                  color={colors.textPrimary}
                />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold"
                >
                  Refresh Feed
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Modal>

        {/* Product Detail Modal */}
        <MarketplaceItemDetailModal
          item={selectedItem}
          visible={detailModalVisible}
          onClose={handleCloseDetail}
          currentUserId={user?.id}
          onMessageSeller={handleMessageSeller}
          onToggleSold={handleToggleSold}
          onDeleteItem={handleDeleteItem}
        />

        {/* Create Listing Modal */}
        <CreateMarketplaceItemModal
          visible={createModalVisible}
          onClose={() => setCreateModalVisible(false)}
          onItemCreated={handleItemCreated}
        />

        {/* Direct Chat Modal for DM Seller */}
        <DirectChatModal
          isVisible={chatModalVisible}
          conversation={activeConversation}
          onClose={() => {
            setChatModalVisible(false);
            setActiveConversation(null);
          }}
        />

        {/* Auth Modal when guest taps Sell or DM Seller */}
        <AuthModal
          visible={authModalVisible}
          onClose={() => setAuthModalVisible(false)}
          initialStep="login"
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}
