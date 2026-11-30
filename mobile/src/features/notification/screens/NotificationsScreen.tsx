import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Button, Card, SkeletonCircle, SkeletonText } from '@/components/common';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import {
  PublicProfileModal,
  useConnectionMutation,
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
  const { colors } = useTheme();
  const { isAuthenticated, user } = useAuth();
  const { unreadCount, markAsRead, markAllAsRead } = useNotifications();

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busyNotificationId, setBusyNotificationId] = useState<string | null>(null);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [selectedActorId, setSelectedActorId] = useState<string | null>(null);
  const [isProfileModalVisible, setIsProfileModalVisible] = useState(false);

  const isSignedIn = Boolean(isAuthenticated && user?.id);

  // Track active incoming invitations so inline Accept/Decline matches live DB state
  const incomingRequestsQuery = useConnectionRequestsList('incoming', {
    enabled: isSignedIn,
  });
  const pendingRequesterIds = useMemo(() => {
    const ids = new Set<string>();
    (incomingRequestsQuery.data?.items ?? []).forEach((item) => {
      if (item.user_id) ids.add(item.user_id);
    });
    return ids;
  }, [incomingRequestsQuery.data?.items]);
  const pendingInvitationsCount = incomingRequestsQuery.data?.total_count ?? 0;

  const connectionMutation = useConnectionMutation();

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
    } else if (item.type === 'connection_request') {
      router.push('/connections?tab=invitations' as any);
    }
  };

  const handleInlineAccept = async (item: NotificationItem) => {
    const actorId = item.actor_id || item.actor?.id;
    if (!actorId || busyNotificationId) return;
    setBusyNotificationId(item.id);
    try {
      await connectionMutation.mutateAsync({
        action: 'accept',
        targetUserId: actorId,
      });
      if (!item.is_read) {
        await markAsRead(item.id).catch(() => {});
      }
    } catch (err: any) {
      Alert.alert(
        'Cannot Accept',
        err?.message || 'This connection invitation is no longer active.'
      );
    } finally {
      setBusyNotificationId(null);
    }
  };

  const handleInlineDecline = async (item: NotificationItem) => {
    const actorId = item.actor_id || item.actor?.id;
    if (!actorId || busyNotificationId) return;
    setBusyNotificationId(item.id);
    try {
      await connectionMutation.mutateAsync({
        action: 'decline',
        targetUserId: actorId,
      });
    } catch (err: any) {
      Alert.alert('Cannot Decline', err?.message || 'Please try again.');
    } finally {
      setBusyNotificationId(null);
    }
  };

  const renderHeaderSection = () => (
    <View className="px-4 pt-3 pb-2">
      {/* Connections List Button -> opens all pending invitations */}
      <Pressable
        onPress={() => router.push('/connections?tab=invitations' as any)}
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
        }}
        className="flex-row items-center justify-between p-3.5 rounded-2xl border mb-3 active:opacity-80"
        accessibilityRole="button"
        accessibilityLabel="Connections List, view all invitations"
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
            <Text
              numberOfLines={1}
              style={{ color: colors.textSecondary }}
              className="text-xs mt-0.5"
            >
              {pendingInvitationsCount > 0
                ? `${pendingInvitationsCount} pending invitation${pendingInvitationsCount === 1 ? '' : 's'} waiting`
                : 'View all invitations and connections'}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center">
          {pendingInvitationsCount > 0 && (
            <View
              style={{ backgroundColor: colors.unread }}
              className="px-2 py-0.5 rounded-full min-w-[22px] items-center justify-center mr-2"
            >
              <Text className="text-[11px] font-bold text-white">
                {pendingInvitationsCount > 99 ? '99+' : pendingInvitationsCount}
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
    const actorId = item.actor_id || item.actor?.id;
    const canActOnInvite =
      item.type === 'connection_request' &&
      Boolean(actorId && pendingRequesterIds.has(actorId));
    const isBusy = busyNotificationId === item.id;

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
                backgroundColor:
                  item.type === 'connection_accepted' ? '#10B981' : colors.active,
                borderColor: colors.background,
              }}
              className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full border-2 items-center justify-center"
            >
              <Ionicons
                name={
                  item.type === 'connection_accepted'
                    ? 'people'
                    : item.type === 'connection_request'
                    ? 'person-add'
                    : 'notifications'
                }
                size={10}
                color="#FFFFFF"
              />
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

            {canActOnInvite && (
              <View className="flex-row items-center gap-2 mt-2.5">
                <Pressable
                  onPress={() => handleInlineAccept(item)}
                  disabled={isBusy}
                  style={{ backgroundColor: colors.active }}
                  className="px-4 py-1.5 rounded-full min-w-[76px] items-center active:opacity-80"
                  accessibilityRole="button"
                  accessibilityLabel={`Accept invitation from ${actorName}`}
                >
                  {isBusy ? (
                    <ActivityIndicator size="small" color={colors.activeText} />
                  ) : (
                    <Text style={{ color: colors.activeText }} className="text-xs font-bold">
                      Accept
                    </Text>
                  )}
                </Pressable>
                <Pressable
                  onPress={() => handleInlineDecline(item)}
                  disabled={isBusy}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                  className="px-4 py-1.5 rounded-full border active:opacity-75"
                  accessibilityRole="button"
                  accessibilityLabel={`Decline invitation from ${actorName}`}
                >
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold">
                    Decline
                  </Text>
                </Pressable>
              </View>
            )}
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
      {/* Top Bar */}
      <View
        style={{ borderColor: colors.borderSubtle }}
        className="flex-row items-center justify-between px-4 h-14 border-b"
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          className="w-10 h-10 items-center justify-center rounded-full active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={23} color={colors.iconPrimary} />
        </Pressable>

        <Text
          style={{ color: colors.textPrimary }}
          className="text-lg font-extrabold tracking-tight"
        >
          Notifications
        </Text>

        {isSignedIn && unreadCount > 0 ? (
          <Pressable
            onPress={() => void markAllAsRead()}
            className="px-2 py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Mark all notifications read"
          >
            <Text style={{ color: colors.textPrimary }} className="text-xs font-bold">
              Read all
            </Text>
          </Pressable>
        ) : (
          <View className="w-12" />
        )}
      </View>

      {!isSignedIn ? (
        <View className="flex-1 items-center justify-center p-6">
          <Card className="items-center py-8 px-6 w-full">
            <Ionicons name="notifications-outline" size={36} color={colors.iconPrimary} />
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold mt-3 mb-1.5">
              Sign In for Notifications
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs text-center mb-5">
              Stay updated on connection invitations, acceptances, and campus activity.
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
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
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
                {unreadOnly
                  ? 'All of your notifications have been read.'
                  : 'New connection requests and updates will appear here in real time.'}
              </Text>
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
