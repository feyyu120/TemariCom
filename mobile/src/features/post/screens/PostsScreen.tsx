import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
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
  MOCK_ANNOUNCEMENTS,
  PostFilterType,
  SearchScreen,
  TikTokCommentsModal,
} from '@/features/home';
import { useTheme } from '@/theme';
import { useQueryClient } from '@tanstack/react-query';
import {
  ListPostsFilter,
  Post,
} from '../types';
import {
  postQueryKeys,
  usePosts,
  useToggleBookmark,
  useToggleLike,
} from '../hooks/usePosts';
import { PostCard } from '../components/PostCard';
import { PostCardSkeleton } from '../components/PostCardSkeleton';
import { PostDetailModal } from '../components/PostDetailModal';
import { PostVideoPlayerModal } from '../components/PostVideoPlayerModal';

export function PostsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors, isDark } = useTheme();
  const { isAuthenticated, user } = useAuth();
  const { unreadCount: notificationUnreadCount } = useNotifications();
  const flatListRef = useRef<FlatList<Post>>(null);

  // Announcements State
  const [announcements] = useState<Announcement[]>(MOCK_ANNOUNCEMENTS);
  const [isAnnouncementsModalVisible, setIsAnnouncementsModalVisible] = useState(false);
  const [, setSelectedAnnouncement] = useState<Announcement | null>(null);

  // Search Screen Modal State (triggered by TopBar search icon)
  const [isSearchVisible, setIsSearchVisible] = useState(false);

  // Dropdown Filter State: 'All' | 'Photos' | 'PDFs' | 'Videos' (Default: 'All')
  const [activeFilter, setActiveFilter] = useState<PostFilterType>('All');

  // Modals state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [isDetailModalVisible, setIsDetailModalVisible] = useState(false);
  const [isVideoPlayerVisible, setIsVideoPlayerVisible] = useState(false);
  const [videoPlayerUrl, setVideoPlayerUrl] = useState('');
  const [videoPlayerTitle, setVideoPlayerTitle] = useState('');
  const [videoPlayerAuthor, setVideoPlayerAuthor] = useState('');
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [activeCommentPostTitle, setActiveCommentPostTitle] = useState<string>('');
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

  const handlePlayVideo = (post: Post) => {
    const streamUrl = post.mediaUrl || post.externalUrl || '';
    setVideoPlayerUrl(streamUrl);
    setVideoPlayerTitle(post.title);
    setVideoPlayerAuthor(post.author?.fullName || post.author?.username || '');
    setIsVideoPlayerVisible(true);
  };

  // Map Dropdown Selection to Backend Query PostType
  const filter = useMemo<ListPostsFilter>(() => {
    const f: ListPostsFilter = {};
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
  const { posts, isLoading, isFetching, isRefetching, error, refetch } = usePosts(filter);

  // Mutations
  const toggleLikeMutation = useToggleLike();
  const toggleBookmarkMutation = useToggleBookmark();

  const handleRefresh = useCallback(() => {
    if (isRefetching || isFetching) return;
    void refetch();
  }, [isRefetching, isFetching, refetch]);

  const handleTitlePress = useCallback(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    if (activeFilter !== 'All') {
      setActiveFilter('All');
      return;
    }
    if (!isRefetching && !isFetching) {
      void refetch();
    }
  }, [activeFilter, isRefetching, isFetching, refetch]);

  const handleOpenDetail = (post: Post) => {
    setSelectedPost(post);
    setIsDetailModalVisible(true);
  };

  const handleToggleLike = (id: string) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }

    toggleLikeMutation.mutate(id);
    if (selectedPost && selectedPost.id === id) {
      setSelectedPost((prev) =>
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
    if (selectedPost && selectedPost.id === id) {
      setSelectedPost((prev) =>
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

  const showCardSkeletons = isLoading && posts.length === 0;

  return (
    <ScreenContainer activeItem="Home">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* Navigation TopBar (Drawer Menu + TemariCom + Search & Notifications on top right, NO 3-dot) */}
        <TopBar
          onTitlePress={handleTitlePress}
          onSearchPress={() => setIsSearchVisible(true)}
          onNotificationsPress={() => router.push('/notifications' as any)}
          notificationCount={notificationUnreadCount}
        />

        {/* Posts Feed FlatList */}
        <FlatList
          ref={flatListRef}
          data={showCardSkeletons ? [] : posts}
          extraData={isDark}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          initialNumToRender={5}
          maxToRenderPerBatch={4}
          windowSize={5}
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
                  <PostCardSkeleton />
                  <PostCardSkeleton />
                  <PostCardSkeleton />
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <PostCard
              post={item}
              commentsCount={item.commentCount}
              onPress={() => handleOpenDetail(item)}
              onAuthorPress={handleAuthorPress}
              onLikePress={() => handleToggleLike(item.id)}
              onBookmarkPress={() => handleToggleBookmark(item.id)}
              onAuthRequired={() => setIsAuthModalOpen(true)}
              onCommentsPress={() => {
                setActiveCommentPostId(item.id);
                setActiveCommentPostTitle(item.title);
                setActiveCommentCount(item.commentCount || 0);
              }}
            />
          )}
          ListEmptyComponent={
            showCardSkeletons ? undefined : error ? (
              <View className="py-16 px-6 items-center justify-center">
                <View
                  style={{ backgroundColor: colors.surfaceElevated }}
                  className="w-16 h-16 rounded-full items-center justify-center mb-3"
                >
                  <Ionicons
                    name="cloud-offline-outline"
                    size={32}
                    color={colors.iconSecondary}
                  />
                </View>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-bold text-center mb-1"
                >
                  Could not load posts
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs text-center leading-relaxed max-w-[260px] mb-4"
                >
                  {error instanceof Error ? error.message : 'Unable to reach server. Please try again.'}
                </Text>
                <Pressable
                  onPress={handleRefresh}
                  style={{ backgroundColor: colors.surfaceElevated, borderColor: colors.border }}
                  className="px-4 py-2 rounded-xl border active:opacity-75"
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading posts"
                >
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold">
                    Retry
                  </Text>
                </Pressable>
              </View>
            ) : (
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
          onSelectFeedPost={(post) => {
            setIsSearchVisible(false);
            setSelectedPost(post);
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
        <PostDetailModal
          visible={isDetailModalVisible}
          post={selectedPost}
          onClose={() => {
            setIsDetailModalVisible(false);
            setSelectedPost(null);
          }}
          onToggleLike={() => {
            if (selectedPost) handleToggleLike(selectedPost.id);
          }}
          onToggleBookmark={() => {
            if (selectedPost) handleToggleBookmark(selectedPost.id);
          }}
          onPlayVideo={(p) => {
            handlePlayVideo(p);
          }}
          onAuthRequired={() => setIsAuthModalOpen(true)}
        />

        {/* In-App Video Player Modal */}
        <PostVideoPlayerModal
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

        {/* TikTok Style Comments Modal for Posts */}
        <TikTokCommentsModal
          visible={Boolean(activeCommentPostId)}
          onClose={() => setActiveCommentPostId(null)}
          postId={activeCommentPostId}
          postTitleOrAuthor={activeCommentPostTitle}
          totalCommentsCount={activeCommentCount}
          onAuthRequired={() => setIsAuthModalOpen(true)}
          onCommentAdded={(commentPostId) => {
            setActiveCommentCount((prev) => prev + 1);
            queryClient.setQueriesData<Post[]>(
              { queryKey: postQueryKeys.lists() },
              (old) => {
                if (!old) return old;
                return old.map((m) =>
                  m.id === commentPostId
                    ? { ...m, commentCount: (m.commentCount || 0) + 1 }
                    : m
                );
              }
            );
            if (selectedPost && selectedPost.id === commentPostId) {
              setSelectedPost((prev) =>
                prev ? { ...prev, commentCount: (prev.commentCount || 0) + 1 } : prev
              );
            }
          }}
        />

        {/* Public Poster Profile Modal */}
        <PublicProfileModal
          visible={isPublicProfileVisible}
          userId={selectedAuthorId}
          onClose={() => {
            setIsPublicProfileVisible(false);
            setSelectedAuthorId(null);
          }}
          onPostPress={(post) => {
            setSelectedPost(post);
            setIsDetailModalVisible(true);
          }}
          onAuthRequired={() => setIsAuthModalOpen(true)}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}

export default PostsScreen;
