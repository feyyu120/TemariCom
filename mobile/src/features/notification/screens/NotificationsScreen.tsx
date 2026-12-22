import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Button, Card, SkeletonCircle, SkeletonText } from '@/components/common';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import {
  PublicProfileModal,
  useConnectionRequestsList,
} from '@/features/profiles';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';
import { useTheme } from '@/theme';
import {
  notificationQueryKeys,
  useNotifications,
} from '../context/NotificationContext';
import { notificationApiService } from '../services/notificationApiService';
import { NotificationItem } from '../types';

function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(isoDate).toLocaleDateString();
}

export default function NotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const { colors, isDark, shadows } = useTheme();
  const { isAuthenticated, user } = useAuth();
  const { unreadCount, markAsRead, markAllAsRead } = useNotifications();

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [selectedActorId, setSelectedActorId] = useState<string | null>(null);
  const [isProfileModalVisible, setIsProfileModalVisible] = useState(false);

  const isSignedIn = Boolean(isAuthenticated && user?.id);

  // Connection requests are managed from the Connections List, not the notification feed.
  const incomingRequestsQuery = useConnectionRequestsList('incoming', {
    enabled: isSignedIn,
  });
  const pendingRequestsCount = incomingRequestsQuery.data?.total_count ?? 0;

  const notificationsQuery = useInfiniteQuery({
    queryKey: notificationQueryKeys.list(unreadOnly),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const res = await notificationApiService.listNotifications({
        limit: 25,
        cursor: pageParam,
        unreadOnly,
      });
      if (!pageParam) {
        queryClient.setQueryData<number>(
          notificationQueryKeys.unreadCount(),
          res.unread_count
        );
      }
      return res;
    },
    getNextPageParam: (lastPage) =>
      lastPage.has_more && lastPage.next_cursor ? lastPage.next_cursor : undefined,
    enabled: isSignedIn,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const notifications = useMemo(() => {
    const seen = new Set<string>();
    const list: NotificationItem[] = [];
    (notificationsQuery.data?.pages ?? []).forEach((page) => {
      page.notifications.forEach((n) => {
        if (n.type === 'connection_request' || n.type === 'connection_accepted') return;
        if (!seen.has(n.id)) {
          seen.add(n.id);
          list.push(n);
        }
      });
    });
    return list;
  }, [notificationsQuery.data?.pages]);

  const handleRefresh = useCallback(() => {
    if (notificationsQuery.isRefetching || incomingRequestsQuery.isRefetching) {
      return;
    }
    void Promise.all([
      notificationsQuery.refetch(),
      incomingRequestsQuery.refetch(),
    ]);
  }, [notificationsQuery, incomingRequestsQuery]);

  const handleOpenNotification = async (item: NotificationItem) => {
    if (!item.is_read) {
      void markAsRead(item.id).catch(() => {});
    }
    if (item.actor_id && item.actor_id !== user?.id) {
      setSelectedActorId(item.actor_id);
      setIsProfileModalVisible(true);
    }
  };

  const handleMarkAllAsRead = async () => {
    setIsMenuOpen(false);
    try {
      await markAllAsRead();
    } catch (error) {
      Alert.alert(
        'Unable to Mark Notifications Read',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  };

  const renderHeaderSection = () => (
    <View className="px-4 pt-3 pb-2">
      {/* Connections List Button opens the received-requests tab */}
      <Pressable
        onPress={() => router.push('/connections?tab=received' as any)}
        style={[shadows.card, { backgroundColor: colors.surface }]}
        className="flex-row items-center justify-between p-3.5 rounded-2xl mb-3 active:opacity-80"
        accessibilityRole="button"
        accessibilityLabel={`Connections List, ${pendingRequestsCount} pending request${pendingRequestsCount === 1 ? '' : 's'}`}
      >
        <View className="flex-row items-center flex-1 mr-2">
          <View
            style={{ backgroundColor: colors.active }}
            className="w-10 h-10 rounded-full items-center justify-center mr-3"
          >
            <Ionicons name="people" size={20} color={colors.activeText} />
          </View>
          <View className="flex-1">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-bold"
            >
              Connections List
            </Text>
          </View>
        </View>

        <View className="flex-row items-center">
          {pendingRequestsCount > 0 && (
            <View
              style={{ backgroundColor: colors.unread }}
              className="px-2 py-0.5 rounded-full min-w-[22px] items-center justify-center mr-2"
            >
              <Text className="text-[11px] font-bold text-white">
                {pendingRequestsCount > 99 ? '99+' : pendingRequestsCount}
              </Text>
            </View>
          )}
          <Ionicons name="chevron-forward" size={18} color={colors.iconSecondary} />
        </View>
      </Pressable>

      {/* Filter Pills: All | Unread */}
      <View className="flex-row items-center gap-2 mb-1">
        {[
          { key: false, label: 'All' },
          { key: true, label: unreadCount > 0 ? `Unread (${unreadCount})` : 'Unread' },
        ].map((pill) => {
          const selected = unreadOnly === pill.key;
          return (
            <Pressable
              key={String(pill.key)}
              onPress={() => setUnreadOnly(pill.key)}
              style={{
                backgroundColor: selected ? colors.active : colors.surface,
                borderColor: selected ? colors.active : colors.border,
              }}
              className="px-3.5 py-1.5 rounded-full border"
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text
                style={{
                  color: selected ? colors.activeText : colors.textSecondary,
                }}
                className="text-xs font-semibold"
              >
                {pill.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const renderItem = ({ item }: { item: NotificationItem }) => {
    const actorAvatar = resolveAvatarUrl(
      item.actor?.avatar_url || item.actor?.avatar_key
    );
    const actorName =
      item.actor?.full_name?.trim() ||
      (item.actor?.username ? `@${item.actor.username}` : 'TemariCom');
    const actorInitial = actorName.replace(/^@/, '').charAt(0).toUpperCase() || 'T';

    return (
      <Pressable
        onPress={() => handleOpenNotification(item)}
        style={{
          backgroundColor: item.is_read ? colors.surface : colors.surfaceElevated,
          borderColor: item.is_read ? colors.borderSubtle : colors.border,
        }}
        className="mx-4 mb-2.5 p-3.5 rounded-2xl border active:opacity-85"
      >
        <View className="flex-row items-start">
          {/* Avatar + type badge */}
          <View className="relative mr-3">
            {actorAvatar ? (
              <Image
                source={{ uri: actorAvatar }}
                style={{ width: 44, height: 44, borderRadius: 22 }}
                contentFit="cover"
                transition={150}
              />
            ) : (
              <View
                style={{ backgroundColor: colors.active }}
                className="w-11 h-11 rounded-full items-center justify-center"
              >
                <Text style={{ color: colors.activeText }} className="text-sm font-bold">
                  {actorInitial}
                </Text>
              </View>
            )}
            <View
              style={{
                backgroundColor: colors.active,
                borderColor: colors.background,
              }}
              className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full border-2 items-center justify-center"
            >
              <Ionicons name="notifications" size={10} color="#FFFFFF" />
            </View>
          </View>

          {/* Content */}
          <View className="flex-1 mr-2">
            <View className="flex-row items-center justify-between">
              <Text
                numberOfLines={1}
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold flex-1 mr-2"
              >
                {item.title}
              </Text>
              <Text style={{ color: colors.textTertiary }} className="text-[11px]">
                {formatRelativeTime(item.created_at)}
              </Text>
            </View>

            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs leading-relaxed mt-0.5"
            >
              {item.body}
            </Text>

          </View>

          {/* Unread Dot */}
          {!item.is_read && (
            <View
              style={{ backgroundColor: colors.unread }}
              className="w-2.5 h-2.5 rounded-full mt-1.5"
            />
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ backgroundColor: colors.background }}
      className="flex-1"
    >
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-xl font-bold tracking-tight"
        >
          Notifications
        </Text>

        <Pressable
          onPress={() => setIsMenuOpen(true)}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          className="w-10 h-10 rounded-full items-center justify-center active:bg-gray-100 dark:active:bg-[#1F2228]"
          accessibilityRole="button"
          accessibilityLabel="Notifications menu"
        >
          <Ionicons
            name="ellipsis-vertical"
            size={22}
            color={isDark ? '#F2F3F5' : '#17191D'}
          />
        </Pressable>
      </View>

      <Modal
        visible={isMenuOpen}
        transparent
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
              width: 210,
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
            <Pressable
              onPress={() => void handleMarkAllAsRead()}
              disabled={!isSignedIn || unreadCount === 0}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(0,0,0,0.05)'
                    : 'transparent',
                  opacity: !isSignedIn || unreadCount === 0 ? 0.5 : 1,
                },
              ]}
              className="flex-row items-center px-4 py-3"
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
            >
              <Ionicons name="checkmark-done-outline" size={19} color={colors.iconPrimary} />
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-medium ml-3"
              >
                Mark all as read
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {!isSignedIn ? (
        <View className="flex-1 items-center justify-center p-6">
          <Card className="items-center py-8 px-6 w-full">
            <Ionicons name="notifications-outline" size={36} color={colors.iconPrimary} />
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold mt-3 mb-1.5">
              Sign In for Notifications
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs text-center mb-5">
              Stay updated on campus activity. Manage connection activity in Connections List.
            </Text>
            <Button
              title="Sign In / Register"
              variant="primary"
              className="w-full"
              onPress={() => setAuthModalVisible(true)}
            />
          </Card>
        </View>
      ) : notificationsQuery.isLoading && notifications.length === 0 ? (
        <View className="flex-1">
          {renderHeaderSection()}
          <View className="px-4 pt-2">
            {[0, 1, 2, 3].map((idx) => (
              <View
                key={`notif-skel-${idx}`}
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="mb-2.5 p-3.5 rounded-2xl border flex-row items-center"
              >
                <SkeletonCircle size={44} />
                <View className="flex-1 ml-3">
                  <SkeletonText width="55%" height={13} />
                  <SkeletonText width="82%" height={11} className="mt-1.5" />
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : notificationsQuery.isError ? (
        <View className="flex-1">
          {renderHeaderSection()}
          <View className="flex-1 items-center justify-center px-8">
            <Ionicons name="cloud-offline-outline" size={38} color={colors.iconSecondary} />
            <Text style={{ color: colors.textPrimary }} className="text-base font-bold mt-3">
              Unable to Load Notifications
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs text-center mt-1 mb-4">
              Pull down or tap Retry to refresh.
            </Text>
            <Button title="Retry" variant="primary" size="sm" onPress={handleRefresh} />
          </View>
        </View>
      ) : (
        <FlatList
          data={notifications}
          extraData={isDark}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={5}
          ListHeaderComponent={renderHeaderSection}
          contentContainerStyle={{ paddingBottom: 32, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={notificationsQuery.isRefetching}
              onRefresh={handleRefresh}
              tintColor={colors.textPrimary}
            />
          }
          onEndReached={() => {
            if (
              notificationsQuery.hasNextPage &&
              !notificationsQuery.isFetchingNextPage
            ) {
              void notificationsQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.35}
          ListFooterComponent={
            notificationsQuery.isFetchingNextPage ? (
              <View className="py-4 items-center">
                <ActivityIndicator size="small" color={colors.textPrimary} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-8 py-14">
              <View
                style={{ backgroundColor: colors.surfaceElevated }}
                className="w-14 h-14 rounded-full items-center justify-center mb-3"
              >
                <Ionicons
                  name="notifications-off-outline"
                  size={26}
                  color={colors.iconSecondary}
                />
              </View>
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold text-center mb-1"
              >
                {unreadOnly ? 'No unread notifications' : 'All caught up'}
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs text-center leading-relaxed"
              >
                {notificationsQuery.hasNextPage
                  ? 'Connection requests are managed in Connections List. Load older notifications to check for other updates.'
                  : unreadOnly
                  ? 'All of your other notifications have been read.'
                  : 'New notifications will appear here in real time. Connection activity is in Connections List.'}
              </Text>
              {notificationsQuery.hasNextPage && (
                <Button
                  title="Load older notifications"
                  variant="primary"
                  size="sm"
                  loading={notificationsQuery.isFetchingNextPage}
                  onPress={() => void notificationsQuery.fetchNextPage()}
                  className="mt-4"
                />
              )}
            </View>
          }
        />
      )}

      <PublicProfileModal
        visible={isProfileModalVisible}
        userId={selectedActorId}
        onClose={() => {
          setIsProfileModalVisible(false);
          setSelectedActorId(null);
        }}
      />

      <AuthModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
      />
    </SafeAreaView>
  );
}
