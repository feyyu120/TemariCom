import React, { useCallback, useMemo, useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ScreenContainer } from '@/components/common';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import { PremiumModal } from '@/components/common/PremiumModal';
import { TikTokCommentsModal } from '@/features/home';
import {
  LearningCardSkeleton,
  LearningDetailModal,
  LearningMaterial,
  LearningMaterialCard,
  learningApiService,
  learningQueryKeys,
  useToggleBookmark,
  useToggleLike,
} from '@/features/learning';
import {
  AcademicInfoCards,
  EditProfileModal,
  EMPTY_PROFILE,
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
import { PublicProfileModal } from '@/features/profiles/components/PublicProfileModal';
import { useTheme } from '@/theme';

export default function ProfileScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ setup?: string; settings?: string }>();
  const { colors } = useTheme();
  const { isAuthenticated, user, accounts, signOut, updateUser } = useAuth();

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

  // Modals state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [premiumModalVisible, setPremiumModalVisible] = useState(false);

  // Material Interaction States
  const [selectedMaterial, setSelectedMaterial] = useState<LearningMaterial | null>(null);
  const [isDetailModalVisible, setIsDetailModalVisible] = useState(false);
  const [commentsMaterial, setCommentsMaterial] = useState<LearningMaterial | null>(null);
  const [isCommentsVisible, setIsCommentsVisible] = useState(false);
  const [publicProfileAuthorId, setPublicProfileAuthorId] = useState<string | null>(null);
  const [isPublicProfileVisible, setIsPublicProfileVisible] = useState(false);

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

  // Real user posts fetched from backend (only when Posts tab is active)
  const {
    data: myPosts = [],
    isLoading: isMyPostsLoading,
    refetch: refetchMyPosts,
  } = useQuery({
    queryKey: user?.id ? learningQueryKeys.list({ userId: user.id }) : ['learning', 'list', 'my_posts'],
    queryFn: () => (user?.id ? learningApiService.getMaterials({ userId: user.id }) : []),
    enabled: Boolean(isAuthenticated && user?.id && activeTab === 'posts'),
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  // Real saved (bookmarked) items fetched lazily only when Saved tab is active
  const {
    data: savedPosts = [],
    isLoading: isSavedLoading,
    refetch: refetchSaved,
  } = useQuery({
    queryKey: ['learning', 'list', 'saved', user?.id],
    queryFn: () => learningApiService.getMaterials({ bookmarkedOnly: true }),
    enabled: Boolean(isAuthenticated && user?.id && activeTab === 'saved'),
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  // Material Mutations
  const toggleLikeMutation = useToggleLike();
  const toggleBookmarkMutation = useToggleBookmark();

  const handleCloseEditModal = useCallback(() => {
    setEditModalVisible(false);
    setIsSetupMode(false);
    if (params.setup) {
      router.setParams({ setup: undefined });
    }
  }, [params.setup, router]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        refetchProfile(),
        activeTab === 'posts' ? refetchMyPosts() : refetchSaved(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, activeTab, refetchProfile, refetchMyPosts, refetchSaved]);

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
            {/* 1. Profile Header (Centered Avatar with Camera, Name, Connection Count, Bio) */}
            <ProfileHeader
              user={displayUser}
              socialCounts={profileData?.social_counts ?? EMPTY_PROFILE.social_counts}
              onAvatarPress={handleAvatarPick}
              onCameraPress={handleAvatarPick}
              onEditPress={() => {
                setIsSetupMode(false);
                setEditModalVisible(true);
              }}
              onConnectionsPress={() => router.push('/connections?tab=connections' as any)}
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
              onPressTutors={() => router.push('/tutor')}
            />

            {/* 4. Profile Tabs (Posts, Saved — Reposts removed per design update) */}
            <ProfileTabs
              activeTab={activeTab}
              onTabChange={setActiveTab}
              postsCount={myPosts.length}
              savedCount={savedPosts.length}
            />

            {/* 5. Tab Content: Real Posts vs Real Saved Materials */}
            {activeTab === 'posts' ? (
              isMyPostsLoading && myPosts.length === 0 ? (
                <View className="py-4">
                  <LearningCardSkeleton />
                  <LearningCardSkeleton />
                </View>
              ) : myPosts.length > 0 ? (
                <View className="pt-3">
                  {myPosts.map((post) => (
                    <LearningMaterialCard
                      key={post.id}
                      material={post}
                      onPress={() => {
                        setSelectedMaterial(post);
                        setIsDetailModalVisible(true);
                      }}
                      onAuthorPress={() => {
                        // Own post -> already on own profile
                      }}
                      onLikePress={() => toggleLikeMutation.mutate(post.id)}
                      onBookmarkPress={() => toggleBookmarkMutation.mutate(post.id)}
                      onCommentsPress={() => {
                        setCommentsMaterial(post);
                        setIsCommentsVisible(true);
                      }}
                      commentsCount={post.commentCount}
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
            ) : (
              /* Saved Materials Tab */
              isSavedLoading && savedPosts.length === 0 ? (
                <View className="py-4">
                  <LearningCardSkeleton />
                  <LearningCardSkeleton />
                </View>
              ) : savedPosts.length > 0 ? (
                <View className="pt-3">
                  {savedPosts.map((post) => (
                    <LearningMaterialCard
                      key={post.id}
                      material={post}
                      onPress={() => {
                        setSelectedMaterial(post);
                        setIsDetailModalVisible(true);
                      }}
                      onAuthorPress={(authorId) => {
                        if (authorId && authorId !== user?.id) {
                          setPublicProfileAuthorId(authorId);
                          setIsPublicProfileVisible(true);
                        }
                      }}
                      onLikePress={() => toggleLikeMutation.mutate(post.id)}
                      onBookmarkPress={() => toggleBookmarkMutation.mutate(post.id)}
                      onCommentsPress={() => {
                        setCommentsMaterial(post);
                        setIsCommentsVisible(true);
                      }}
                      commentsCount={post.commentCount}
                    />
                  ))}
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
                    Save helpful study guides, lecture summaries, and questions to read later.
                  </Text>
                </View>
              )
            )}
          </ScrollView>
        )}

        {/* ================= MODALS ================= */}
        {/* Learning Detail Modal */}
        <LearningDetailModal
          visible={isDetailModalVisible}
          material={selectedMaterial}
          onClose={() => {
            setIsDetailModalVisible(false);
            setSelectedMaterial(null);
          }}
          onToggleLike={() => {
            if (selectedMaterial) toggleLikeMutation.mutate(selectedMaterial.id);
          }}
          onToggleBookmark={() => {
            if (selectedMaterial) toggleBookmarkMutation.mutate(selectedMaterial.id);
          }}
        />

        {/* Comments Bottom Sheet Modal */}
        <TikTokCommentsModal
          visible={isCommentsVisible}
          onClose={() => {
            setIsCommentsVisible(false);
            setCommentsMaterial(null);
          }}
          postId={commentsMaterial?.id || null}
          postTitleOrAuthor={commentsMaterial?.title}
          totalCommentsCount={commentsMaterial?.commentCount || 0}
        />

        {/* Public Profile Modal (when tapping other author's avatar in Saved items) */}
        <PublicProfileModal
          visible={isPublicProfileVisible}
          userId={publicProfileAuthorId}
          onClose={() => {
            setIsPublicProfileVisible(false);
            setPublicProfileAuthorId(null);
          }}
        />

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
          onSuccess={(_, isRegistration) => {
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
