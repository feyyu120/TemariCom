import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/common';
import { TopBar } from '@/components/navigation/TopBar';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth';
import { useNotifications } from '@/features/notification';
import { PublicProfileModal } from '@/features/profiles';
import {
  Announcement,
  AnnouncementsCarousel,
  AnnouncementsModal,
  FeedHeader,
  MaterialFilterType,
  MOCK_ANNOUNCEMENTS,
  SearchScreen,
  TikTokCommentsModal,
} from '@/features/home';
import { useTheme } from '@/theme';
import { useQueryClient } from '@tanstack/react-query';
import {
  LearningMaterial,
  ListLearningMaterialsFilter,
} from '../types';
import {
  learningQueryKeys,
  useCreateLearningMaterial,
  useLearningMaterials,
  useToggleBookmark,
  useToggleLike,
} from '../hooks/useLearning';
import { LearningMaterialCard } from '../components/LearningMaterialCard';
import { LearningCardSkeleton } from '../components/LearningCardSkeleton';
import { LearningDetailModal } from '../components/LearningDetailModal';
import { CreateMaterialModal } from '../components/CreateMaterialModal';
import { LearningVideoPlayerModal } from '../components/LearningVideoPlayerModal';

export function LearningScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors, isDark } = useTheme();
  const { isAuthenticated, user } = useAuth();
  const { unreadCount: notificationUnreadCount } = useNotifications();

  // Announcements State
  const [announcements, setAnnouncements] = useState<Announcement[]>(MOCK_ANNOUNCEMENTS);
  const [isAnnouncementsModalVisible, setIsAnnouncementsModalVisible] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);

  // Search Screen Modal State (triggered by TopBar search icon)
  const [isSearchVisible, setIsSearchVisible] = useState(false);

  // Dropdown Filter State: 'All' | 'Photos' | 'PDFs' | 'Videos' (Default: 'All')
  const [activeFilter, setActiveFilter] = useState<MaterialFilterType>('All');

  // Modals state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<LearningMaterial | null>(null);
  const [isDetailModalVisible, setIsDetailModalVisible] = useState(false);
  const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
  const [isVideoPlayerVisible, setIsVideoPlayerVisible] = useState(false);
  const [videoPlayerUrl, setVideoPlayerUrl] = useState('');
  const [videoPlayerTitle, setVideoPlayerTitle] = useState('');
  const [videoPlayerAuthor, setVideoPlayerAuthor] = useState('');
  const [activeCommentMaterialId, setActiveCommentMaterialId] = useState<string | null>(null);
  const [activeCommentMaterialTitle, setActiveCommentMaterialTitle] = useState<string>('');
  const [activeCommentCount, setActiveCommentCount] = useState<number>(0);

  // Public Profile Modal state
  const [selectedAuthorId, setSelectedAuthorId] = useState<string | null>(null);
  const [isPublicProfileVisible, setIsPublicProfileVisible] = useState(false);

  const handleAuthorPress = (authorId: string) => {
    if (user && user.id && user.id === authorId) {
      // Own profile -> navigate to own Profile tab
      router.push('/(tabs)/profile');
      return;
    }
    // Other student's profile -> show PublicProfileModal with real data
    setSelectedAuthorId(authorId);
    setIsPublicProfileVisible(true);
  };

  const handlePlayVideo = (material: LearningMaterial) => {
    const streamUrl = material.mediaUrl || material.externalUrl || '';
    setVideoPlayerUrl(streamUrl);
    setVideoPlayerTitle(material.title);
    setVideoPlayerAuthor(material.author?.fullName || material.author?.username || '');
    setIsVideoPlayerVisible(true);
  };

  // Map Dropdown Selection to Backend Query PostType
  const filter = useMemo<ListLearningMaterialsFilter>(() => {
    const f: ListLearningMaterialsFilter = {};
    if (activeFilter === 'Photos') {
      f.postType = 'photo';
    } else if (activeFilter === 'PDFs') {
      f.postType = 'pdf';
    } else if (activeFilter === 'Videos') {
      f.postType = 'video';
    }
    return f;
  }, [activeFilter]);

  // Backend Data Fetching via React Query hook
  const { materials, isLoading, isFetching, isRefetching, refetch } = useLearningMaterials(filter);

  // Mutations
  const toggleLikeMutation = useToggleLike();
  const toggleBookmarkMutation = useToggleBookmark();
  const createMaterialMutation = useCreateLearningMaterial();

  const handleRefresh = useCallback(() => {
    if (isRefetching || isFetching) return;
    void refetch();
  }, [isRefetching, isFetching, refetch]);

  const handleOpenDetail = (material: LearningMaterial) => {
    setSelectedMaterial(material);
    setIsDetailModalVisible(true);
  };

  const handleToggleLike = (id: string) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }

    toggleLikeMutation.mutate(id);
    if (selectedMaterial && selectedMaterial.id === id) {
      setSelectedMaterial((prev) =>
        prev
          ? {
              ...prev,
              isLikedByCaller: !prev.isLikedByCaller,
              likeCount: !prev.isLikedByCaller ? prev.likeCount + 1 : Math.max(0, prev.likeCount - 1),
            }
          : null
      );
    }
  };

  const handleToggleBookmark = (id: string) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }

    toggleBookmarkMutation.mutate(id);
    if (selectedMaterial && selectedMaterial.id === id) {
      setSelectedMaterial((prev) =>
        prev
          ? {
              ...prev,
              isBookmarkedByMe: !prev.isBookmarkedByMe,
              bookmarkCount: !prev.isBookmarkedByMe ? prev.bookmarkCount + 1 : Math.max(0, prev.bookmarkCount - 1),
            }
          : null
      );
    }
  };

  const handleCreateSubmit = async (payload: any) => {
    await createMaterialMutation.mutateAsync(payload);
  };

  const showCardSkeletons = isLoading && materials.length === 0;

  return (
    <ScreenContainer activeItem="Home">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* Navigation TopBar (Drawer Menu + TemariCom + Search & Notifications on top right, NO 3-dot) */}
        <TopBar
          onSearchPress={() => setIsSearchVisible(true)}
          onNotificationsPress={() => router.push('/notifications' as any)}
          notificationCount={notificationUnreadCount}
        />

        {/* Posts Feed FlatList */}
        <FlatList
          data={showCardSkeletons ? [] : materials}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 80 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={handleRefresh}
              tintColor={isDark ? '#F2F3F5' : '#17191D'}
            />
          }
          ListHeaderComponent={
            <View>
              {/* 1. Official Announcements Carousel */}
              <AnnouncementsCarousel
                announcements={announcements}
                onAnnouncementPress={(ann) => {
                  setSelectedAnnouncement(ann);
                  setIsAnnouncementsModalVisible(true);
                }}
                onSeeAllPress={() => {
                  setIsAnnouncementsModalVisible(true);
                }}
              />

              {/* 2. Feed Header with Dropdown (Say POSTS, All, Photos, PDFs, Videos - default All) */}
              <FeedHeader
                title="Posts"
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
              />

              {/* Skeletons while loading */}
              {showCardSkeletons && (
                <View className="pt-1">
                  <LearningCardSkeleton />
                  <LearningCardSkeleton />
                  <LearningCardSkeleton />
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <LearningMaterialCard
              material={item}
              commentsCount={item.commentCount}
              onPress={() => handleOpenDetail(item)}
              onAuthorPress={handleAuthorPress}
              onLikePress={() => handleToggleLike(item.id)}
              onBookmarkPress={() => handleToggleBookmark(item.id)}
              onAuthRequired={() => setIsAuthModalOpen(true)}
              onCommentsPress={() => {
                setActiveCommentMaterialId(item.id);
                setActiveCommentMaterialTitle(item.title);
                setActiveCommentCount(item.commentCount || 0);
              }}
            />
          )}
          ListEmptyComponent={
            showCardSkeletons ? undefined : (
              <View className="py-16 px-6 items-center justify-center">
                <View
                  style={{ backgroundColor: colors.surfaceElevated }}
                  className="w-16 h-16 rounded-full items-center justify-center mb-3"
                >
                  <Ionicons
                    name="book-outline"
                    size={32}
                    color={colors.iconSecondary}
                  />
                </View>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-bold text-center mb-1"
                >
                  No posts found
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs text-center leading-relaxed max-w-[260px]"
                >
                  No posts available for this filter yet. Check back soon or be the first to share one!
                </Text>
              </View>
            )
          }
        />

        {/* Fullscreen Search Modal connected to Backend */}
        <SearchScreen
          visible={isSearchVisible}
          onClose={() => setIsSearchVisible(false)}
          onSelectMaterial={(material) => {
            setIsSearchVisible(false);
            setSelectedMaterial(material);
            setIsDetailModalVisible(true);
          }}
        />

        {/* Auth Modal for Unauthenticated Users */}
        <AuthModal
          visible={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          initialStep="login"
        />

        {/* Detailed Modal Bottom Sheet */}
        <LearningDetailModal
          visible={isDetailModalVisible}
          material={selectedMaterial}
          onClose={() => {
            setIsDetailModalVisible(false);
            setSelectedMaterial(null);
          }}
          onToggleLike={() => {
            if (selectedMaterial) handleToggleLike(selectedMaterial.id);
          }}
          onToggleBookmark={() => {
            if (selectedMaterial) handleToggleBookmark(selectedMaterial.id);
          }}
          onPlayVideo={(mat) => {
            handlePlayVideo(mat);
          }}
          onAuthRequired={() => setIsAuthModalOpen(true)}
        />

        {/* In-App Video Player Modal */}
        <LearningVideoPlayerModal
          visible={isVideoPlayerVisible}
          videoUrl={videoPlayerUrl}
          title={videoPlayerTitle}
          authorName={videoPlayerAuthor}
          onClose={() => {
            setIsVideoPlayerVisible(false);
            setVideoPlayerUrl('');
          }}
        />

        {/* Fullscreen Announcements See All Modal */}
        <AnnouncementsModal
          visible={isAnnouncementsModalVisible}
          onClose={() => {
            setIsAnnouncementsModalVisible(false);
            setSelectedAnnouncement(null);
          }}
          announcements={announcements}
          onAnnouncementPress={(ann) => {
            setSelectedAnnouncement(ann);
          }}
        />

        {/* TikTok Style Comments Modal for Posts / Learning Materials */}
        <TikTokCommentsModal
          visible={Boolean(activeCommentMaterialId)}
          onClose={() => setActiveCommentMaterialId(null)}
          postId={activeCommentMaterialId}
          postTitleOrAuthor={activeCommentMaterialTitle}
          totalCommentsCount={activeCommentCount}
          onAuthRequired={() => setIsAuthModalOpen(true)}
          onCommentAdded={(commentMaterialId) => {
            setActiveCommentCount((prev) => prev + 1);
            queryClient.setQueriesData<LearningMaterial[]>(
              { queryKey: learningQueryKeys.lists() },
              (old) => {
                if (!old) return old;
                return old.map((m) =>
                  m.id === commentMaterialId
                    ? { ...m, commentCount: (m.commentCount || 0) + 1 }
                    : m
                );
              }
            );
            if (selectedMaterial && selectedMaterial.id === commentMaterialId) {
              setSelectedMaterial((prev) =>
                prev ? { ...prev, commentCount: (prev.commentCount || 0) + 1 } : prev
              );
            }
          }}
        />

        {/* Upload / Share Material Modal */}
        <CreateMaterialModal
          visible={isCreateModalVisible}
          onClose={() => setIsCreateModalVisible(false)}
          onSubmit={handleCreateSubmit}
          isLoading={createMaterialMutation.isPending}
        />

        {/* Public Poster Profile Modal */}
        <PublicProfileModal
          visible={isPublicProfileVisible}
          userId={selectedAuthorId}
          onClose={() => {
            setIsPublicProfileVisible(false);
            setSelectedAuthorId(null);
          }}
          onPostPress={(material) => {
            setSelectedMaterial(material);
            setIsDetailModalVisible(true);
          }}
          onAuthRequired={() => setIsAuthModalOpen(true)}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}

export default LearningScreen;
