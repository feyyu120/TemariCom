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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, SkeletonCircle, SkeletonText } from '@/components/common';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import { chatApiService, Conversation, DirectChatModal } from '@/features/chat';
import { useTheme } from '@/theme';
import { PublicProfileModal } from '../components/PublicProfileModal';
import {
  useConnectionMutation,
  useConnectionRequestsList,
  useConnectionsList,
  useMyProfile,
} from '../hooks/useProfile';
import { ConnectionUserItem } from '../types';
import { resolveAvatarUrl } from '../utils/avatarUrl';

type TopTab = 'received' | 'sent' | 'accepted';

function getInitialTab(tab?: string): TopTab {
  if (tab === 'sent') return 'sent';
  if (tab === 'accepted' || tab === 'connections') return 'accepted';
  return 'received';
}

function formatUserDisplayName(item: ConnectionUserItem): string {
  if (item.full_name && item.full_name.trim().length > 0) {
    return item.full_name.trim();
  }
  if (item.username && item.username.trim().length > 0) {
    return `@${item.username.trim()}`;
  }
  return 'Campus Student';
}

function formatUserSubtitle(item: ConnectionUserItem): string {
  const parts: string[] = [];
  if (item.institution_name?.trim()) parts.push(item.institution_name.trim());
  if (item.department_name?.trim()) parts.push(item.department_name.trim());
  if (parts.length > 0) return parts.join(' · ');
  if (item.username?.trim()) return `@${item.username.trim()}`;
  return 'TemariCom Student';
}

