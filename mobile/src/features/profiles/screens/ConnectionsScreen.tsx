import React, { useCallback, useState } from 'react';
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
import { ConnectionRequestDirection, ConnectionUserItem } from '../types';
import { resolveAvatarUrl } from '../utils/avatarUrl';

type TopTab = 'invitations' | 'connections';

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
  const { colors } = useTheme();
  const { isAuthenticated, user } = useAuth();

  const viewingUserId =
    params.userId && params.userId !== user?.id ? params.userId : undefined;
  const isOwnList = !viewingUserId;

  const [activeTab, setActiveTab] = useState<TopTab>(
    isOwnList && params.tab === 'invitations' ? 'invitations' : 'connections'
  );
  const [direction, setDirection] = useState<ConnectionRequestDirection>('incoming');
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [authModalVisible, setAuthModalVisible] = useState(false);

  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [isProfileModalVisible, setIsProfileModalVisible] = useState(false);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [isChatVisible, setIsChatVisible] = useState(false);

  const myProfileQuery = useMyProfile();
  const connectionsQuery = useConnectionsList({
    userId: viewingUserId,
    enabled: !isOwnList || activeTab === 'connections',
  });
  const incomingQuery = useConnectionRequestsList('incoming', {
    enabled: isOwnList && isAuthenticated && activeTab === 'invitations' && direction === 'incoming',
  });
  const outgoingQuery = useConnectionRequestsList('outgoing', {
    enabled: isOwnList && isAuthenticated && activeTab === 'invitations' && direction === 'outgoing',
  });

  const connectionMutation = useConnectionMutation();

  const currentTabIsInvitations = isOwnList && activeTab === 'invitations';
  const activeRequestQuery = direction === 'incoming' ? incomingQuery : outgoingQuery;

  const items: ConnectionUserItem[] = currentTabIsInvitations
    ? activeRequestQuery.data?.items ?? []
    : connectionsQuery.data?.items ?? [];

  const isLoading = currentTabIsInvitations
    ? activeRequestQuery.isLoading
    : connectionsQuery.isLoading;

  const isRefreshing = currentTabIsInvitations
    ? activeRequestQuery.isRefetching
    : connectionsQuery.isRefetching;

  const hasError = currentTabIsInvitations
    ? activeRequestQuery.isError
    : connectionsQuery.isError;

  const handleRefresh = useCallback(() => {
    if (isRefreshing) return;
    if (currentTabIsInvitations) {
      void activeRequestQuery.refetch();
    } else {
      void connectionsQuery.refetch();
    }
  }, [isRefreshing, currentTabIsInvitations, activeRequestQuery, connectionsQuery]);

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
        { text: 'Keep Friends', style: 'cancel' },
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
  const connectionsCount =
    connectionsQuery.data?.total_count ??
    myProfileQuery.data?.social_counts?.connections_count ??
    0;

  const renderItem = ({ item }: { item: ConnectionUserItem }) => {
    const displayName = formatUserDisplayName(item);
    const subtitle = formatUserSubtitle(item);
    const avatarUri = resolveAvatarUrl(item.avatar_url || item.avatar_key);
    const isBusy = pendingUserId === item.user_id;

    return (
      <View
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
        }}
        className="mx-4 mb-3 p-3.5 rounded-2xl border flex-row items-center justify-between"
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

        {currentTabIsInvitations && direction === 'incoming' ? (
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
        ) : currentTabIsInvitations && direction === 'outgoing' ? (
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
              accessibilityLabel={`Friends with ${displayName}`}
            >
              <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold">
                Friends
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
      {/* Top Header */}
      <View
        style={{ borderColor: colors.borderSubtle }}
        className="flex-row items-center justify-between px-4 h-14 border-b"
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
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
          {isOwnList ? 'Connections' : 'Student Connections'}
        </Text>

        <View className="w-10" />
      </View>

      {!isAuthenticated || !user ? (
        <View className="flex-1 items-center justify-center p-6">
          <Card className="items-center py-8 px-6 w-full">
            <Ionicons name="people-outline" size={36} color={colors.iconPrimary} />
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold mt-3 mb-1.5">
              Sign In Required
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs text-center mb-5">
              Sign in to view your connections and manage invitations.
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
          {/* Own List Top Segment: Invitations | Connections */}
          {isOwnList && (
            <View className="px-4 pt-3 pb-2">
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="flex-row p-1 rounded-xl border"
              >
                <Pressable
                  onPress={() => setActiveTab('invitations')}
                  style={{
                    backgroundColor:
                      activeTab === 'invitations' ? colors.active : 'transparent',
                  }}
                  className="flex-1 flex-row items-center justify-center py-2 rounded-lg"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: activeTab === 'invitations' }}
                >
                  <Text
                    style={{
                      color:
                        activeTab === 'invitations'
                          ? colors.activeText
                          : colors.textSecondary,
                    }}
                    className="text-xs font-bold"
                  >
                    Invitations
                  </Text>
                  {incomingCount > 0 && (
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

                <Pressable
                  onPress={() => setActiveTab('connections')}
                  style={{
                    backgroundColor:
                      activeTab === 'connections' ? colors.active : 'transparent',
                  }}
                  className="flex-1 flex-row items-center justify-center py-2 rounded-lg"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: activeTab === 'connections' }}
                >
                  <Text
                    style={{
                      color:
                        activeTab === 'connections'
                          ? colors.activeText
                          : colors.textSecondary,
                    }}
                    className="text-xs font-bold"
                  >
                    Friends ({connectionsCount})
                  </Text>
                </Pressable>
              </View>

              {/* Received vs Sent Sub-filter inside Invitations */}
              {activeTab === 'invitations' && (
                <View className="flex-row items-center gap-2 mt-3">
                  {(['incoming', 'outgoing'] as ConnectionRequestDirection[]).map((dir) => {
                    const selected = direction === dir;
                    return (
                      <Pressable
                        key={dir}
                        onPress={() => setDirection(dir)}
                        style={{
                          backgroundColor: selected
                            ? colors.surfaceElevated
                            : 'transparent',
                          borderColor: selected ? colors.active : colors.border,
                        }}
                        className="px-3.5 py-1.5 rounded-full border"
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <Text
                          style={{
                            color: selected ? colors.textPrimary : colors.textSecondary,
                          }}
                          className="text-xs font-semibold"
                        >
                          {dir === 'incoming' ? 'Received' : 'Sent'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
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
              keyExtractor={(item) => `${item.connection_id}-${item.user_id}`}
              renderItem={renderItem}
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
                      name={currentTabIsInvitations ? 'mail-open-outline' : 'people-outline'}
                      size={26}
                      color={colors.iconSecondary}
                    />
                  </View>
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-bold text-center mb-1"
                  >
                    {currentTabIsInvitations
                      ? direction === 'incoming'
                        ? 'No pending invitations'
                        : 'No sent invitations'
                      : 'No connections yet'}
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs text-center leading-relaxed"
                  >
                    {currentTabIsInvitations
                      ? direction === 'incoming'
                        ? 'When classmates invite you to connect, their requests will appear here.'
                        : 'Invitations you send to classmates appear here until accepted.'
                      : 'Tap Connect on study materials or student profiles to build your campus network.'}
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
