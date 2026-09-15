import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenContainer, TopBar } from '@/components';
import {
  FeedHeader,
  FeedPost,
  FeedPostCard,
  HomeFeedSkeleton,
  homeService,
  OpportunitiesCarousel,
  Opportunity,
  QuickAccessSection,
  QuickAccessStory,
  SearchScreen,
} from '@/features/home';
import { useTheme } from '@/theme';

export default function HomeScreen() {
  const { isDark } = useTheme();
  const flatListRef = useRef<FlatList<FeedPost>>(null);

  // Feed State
  const [stories, setStories] = useState<QuickAccessStory[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sortBy, setSortBy] = useState('Most relevant');

  // Search Screen & Highlight state
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);

  // Initial Load
  const loadFeedData = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await homeService.fetchHomeFeed();
      setStories(data.stories);
      setOpportunities(data.opportunities);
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
      setStories(data.stories);
      setOpportunities(data.opportunities);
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

  // Header Component containing QuickAccess + OpportunitiesCarousel + FeedHeader
  const renderListHeader = useCallback(() => {
    return (
      <View className="pt-2">
        {/* Quick Access Stories */}
        <QuickAccessSection
          stories={stories}
          onStoryPress={(story) => {
            console.log('[HomeScreen] Pressed story:', story.title);
          }}
          onCreatePress={() => {
            console.log('[HomeScreen] Pressed Create');
          }}
        />

        {/* Official & Opportunities Carousel */}
        <OpportunitiesCarousel
          opportunities={opportunities}
          onOpportunityPress={(opp) => {
            console.log('[HomeScreen] Pressed opportunity:', opp.title);
          }}
          onSeeAllPress={() => {
            console.log('[HomeScreen] Pressed See all opportunities');
          }}
        />

        {/* Feed Header */}
        <FeedHeader
          sortBy={sortBy}
          onSortPress={() => {
            setSortBy((prev) =>
              prev === 'Most relevant' ? 'Latest' : 'Most relevant'
            );
          }}
        />
      </View>
    );
  }, [stories, opportunities, sortBy]);

  const renderPostItem = useCallback(
    ({ item }: { item: FeedPost }) => (
      <FeedPostCard
        post={item}
        onLike={handleLike}
        onBookmark={handleBookmark}
        onComment={(id) => console.log('[HomeScreen] Comment:', id)}
        onRepost={(id) => console.log('[HomeScreen] Repost:', id)}
        onShare={(id) => console.log('[HomeScreen] Share:', id)}
        onOptionsPress={(id) => console.log('[HomeScreen] Options:', id)}
        isHighlighted={item.id === highlightedPostId}
      />
    ),
    [handleLike, handleBookmark, highlightedPostId]
  );

  return (
    <ScreenContainer activeItem="Home">
      <SafeAreaView
        edges={['top']}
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

        {/* Fullscreen YouTube-Style Animated Search Screen Modal */}
        <SearchScreen
          visible={isSearchVisible}
          onClose={() => setIsSearchVisible(false)}
          onSelectPost={handleSelectPostFromSearch}
          posts={posts}
          stories={stories}
        />

        {/* Content: Skeleton Loader while initial data is fetching, or FlatList once loaded */}
        {isLoading && posts.length === 0 ? (
          <HomeFeedSkeleton />
        ) : (
          <FlatList
            ref={flatListRef}
            data={posts}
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