export default function ConnectionsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; userId?: string }>();
  const { colors, shadows } = useTheme();
  const { isAuthenticated, user } = useAuth();

  const viewingUserId =
    params.userId && params.userId !== user?.id ? params.userId : undefined;
  const isOwnList = !viewingUserId;

  const activeTab = getInitialTab(params.tab);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [authModalVisible, setAuthModalVisible] = useState(false);

  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [isProfileModalVisible, setIsProfileModalVisible] = useState(false);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [isChatVisible, setIsChatVisible] = useState(false);

  const myProfileQuery = useMyProfile();
  const connectionsQuery = useConnectionsList({
    userId: viewingUserId,
    enabled: !isOwnList || activeTab === 'accepted',
  });
  const incomingQuery = useConnectionRequestsList('incoming', {
    enabled: isOwnList && isAuthenticated && activeTab === 'received',
  });
  const outgoingQuery = useConnectionRequestsList('outgoing', {
    enabled: isOwnList && isAuthenticated && activeTab === 'sent',
  });

  const connectionMutation = useConnectionMutation();

  const currentTabIsRequests = isOwnList && activeTab !== 'accepted';
  const activeRequestQuery = activeTab === 'sent' ? outgoingQuery : incomingQuery;
  const items: ConnectionUserItem[] = useMemo(() => {
    const source = currentTabIsRequests
      ? activeRequestQuery.data?.items ?? []
      : connectionsQuery.data?.items ?? [];
    const seenUserIds = new Set<string>();
    return source.filter((item) => {
      if (!item.user_id || seenUserIds.has(item.user_id)) return false;
      seenUserIds.add(item.user_id);
      return true;
    });
  }, [
    activeRequestQuery.data?.items,
    connectionsQuery.data?.items,
    currentTabIsRequests,
  ]);

  const isLoading = currentTabIsRequests
    ? activeRequestQuery.isLoading
    : connectionsQuery.isLoading;

  const isRefreshing = currentTabIsRequests
    ? activeRequestQuery.isRefetching
    : connectionsQuery.isRefetching;

  const hasError = currentTabIsRequests
    ? activeRequestQuery.isError
    : connectionsQuery.isError;

  const handleRefresh = useCallback(() => {
    if (isRefreshing) return;
    if (currentTabIsRequests) {
      void activeRequestQuery.refetch();
    } else {
      void connectionsQuery.refetch();
    }
  }, [isRefreshing, currentTabIsRequests, activeRequestQuery, connectionsQuery]);

  const handleTabChange = (tab: TopTab) => {
    router.setParams({ tab });
  };

  const handleOpenProfile = useCallback(
    (targetUserId: string) => {
      if (!targetUserId || targetUserId === user?.id) return;
      setSelectedProfileId(targetUserId);
      setIsProfileModalVisible(true);
    },
    [user?.id]
  );

  const handleAccept = async (item: ConnectionUserItem) => {
    if (pendingUserId) return;
    setPendingUserId(item.user_id);
    try {
      await connectionMutation.mutateAsync({
        action: 'accept',
        targetUserId: item.user_id,
      });
    } catch (err: any) {
      Alert.alert(
        'Unable to Accept',
        err?.message || 'This invitation may have already been canceled or accepted.'
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const handleDecline = async (item: ConnectionUserItem) => {
    if (pendingUserId) return;
    setPendingUserId(item.user_id);
    try {
      await connectionMutation.mutateAsync({
        action: 'decline',
        targetUserId: item.user_id,
      });
    } catch (err: any) {
      Alert.alert('Unable to Decline', err?.message || 'Please try again.');
    } finally {
      setPendingUserId(null);
    }
  };

  const handleCancelRequest = async (item: ConnectionUserItem) => {
    if (pendingUserId) return;
    setPendingUserId(item.user_id);
    try {
      await connectionMutation.mutateAsync({
        action: 'cancel',
        targetUserId: item.user_id,
      });
    } catch (err: any) {
      Alert.alert(
        'Cannot Cancel Invitation',
        err?.message || 'This invitation may have already been accepted.'
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const handleRemoveConnection = (item: ConnectionUserItem) => {
    if (pendingUserId) return;
    const displayName = formatUserDisplayName(item);
    Alert.alert(
      'Remove Connection',
      `Remove ${displayName} from your connections?`,
      [
        { text: 'Keep Connection', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setPendingUserId(item.user_id);
            try {
              await connectionMutation.mutateAsync({
                action: 'remove',
                targetUserId: item.user_id,
              });
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Could not remove connection.');
            } finally {
              setPendingUserId(null);
            }
          },
        },
      ]
    );
  };

  const handleMessagePeer = async (item: ConnectionUserItem) => {
    if (!item.user_id) return;
    try {
      const conv = await chatApiService.createDirectConversation(item.user_id);
      setActiveConversation(conv);
      setIsChatVisible(true);
    } catch {
      Alert.alert('Message Error', 'Could not open chat with this student.');
    }
  };

  const incomingCount =
    incomingQuery.data?.total_count ??
    myProfileQuery.data?.social_counts?.pending_requests_count ??
    0;
  const renderItem = ({ item }: { item: ConnectionUserItem }) => {
    const displayName = formatUserDisplayName(item);
    const subtitle = formatUserSubtitle(item);
    const avatarUri = resolveAvatarUrl(item.avatar_url || item.avatar_key);
    const isBusy = pendingUserId === item.user_id;

    return (
      <View
        style={[shadows.card, { backgroundColor: colors.surface }]}
        className="mx-4 mb-3 p-3.5 rounded-2xl flex-row items-center justify-between"
      >
        <Pressable
          onPress={() => handleOpenProfile(item.user_id)}
          className="flex-row items-center flex-1 mr-3 active:opacity-75"
          accessibilityRole="button"
          accessibilityLabel={`Open ${displayName} profile`}
        >
          {avatarUri ? (
            <Image
              source={{ uri: avatarUri }}
              style={{ width: 46, height: 46, borderRadius: 23 }}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <View
              style={{ backgroundColor: colors.active }}
              className="w-[46px] h-[46px] rounded-full items-center justify-center"
            >
              <Text style={{ color: colors.activeText }} className="text-base font-bold">
                {displayName.replace(/^@/, '').charAt(0).toUpperCase() || 'U'}
              </Text>
            </View>
          )}

          <View className="flex-1 ml-3">
            <View className="flex-row items-center">
              <Text
                numberOfLines={1}
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold mr-1"
              >
                {displayName}
              </Text>
              {item.is_verified && (
                <Ionicons name="checkmark-circle" size={14} color="#10B981" />
              )}
            </View>
            <Text
              numberOfLines={1}
              style={{ color: colors.textSecondary }}
              className="text-xs mt-0.5"
            >
              {subtitle}
            </Text>
          </View>
        </Pressable>

        {currentTabIsRequests && activeTab === 'received' ? (
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => handleDecline(item)}
              disabled={isBusy}
              style={{
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              }}
              className="px-3 py-1.5 rounded-full border active:opacity-75"
              accessibilityRole="button"
              accessibilityLabel={`Decline ${displayName}`}
            >
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold">
                Decline
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleAccept(item)}
              disabled={isBusy}
              style={{ backgroundColor: colors.active }}
              className="px-3.5 py-1.5 rounded-full active:opacity-80 min-w-[68px] items-center"
              accessibilityRole="button"
              accessibilityLabel={`Accept ${displayName}`}
            >
              {isBusy ? (
                <ActivityIndicator size="small" color={colors.activeText} />
              ) : (
                <Text style={{ color: colors.activeText }} className="text-xs font-bold">
                  Accept
                </Text>
              )}
            </Pressable>
          </View>
        ) : currentTabIsRequests && activeTab === 'sent' ? (
          <Pressable
            onPress={() => handleCancelRequest(item)}
            disabled={isBusy}
            style={{
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
            }}
            className="px-3.5 py-1.5 rounded-full border active:opacity-75"
            accessibilityRole="button"
            accessibilityLabel={`Cancel invitation to ${displayName}`}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color={colors.textSecondary} />
            ) : (
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold">
                Cancel
              </Text>
            )}
          </Pressable>
        ) : isOwnList ? (
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => handleMessagePeer(item)}
              style={{
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              }}
              className="w-8 h-8 rounded-full border items-center justify-center active:opacity-75"
              accessibilityRole="button"
              accessibilityLabel={`Message ${displayName}`}
            >
              <Ionicons name="chatbubble-outline" size={15} color={colors.iconPrimary} />
            </Pressable>
            <Pressable
              onPress={() => handleRemoveConnection(item)}
              disabled={isBusy}
              style={{
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              }}
              className="px-3 py-1.5 rounded-full border active:opacity-75"
              accessibilityRole="button"
              accessibilityLabel={`Remove connection with ${displayName}`}
            >
              <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold">
                Connected
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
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
          {isOwnList ? 'Connections' : 'Student Connections'}
        </Text>
      </View>

      {!isAuthenticated || !user ? (
        <View className="flex-1 items-center justify-center p-6">
          <Card className="items-center py-8 px-6 w-full">
            <Ionicons name="people-outline" size={36} color={colors.iconPrimary} />
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold mt-3 mb-1.5">
              Sign In Required
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs text-center mb-5">
              Sign in to view connections and manage requests.
            </Text>
            <Button
              title="Sign In / Register"
              variant="primary"
              className="w-full"
              onPress={() => setAuthModalVisible(true)}
            />
          </Card>
        </View>
      ) : (
        <>
          {/* Own List Tabs */}
          {isOwnList && (
            <View className="px-4 pt-3 pb-2">
              <View
                style={[shadows.card, { backgroundColor: colors.surface }]}
                className="flex-row p-1 rounded-full"
              >
                {(['received', 'sent', 'accepted'] as TopTab[]).map((tab) => {
                  const selected = activeTab === tab;
                  const label =
                    tab === 'received' ? 'Received' : tab === 'sent' ? 'Sent' : 'Accepted';
                  return (
                    <Pressable
                      key={tab}
                      onPress={() => handleTabChange(tab)}
                      style={{
                        backgroundColor: selected ? colors.active : 'transparent',
                      }}
                      className="flex-1 flex-row items-center justify-center py-2 rounded-full"
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={{
                          color: selected ? colors.activeText : colors.textSecondary,
                        }}
                        className="text-xs font-bold"
                      >
                        {label}
                      </Text>
                      {tab === 'received' && incomingCount > 0 && (
                        <View
                          style={{ backgroundColor: colors.unread }}
                          className="ml-1.5 px-1.5 py-0.5 rounded-full min-w-[18px] items-center"
                        >
                          <Text className="text-[10px] font-bold text-white">
                            {incomingCount > 99 ? '99+' : incomingCount}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* List Body */}
          {isLoading && items.length === 0 ? (
            <View className="px-4 pt-3">
              {[0, 1, 2, 3].map((idx) => (
                <View
                  key={`conn-skel-${idx}`}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                  className="mb-3 p-3.5 rounded-2xl border flex-row items-center"
                >
                  <SkeletonCircle size={46} />
                  <View className="flex-1 ml-3">
                    <SkeletonText width="55%" height={14} />
                    <SkeletonText width="75%" height={11} className="mt-1.5" />
                  </View>
                </View>
              ))}
            </View>
          ) : hasError ? (
            <View className="flex-1 items-center justify-center px-8">
              <Ionicons name="cloud-offline-outline" size={40} color={colors.iconSecondary} />
              <Text style={{ color: colors.textPrimary }} className="text-base font-bold mt-3">
                Unable to Load List
              </Text>
              <Text style={{ color: colors.textSecondary }} className="text-xs text-center mt-1 mb-4">
                Please check your internet connection and try again.
              </Text>
              <Button title="Retry" variant="primary" size="sm" onPress={handleRefresh} />
            </View>
          ) : (
            <FlatList
              data={items}
              extraData={colors}
              keyExtractor={(item) => `${item.connection_id}-${item.user_id}`}
              renderItem={renderItem}
              initialNumToRender={8}
              maxToRenderPerBatch={6}
              windowSize={5}
              contentContainerStyle={{ paddingTop: 10, paddingBottom: 32, flexGrow: 1 }}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={handleRefresh}
                  tintColor={colors.textPrimary}
                />
              }
              ListEmptyComponent={
                <View className="flex-1 items-center justify-center px-8 py-16">
                  <View
                    style={{ backgroundColor: colors.surfaceElevated }}
                    className="w-14 h-14 rounded-full items-center justify-center mb-3"
                  >
                    <Ionicons
                      name={currentTabIsRequests ? 'mail-open-outline' : 'people-outline'}
                      size={26}
                      color={colors.iconSecondary}
                    />
                  </View>
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-bold text-center mb-1"
                  >
                    {activeTab === 'received'
                      ? 'No received requests'
                      : activeTab === 'sent'
                      ? 'No sent requests'
                      : 'No accepted connections'}
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs text-center leading-relaxed"
                  >
                    {activeTab === 'received'
                      ? 'Connection requests from classmates will appear here.'
                      : activeTab === 'sent'
                      ? 'Requests you send to classmates appear here until accepted.'
                      : 'Accepted connections will appear here.'}
                  </Text>
                </View>
              }
            />
          )}
        </>
      )}

      <PublicProfileModal
        visible={isProfileModalVisible}
        userId={selectedProfileId}
        onClose={() => {
          setIsProfileModalVisible(false);
          setSelectedProfileId(null);
        }}
      />

      <DirectChatModal
        isVisible={isChatVisible}
        conversation={activeConversation}
        onClose={() => {
          setIsChatVisible(false);
          setActiveConversation(null);
        }}
      />

      <AuthModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
      />
    </SafeAreaView>
  );
}
