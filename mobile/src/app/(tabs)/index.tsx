import React, { useCallback, useEffect, useState } from 'react';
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
} from '@/features/home';

import { useTheme } from '@/theme';

export default function HomeScreen() {
  const { isDark } = useTheme();

  // State
  const [stories, setStories] = useState<QuickAccessStory[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sortBy, setSortBy] = useState('Most relevant');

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
      />
    ),
    [handleLike, handleBookmark]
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
          onSearchPress={() => console.log('[HomeScreen] Search pressed')}
          onNotificationsPress={() =>
            console.log('[HomeScreen] Notifications pressed')
          }
        />

        {/* Content: Skeleton Loader while initial data is fetching, or FlatList once loaded */}
        {isLoading && posts.length === 0 ? (
          <HomeFeedSkeleton />
        ) : (
          <FlatList
            data={posts}
            keyExtractor={(item) => item.id}
            renderItem={renderPostItem}
            ListHeaderComponent={renderListHeader}
            contentContainerStyle={{ paddingBottom: 28 }}
            showsVerticalScrollIndicator={false}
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

