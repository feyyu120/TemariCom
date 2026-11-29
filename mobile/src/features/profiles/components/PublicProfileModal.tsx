import React, { memo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { useTheme } from '@/theme';
import { useAuth } from '@/features/auth';
import { profileService } from '../services/profileService';
import { profileQueryKeys, useConnectionMutation } from '../hooks/useProfile';
import { resolveAvatarUrl } from '../utils/avatarUrl';
import { AcademicInfoCards } from './AcademicInfoCards';
import ProfileSkeleton from './ProfileSkeleton';
import {
  learningApiService,
  learningQueryKeys,
  LearningMaterial,
  LearningMaterialCard,
  LearningCardSkeleton,
} from '@/features/learning';
import { chatApiService, Conversation, DirectChatModal } from '@/features/chat';

interface PublicProfileModalProps {
  visible: boolean;
  userId: string | null;
  onClose: () => void;
  onPostPress?: (material: LearningMaterial) => void;
  onAuthRequired?: () => void;
}

export const PublicProfileModal = memo(function PublicProfileModal({
  visible,
  userId,
  onClose,
  onPostPress,
  onAuthRequired,
}: PublicProfileModalProps) {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { user: currentUser, isAuthenticated } = useAuth();

  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const connectionMutation = useConnectionMutation();

  // 1. Fetch real user profile from backend
  const {
    data: profileData,
    isLoading: isProfileLoading,
    refetch: refetchProfile,
    isRefetching: isProfileRefetching,
  } = useQuery({
    queryKey: userId ? profileQueryKeys.user(userId) : ['profile', 'user', 'none'],
    queryFn: () => (userId ? profileService.getUserProfile(userId) : null),
    enabled: Boolean(visible && userId),
    staleTime: 5 * 60 * 1000,
  });

  // 2. Fetch real user posts from backend (filtering by this user's ID)
  const {
    data: userMaterials = [],
    isLoading: isPostsLoading,
    refetch: refetchPosts,
    isRefetching: isPostsRefetching,
  } = useQuery({
    queryKey: userId ? learningQueryKeys.list({ userId }) : ['learning', 'list', 'none'],
    queryFn: () => (userId ? learningApiService.getMaterials({ userId }) : []),
    enabled: Boolean(visible && userId),
    staleTime: 5 * 60 * 1000,
  });

  const isRefreshing = isProfileRefetching || isPostsRefetching;

  const handleRefresh = async () => {
    if (isRefreshing) return;
    await Promise.all([refetchProfile(), refetchPosts()]);
  };

  // 3. Direct Message Action with strict security authorization
  const handleDirectMessage = async () => {
    // Security check 1: Must be authenticated
    if (!isAuthenticated || !currentUser?.id) {
      if (onAuthRequired) {
        onAuthRequired();
      } else {
        Alert.alert('Sign In Required', 'Please sign in to message other campus students.');
      }
      return;
    }

    // Security check 2: Prevent self-messaging
    if (currentUser.id === userId) {
      Alert.alert('Notice', 'You cannot message your own profile.');
      return;
    }

    if (!userId) return;

    try {
      setIsCreatingChat(true);
      const conv = await chatApiService.createDirectConversation(userId);
      setActiveConversation(conv);
      setIsChatOpen(true);
    } catch (err: any) {
      console.warn('[PublicProfileModal] Direct message failed:', err);
      Alert.alert('Message Error', 'Could not open conversation with this student.');
    } finally {
      setIsCreatingChat(false);
    }
  };

  // 4. More Options Action
  const handleMoreOptions = () => {
    const name = profileData?.user?.full_name || 'this student';
    Alert.alert(
      name,
      'Choose an action:',
      [
        {
          text: 'Share Profile',
          onPress: () => {
            Share.share({
              message: `Check out ${name}'s profile on TemariCom!`,
            });
          },
        },
        {
          text: 'Report Profile',
          style: 'destructive',
          onPress: () => Alert.alert('Report Received', 'Thank you. Our moderation team will review this profile.'),
        },
        { text: 'Cancel', style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  if (!visible) return null;

  const user = profileData?.user;
  const studentProfile = profileData?.student_profile;
  const socialCounts = profileData?.social_counts;
  const connectionStatus = profileData?.connection_status ?? 'none';
  const connectionsCount = Number(socialCounts?.connections_count ?? 0);
  const isOwnViewedProfile = Boolean(currentUser?.id && userId && currentUser.id === userId);

  const rawAvatar = user?.avatar_url || user?.avatar_key;
  const resolvedAvatar = resolveAvatarUrl(rawAvatar);

  const displayName =
    user?.full_name?.trim() ||
    (user?.username ? `@${user.username}` : user?.email ? user.email.split('@')[0] : 'Campus Student');

  const bioText = user?.bio || '';

  const handleConnectionAction = async (
    action: 'send' | 'accept' | 'decline' | 'cancel' | 'remove'
  ) => {
    if (!isAuthenticated || !currentUser?.id) {
      if (onAuthRequired) {
        onAuthRequired();
      } else {
        Alert.alert('Sign In Required', 'Please sign in to connect with campus students.');
      }
      return;
    }
    if (!userId || connectionMutation.isPending) return;

    if (action === 'remove') {
      Alert.alert(
        'Remove Connection',
        `Remove ${displayName} from your connections?`,
        [
          { text: 'Keep Friends', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              void connectionMutation
                .mutateAsync({ action: 'remove', targetUserId: userId })
                .catch((err: any) =>
                  Alert.alert('Error', err?.message || 'Could not remove connection.')
                );
            },
          },
        ]
      );
      return;
    }

    try {
      await connectionMutation.mutateAsync({ action, targetUserId: userId });
    } catch (err: any) {
      Alert.alert('Connection Update Failed', err?.message || 'Please try again.');
    }
  };

  const formatCount = (count?: number) => {
    if (!count) return '0';
    if (count >= 1000000) {
      return (count / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    }
    if (count >= 1000) {
      return (count / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    }
    return count.toString();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView
        edges={['top', 'bottom']}
        style={{ backgroundColor: colors.background, flex: 1 }}
      >
        {/* Top Navigation Bar: Back Arrow (Left), Message & More (Right) */}
        <View
          style={{ borderColor: colors.borderSubtle }}
          className="flex-row items-center justify-between px-4 h-14 border-b"
        >
          {/* Back Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onClose}
            className="w-10 h-10 items-center justify-center rounded-full active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>

          {/* Right Action Icons: Direct Message & More Options */}
          <View className="flex-row items-center gap-1">
            {/* Direct Message CTA */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleDirectMessage}
              disabled={isCreatingChat}
              className="items-center justify-center px-3 py-1 rounded-xl active:opacity-60"
              accessibilityRole="button"
              accessibilityLabel="Direct Message"
            >
              {isCreatingChat ? (
                <ActivityIndicator size="small" color={colors.active} />
              ) : (
                <View className="items-center">
                  <Ionicons name="paper-plane-outline" size={22} color={colors.textPrimary} />
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[10px] font-semibold tracking-tight mt-0.5"
                  >
                    Message
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            {/* More Options Button */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleMoreOptions}
              className="w-10 h-10 items-center justify-center rounded-full active:opacity-60"
              accessibilityRole="button"
              accessibilityLabel="More options"
            >
              <Ionicons name="ellipsis-vertical" size={20} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Scrollable Content */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.active}
            />
          }
        >
          {isProfileLoading && !profileData ? (
            <View className="p-4">
              <ProfileSkeleton />
            </View>
          ) : (
            <>
              {/* Profile Hero Section */}
              <View className="items-center px-4 pt-4 pb-2">
                {/* Centered Large Circular Avatar */}
                <View className="items-center justify-center mb-3">
                  <View
                    style={{
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceElevated,
                    }}
                    className="w-28 h-28 rounded-full border-2 overflow-hidden items-center justify-center shadow-sm"
                  >
                    {resolvedAvatar ? (
                      <Image
                        source={{ uri: resolvedAvatar }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                        transition={200}
                      />
                    ) : (
                      <Text
                        style={{ color: colors.textSecondary }}
                        className="text-3xl font-extrabold"
                      >
                        {displayName.charAt(0).toUpperCase()}
                      </Text>
                    )}
                  </View>
                </View>

                {/* Full Name & Verified Badge */}
                <View className="flex-row items-center justify-center mt-1">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-xl font-bold tracking-tight text-center"
                  >
                    {displayName}
                  </Text>
                  {user?.is_verified && (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color="#10B981"
                      style={{ marginLeft: 6 }}
                    />
                  )}
                </View>

                {/* Mutual Connection Count & Action */}
                <View className="flex-row items-center justify-center flex-wrap gap-2 mt-2.5">
                  <Pressable
                    onPress={() => {
                      if (!userId || !isAuthenticated) return;
                      onClose();
                      router.push(`/connections?userId=${encodeURIComponent(userId)}&tab=connections` as any);
                    }}
                    style={{
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    }}
                    className="flex-row items-center px-3.5 py-1.5 rounded-full border active:opacity-75"
                    accessibilityRole="button"
                    accessibilityLabel={`${formatCount(connectionsCount)} ${connectionsCount === 1 ? 'Connection' : 'Connections'}`}
                  >
                    <Ionicons
                      name="people-outline"
                      size={14}
                      color={colors.iconPrimary}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-xs font-extrabold mr-1"
                    >
                      {formatCount(connectionsCount)}
                    </Text>
                    <Text
                      style={{ color: colors.textSecondary }}
                      className="text-xs font-medium"
                    >
                      {connectionsCount === 1 ? 'Connection' : 'Connections'}
                    </Text>
                  </Pressable>

                  {!isOwnViewedProfile && userId && (
                    connectionStatus === 'pending_received' ? (
                      <View className="flex-row items-center gap-2">
                        <Pressable
                          onPress={() => void handleConnectionAction('accept')}
                          disabled={connectionMutation.isPending}
                          style={{ backgroundColor: colors.active }}
                          className="px-4 py-1.5 rounded-full active:opacity-80"
                        >
                          <Text style={{ color: colors.activeText }} className="text-xs font-bold">
                            Accept
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleConnectionAction('decline')}
                          disabled={connectionMutation.isPending}
                          style={{
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                          }}
                          className="px-3.5 py-1.5 rounded-full border active:opacity-75"
                        >
                          <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold">
                            Decline
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() =>
                          void handleConnectionAction(
                            connectionStatus === 'connected'
                              ? 'remove'
                              : connectionStatus === 'pending_sent'
                              ? 'cancel'
                              : 'send'
                          )
                        }
                        disabled={connectionMutation.isPending}
                        style={{
                          backgroundColor:
                            connectionStatus === 'none'
                              ? colors.active
                              : colors.surfaceElevated,
                          borderColor:
                            connectionStatus === 'none' ? 'transparent' : colors.border,
                        }}
                        className="flex-row items-center px-4 py-1.5 rounded-full border active:opacity-80"
                      >
                        {connectionMutation.isPending ? (
                          <ActivityIndicator
                            size="small"
                            color={
                              connectionStatus === 'none'
                                ? colors.activeText
                                : colors.textPrimary
                            }
                          />
                        ) : (
                          <>
                            <Ionicons
                              name={
                                connectionStatus === 'connected'
                                  ? 'people'
                                  : connectionStatus === 'pending_sent'
                                  ? 'time-outline'
                                  : 'person-add-outline'
                              }
                              size={14}
                              color={
                                connectionStatus === 'none'
                                  ? colors.activeText
                                  : colors.textPrimary
                              }
                              style={{ marginRight: 5 }}
                            />
                            <Text
                              style={{
                                color:
                                  connectionStatus === 'none'
                                    ? colors.activeText
                                    : colors.textPrimary,
                              }}
                              className="text-xs font-bold"
                            >
                              {connectionStatus === 'connected'
                                ? 'Friends'
                                : connectionStatus === 'pending_sent'
                                ? 'Requested'
                                : 'Connect'}
                            </Text>
                          </>
                        )}
                      </Pressable>
                    )
                  )}
                </View>

                {/* Bio text with expandable See more */}
                {Boolean(bioText) && (
                  <View className="px-6 mt-2 items-center">
                    <Text
                      numberOfLines={isBioExpanded ? undefined : 2}
                      style={{ color: colors.textSecondary }}
                      className="text-xs text-center leading-relaxed"
                    >
                      {bioText}
                    </Text>
                    {bioText.length > 70 && (
                      <TouchableOpacity
                        onPress={() => setIsBioExpanded(!isBioExpanded)}
                        className="mt-0.5"
                      >
                        <Text
                          style={{ color: isDark ? '#60A5FA' : colors.active }}
                          className="text-xs font-semibold"
                        >
                          {isBioExpanded ? 'See less' : 'See more'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>

              {/* 4 Academic Info Cards (University, Department, Study Level, Portfolio) */}
              <View className="my-2">
                <AcademicInfoCards profile={studentProfile} />
              </View>

              {/* Tab Navigation: Only Posts (Reposts removed as requested) */}
              <View
                style={{ borderColor: colors.borderSubtle }}
                className="flex-row items-center justify-center border-t border-b py-3 mt-3 mb-3"
              >
                <View className="flex-row items-center px-4">
                  <Ionicons
                    name="document-text-outline"
                    size={18}
                    color={colors.textPrimary}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-bold tracking-wide"
                  >
                    Posts ({userMaterials.length})
                  </Text>
                </View>
              </View>

              {/* Posts Feed for this Student */}
              <View className="pt-1">
                {isPostsLoading && userMaterials.length === 0 ? (
                  <View className="py-4">
                    <LearningCardSkeleton />
                    <LearningCardSkeleton />
                  </View>
                ) : userMaterials.length === 0 ? (
                  <View className="py-12 items-center justify-center px-6">
                    <Ionicons
                      name="document-text-outline"
                      size={44}
                      color={colors.textTertiary}
                    />
                    <Text
                      style={{ color: colors.textSecondary }}
                      className="text-xs font-medium mt-2 text-center"
                    >
                      This student hasn&apos;t published any study materials yet.
                    </Text>
                  </View>
                ) : (
                  userMaterials.map((post) => (
                    <LearningMaterialCard
                      key={post.id}
                      material={post}
                      onPress={() => onPostPress?.(post)}
                      commentsCount={post.commentCount}
                    />
                  ))
                )}
              </View>
            </>
          )}
        </ScrollView>

        {/* Direct Chat Modal */}
        <DirectChatModal
          isVisible={isChatOpen}
          conversation={activeConversation}
          onClose={() => {
            setIsChatOpen(false);
            setActiveConversation(null);
          }}
        />
      </SafeAreaView>
    </Modal>
  );
});
