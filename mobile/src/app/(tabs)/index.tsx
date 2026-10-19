import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenContainer, TopBar } from '@/components';
import {
  Announcement,
  AnnouncementsCarousel,
  AnnouncementsModal,
  FeedHeader,
  FeedPost,
  FeedPostCard,
  HomeFeedSkeleton,
  homeService,
  SearchScreen,
} from '@/features/home';
import { useTheme } from '@/theme';

export default function HomeScreen() {
  const { isDark, colors } = useTheme();
  const flatListRef = useRef<FlatList<FeedPost>>(null);

  // Feed State
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedCategory, setFeedCategory] = useState<'For you' | 'Following'>('For you');

  // Search Screen & Announcements Modal state
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [isAnnouncementsModalVisible, setIsAnnouncementsModalVisible] = useState(false);
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);

  // Initial Load
  const loadFeedData = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await homeService.fetchHomeFeed();
      setAnnouncements(data.announcements);
      setPosts(data.posts);
    } catch (err) {
      console.error('[HomeScreen] Error fetching home feed:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeedData();
  }, [loadFeedData]);

  // Pull-to-refresh
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await homeService.fetchHomeFeed();
      setAnnouncements(data.announcements);
      setPosts(data.posts);
    } catch (err) {
      console.error('[HomeScreen] Error refreshing home feed:', err);
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Scroll to top & Refresh feed when user clicks TopBar title "TemariCom"
  const handleScrollToTopAndRefresh = useCallback(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    handleRefresh();
  }, [handleRefresh]);

  // When user selects a post from SearchScreen: close search and scroll directly to that post
  const handleSelectPostFromSearch = useCallback(
    (postId: string) => {
      setIsSearchVisible(false);
      const targetIndex = posts.findIndex((p) => p.id === postId);

      if (targetIndex !== -1) {
        setHighlightedPostId(postId);

        // Smoothly scroll to the target post once modal starts dismissing
        setTimeout(() => {
          flatListRef.current?.scrollToIndex({
            index: targetIndex,
            animated: true,
            viewPosition: 0.08,
          });
        }, 180);

        // Clear highlight border after 3.5 seconds
        setTimeout(() => {
          setHighlightedPostId(null);
        }, 3500);
      }
    },
    [posts]
  );

  // Optimistic Like
  const handleLike = useCallback(
    async (postId: string) => {
      const postIndex = posts.findIndex((p) => p.id === postId);
      if (postIndex === -1) return;

      const currentPost = posts[postIndex];
      const nextLiked = !currentPost.isLiked;
      const delta = nextLiked ? 1 : -1;

      // Optimistic update
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                isLiked: nextLiked,
                likesCount: Math.max(0, p.likesCount + delta),
              }
            : p
        )
      );

      try {
        await homeService.toggleLikePost(postId, currentPost.isLiked);
      } catch (err) {
        // Rollback on error
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? currentPost : p))
        );
      }
    },
    [posts]
  );

  // Optimistic Bookmark
  const handleBookmark = useCallback(
    async (postId: string) => {
      const postIndex = posts.findIndex((p) => p.id === postId);
      if (postIndex === -1) return;

      const currentPost = posts[postIndex];
      const nextBookmarked = !currentPost.isBookmarked;

      // Optimistic update
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, isBookmarked: nextBookmarked } : p
        )
      );

      try {
        await homeService.toggleBookmarkPost(postId, currentPost.isBookmarked);
      } catch (err) {
        // Rollback on error
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? currentPost : p))
        );
      }
    },
    [posts]
  );

  // Optimistic Repost
  const handleRepost = useCallback(
    async (postId: string) => {
      const postIndex = posts.findIndex((p) => p.id === postId);
      if (postIndex === -1) return;

      const currentPost = posts[postIndex];
      const nextReposted = !currentPost.isReposted;
      const delta = nextReposted ? 1 : -1;

      // Optimistic update
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                isReposted: nextReposted,
                repostsCount: Math.max(0, p.repostsCount + delta),
              }
            : p
        )
      );

      try {
        await homeService.toggleRepostPost(postId, !!currentPost.isReposted);
      } catch (err) {
        // Rollback on error
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? currentPost : p))
        );
      }
    },
    [posts]
  );

  // Compute posts filtered by selected category (For you vs Following)
  const displayedPosts = useMemo(() => {
    if (feedCategory === 'Following') {
      const followingPosts = posts.filter((p) => p.author.isFollowing);
      return followingPosts.length > 0 ? followingPosts : posts;
    }
    return posts;
  }, [posts, feedCategory]);

  // Header Component containing Announcements Carousel + FeedHeader
  const renderListHeader = useCallback(() => {
    return (
      <View className="pt-2">
        {/* Announcements Carousel (matching Image 1) */}
        <AnnouncementsCarousel
          announcements={announcements}
          onAnnouncementPress={(ann) => {
            console.log('[HomeScreen] Pressed announcement:', ann.title);
          }}
          onSeeAllPress={() => {
            setIsAnnouncementsModalVisible(true);
          }}
        />

        {/* Feed Header with Posts title & For You / Following tabs */}
        <FeedHeader
          activeCategory={feedCategory}
          onCategoryChange={setFeedCategory}
        />
      </View>
    );
  }, [announcements, feedCategory, isDark, colors]);

  const renderPostItem = useCallback(
    ({ item }: { item: FeedPost }) => (
      <FeedPostCard
        post={item}
        onLike={handleLike}
        onBookmark={handleBookmark}
        onRepost={handleRepost}
        onComment={(id) => console.log('[HomeScreen] Comment:', id)}
        onShare={(id) => {
          console.log('[HomeScreen] Share:', id);
          homeService.sharePost(id).catch(() => {});
        }}
        onOptionsPress={(id) => console.log('[HomeScreen] Options:', id)}
        isHighlighted={item.id === highlightedPostId}
      />
    ),
    [handleLike, handleBookmark, handleRepost, highlightedPostId, isDark, colors]
  );

  return (
    <ScreenContainer activeItem="Home">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1 bg-background-light dark:bg-background"
      >
        {/* Navigation TopBar */}
        <TopBar
          title="TemariCom"
          notificationCount={3}
          onTitlePress={handleScrollToTopAndRefresh}
          onSearchPress={() => setIsSearchVisible(true)}
          onNotificationsPress={() =>
            console.log('[HomeScreen] Notifications pressed')
          }
        />

        {/* Fullscreen Search Screen Modal */}
        <SearchScreen
          visible={isSearchVisible}
          onClose={() => setIsSearchVisible(false)}
          onSelectPost={handleSelectPostFromSearch}
          posts={posts}
        />

        {/* Fullscreen Announcements See All Modal with Return Option */}
        <AnnouncementsModal
          visible={isAnnouncementsModalVisible}
          onClose={() => setIsAnnouncementsModalVisible(false)}
          announcements={announcements}
          onAnnouncementPress={(ann) => {
            console.log('[HomeScreen] Modal announcement pressed:', ann.title);
          }}
        />

        {/* Content: Skeleton Loader while initial data is fetching, or FlatList once loaded */}
        {isLoading && posts.length === 0 ? (
          <HomeFeedSkeleton />
        ) : (
          <FlatList
            ref={flatListRef}
            data={displayedPosts}
            extraData={[isDark, feedCategory]}
            keyExtractor={(item) => item.id}
            renderItem={renderPostItem}
            ListHeaderComponent={renderListHeader}
            contentContainerStyle={{ paddingBottom: 28 }}
            showsVerticalScrollIndicator={false}
            onScrollToIndexFailed={(info) => {
              flatListRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              });
            }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={isDark ? '#F2F3F5' : '#17191D'}
                colors={['#EF4444', '#3B82F6']}
              />
            }
          />
        )}
      </SafeAreaView>
    </ScreenContainer>
  );
}
