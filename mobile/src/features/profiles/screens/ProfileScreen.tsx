import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Card, ScreenContainer } from '@/components/common';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import { PremiumModal } from '@/components/common/PremiumModal';
import { FeedPost, FeedPostCard } from '@/features/home';
import {
  AcademicInfoCards,
  EditProfileModal,
  EMPTY_PROFILE,
  FullProfileResponse,
  ProfileHeader,
  ProfileQuickAccess,
  ProfileSettingsModal,
  ProfileTab,
  ProfileTabs,
  profileService,
  promptAvatarSelection,
  resolveAvatarUrl,
  UpdateProfileInput,
  ProfileSkeleton,
  profileQueryKeys,
  useMyProfile,
  useUpdateProfile,
} from '@/features/profiles';
import { useTheme } from '@/theme';

export default function ProfileScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ setup?: string; settings?: string }>();
  const { colors } = useTheme();
  const { isAuthenticated, user, accounts, activeAccountId, signOut, updateUser } = useAuth();

  // Profile data & UI state
  const queryClient = useQueryClient();
  const {
    data: profileData = null,
    isLoading: isProfileLoading,
    refetch: refetchProfile,
  } = useMyProfile();
  const updateProfileMutation = useUpdateProfile();
  const isLoading = isProfileLoading && !profileData;
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [isSetupMode, setIsSetupMode] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Request deduplication refs



  // Modals state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [premiumModalVisible, setPremiumModalVisible] = useState(false);

  // Computed user profile combining auth user and fetched profile
  const displayUser = useMemo(() => {
    const rawAvatar =
      profileData?.user?.avatar_url ||
      profileData?.user?.avatar_key ||
      user?.avatar_url ||
      (user as any)?.avatar_key ||
      null;

    return {
      ...EMPTY_PROFILE.user,
      ...user,
      ...profileData?.user,
      id: profileData?.user?.id || user?.id || '',
      username: profileData?.user?.username || user?.username || null,
      full_name: profileData?.user?.full_name || user?.full_name || null,
      email: profileData?.user?.email || user?.email || null,
      phone: profileData?.user?.phone || user?.phone || null,
      avatar_url: rawAvatar,
      avatar_key: rawAvatar,
    };
  }, [user, profileData?.user]);

  // User posts state (empty by default; populated from actual user activity)
  const [userPosts, setUserPosts] = useState<FeedPost[]>([]);

  const handleCloseEditModal = useCallback(() => {
    setEditModalVisible(false);
    setIsSetupMode(false);
    if (params.setup) {
      router.setParams({ setup: undefined });
    }
  }, [params.setup, router]);

  // Back button handler: Navigates back if history exists, or redirects to home tab
  const handleGoBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, [router]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetchProfile();
    setRefreshing(false);
  }, [refetchProfile]);

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) {
        refetchProfile();
      }
    }, [isAuthenticated, refetchProfile])
  );

  const handleSaveProfile = async (data: UpdateProfileInput) => {
    await updateProfileMutation.mutateAsync(data);
  };

  const handleAvatarPick = useCallback(async () => {
    if (!isAuthenticated) return;
    const picked = await promptAvatarSelection();
    if (!picked) return;

    try {
      setIsUploadingAvatar(true);
      // Optimistic preview for immediate feedback
      if (profileData) {
        queryClient.setQueryData(profileQueryKeys.me(), {
          ...profileData,
          user: {
            ...profileData.user,
            avatar_url: picked.uri,
            avatar_key: picked.uri,
          },
        });
      }

      const res = await profileService.uploadAndSaveAvatar(picked.uri, picked.mimeType);
      const finalAvatarUrl = res.public_url || resolveAvatarUrl(res.key) || res.profile.user.avatar_url;
      const userWithAvatar = {
        ...res.profile.user,
        avatar_url: finalAvatarUrl,
        avatar_key: finalAvatarUrl,
      };
      const updatedFullProfile = { ...res.profile, user: userWithAvatar };
      queryClient.setQueryData(profileQueryKeys.me(), updatedFullProfile);
      await updateUser(userWithAvatar);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (err: any) {
      console.error('[ProfileScreen] Avatar upload failed:', err);
      Alert.alert(
        'Upload Failed',
        err?.message || 'Could not upload profile photo. Please try again.'
      );
      await refetchProfile();
    } finally {
      setIsUploadingAvatar(false);
    }
  }, [isAuthenticated, profileData, updateUser, queryClient, refetchProfile]);

  const handleDeleteAccount = async () => {
    await profileService.deleteAccount();
    queryClient.removeQueries({ queryKey: profileQueryKeys.all });
    await signOut();
  };

  const handleLikePost = useCallback((postId: string) => {
    setUserPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              isLiked: !p.isLiked,
              likesCount: p.isLiked ? p.likesCount - 1 : p.likesCount + 1,
            }
          : p
      )
    );
  }, []);

  const handleBookmarkPost = useCallback((postId: string) => {
    setUserPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, isBookmarked: !p.isBookmarked } : p
      )
    );
  }, []);

  const handleOpenAddAccount = () => {
    if (accounts.length >= 2) {
      setPremiumModalVisible(true);
    } else {
      setAuthModalVisible(true);
    }
  };

  return (
    <ScreenContainer activeItem="Profile">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* ================= TOP NAVIGATION BAR ================= */}
        <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
          <Text
            style={{ color: colors.textPrimary }}
            className="text-3xl font-extrabold tracking-tight"
          >
            Profile
          </Text>

          {isAuthenticated && user ? (
            <Pressable
              onPress={() => setSettingsModalVisible(true)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel="Open settings"
            >
              <Ionicons
                name="settings-outline"
                size={22}
                color={colors.iconPrimary}
              />
            </Pressable>
          ) : null}
        </View>

        {/* ================= BODY CONTENT ================= */}
        {isLoading && !profileData ? (
          <ProfileSkeleton />
        ) : !isAuthenticated || !user ? (
          /* Guest Unauthenticated Screen (Displayed strictly when signed out) */
          <View className="flex-1 items-center justify-center p-6">
            <Card className="items-center py-10 px-6 w-full">
              <View
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  borderWidth: 1,
                }}
                className="w-16 h-16 rounded-2xl items-center justify-center mb-4"
              >
                <Ionicons
                  name="person-outline"
                  size={32}
                  color={colors.textPrimary}
                />
              </View>

              <Text
                style={{ color: colors.textPrimary }}
                className="text-xl font-bold text-center mb-2"
              >
                Sign In to TemariCom
              </Text>

              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm text-center mb-6 leading-relaxed"
              >
                Connect your account to access your student profile, campus feed, and bookings.
              </Text>

              <Button
                title="Sign In / Register"
                variant="primary"
                size="lg"
                className="w-full"
                onPress={() => setAuthModalVisible(true)}
              />
            </Card>
          </View>
        ) : (
          /* Authenticated User Profile */
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 50 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.textPrimary}
                colors={[colors.textPrimary]}
              />
            }
          >
            {/* 1. Profile Header (Followers, Avatar with Camera, Following, Name, Bio) */}
            <ProfileHeader
              user={displayUser}
              socialCounts={profileData?.social_counts ?? EMPTY_PROFILE.social_counts}
              onAvatarPress={handleAvatarPick}
              onCameraPress={handleAvatarPick}
              onEditPress={() => {
                setIsSetupMode(false);
                setEditModalVisible(true);
              }}
              isUploadingAvatar={isUploadingAvatar}
            />

            {/* 2. Academic Info Cards (+ Add Campus, + Add Dept, + Add Level, Portfolio) */}
            <AcademicInfoCards
              profile={profileData?.student_profile}
              onCardPress={() => {
                setIsSetupMode(false);
                setEditModalVisible(true);
              }}
            />

            {/* 3. Quick Access (My Tutors & Bookings) */}
            <ProfileQuickAccess
              onPressTutors={() => console.log('[Profile] Navigate to Tutors & Bookings')}
            />

            {/* 4. Profile Tabs (Posts, Reposts, Saved) */}
            <ProfileTabs
              activeTab={activeTab}
              onTabChange={setActiveTab}
              postsCount={userPosts.length}
            />

            {/* 5. Tab Content: User Posts Feed */}
            {activeTab === 'posts' ? (
              userPosts.length > 0 ? (
                <View className="pt-3">
                  {userPosts.map((post) => (
                    <FeedPostCard
                      key={post.id}
                      post={post}
                      onLike={handleLikePost}
                      onBookmark={handleBookmarkPost}
                      onComment={(id) => console.log('[Post] Comment:', id)}
                      onRepost={(id) => console.log('[Post] Repost:', id)}
                      onShare={(id) => console.log('[Post] Share:', id)}
                      onOptionsPress={(id) => console.log('[Post] Options:', id)}
                    />
                  ))}
                </View>
              ) : (
                /* Dynamic empty state when no posts exist */
                <View className="py-14 items-center justify-center px-8">
                  <View
                    style={{ backgroundColor: colors.surfaceElevated }}
                    className="w-14 h-14 rounded-full items-center justify-center mb-3"
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={28}
                      color={colors.iconSecondary}
                    />
                  </View>
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-bold text-center mb-1"
                  >
                    No posts yet
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs text-center leading-relaxed"
                  >
                    Share your questions, lecture notes, or project updates with your campus.
                  </Text>
                </View>
              )
            ) : activeTab === 'reposts' ? (
              <View className="py-14 items-center justify-center px-8">
                <View
                  style={{ backgroundColor: colors.surfaceElevated }}
                  className="w-14 h-14 rounded-full items-center justify-center mb-3"
                >
                  <Ionicons
                    name="repeat-outline"
                    size={28}
                    color={colors.iconSecondary}
                  />
                </View>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold text-center mb-1"
                >
                  No reposts yet
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs text-center leading-relaxed"
                >
                  Posts you share from other students will appear here.
                </Text>
              </View>
            ) : (
              <View className="py-14 items-center justify-center px-8">
                <View
                  style={{ backgroundColor: colors.surfaceElevated }}
                  className="w-14 h-14 rounded-full items-center justify-center mb-3"
                >
                  <Ionicons
                    name="bookmark-outline"
                    size={28}
                    color={colors.iconSecondary}
                  />
                </View>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold text-center mb-1"
                >
                  No saved items yet
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs text-center leading-relaxed"
                >
                  Save helpful opportunities, questions, and posts to read later.
                </Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* ================= MODALS ================= */}
        {/* Edit / Setup Profile Modal */}
        <EditProfileModal
          visible={editModalVisible || (params.setup === 'true' && isAuthenticated)}
          onClose={handleCloseEditModal}
          onSave={handleSaveProfile}
          initialProfile={profileData}
          initialUser={user}
          isSetupMode={isSetupMode || (params.setup === 'true' && isAuthenticated)}
        />

        {/* Profile Settings Modal */}
        <ProfileSettingsModal
          visible={settingsModalVisible || (params.settings === 'true' && isAuthenticated)}
          onClose={() => {
            setSettingsModalVisible(false);
            router.setParams({ settings: undefined });
          }}
          onOpenEditProfile={() => {
            setIsSetupMode(false);
            setEditModalVisible(true);
          }}
          onOpenAddAccount={handleOpenAddAccount}
          onDeleteAccount={handleDeleteAccount}
        />

        {/* Global Auth Modal */}
        <AuthModal
          visible={authModalVisible || (params.settings === 'true' && !isAuthenticated)}
          onClose={() => {
            setAuthModalVisible(false);
            router.setParams({ settings: undefined });
          }}
          onSuccess={(session, isRegistration) => {
            if (isRegistration) {
              setIsSetupMode(true);
              setEditModalVisible(true);
            }
          }}
        />

        {/* Premium Modal for multi-account limit */}
        <PremiumModal
          visible={premiumModalVisible}
          onClose={() => setPremiumModalVisible(false)}
          currentCount={accounts.length}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}
