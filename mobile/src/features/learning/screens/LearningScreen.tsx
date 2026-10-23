import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '@/components/common';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth';
import { useTheme } from '@/theme';
import {
  CategoryPillFilter,
  LearningMaterial,
  ListLearningMaterialsFilter,
} from '../types';
import {
  useCreateLearningMaterial,
  useLearningMaterials,
  useToggleBookmark,
  useToggleLike,
} from '../hooks/useLearning';
import { LearningSearchBar } from '../components/LearningSearchBar';
import { LearningCategoryPills } from '../components/LearningCategoryPills';
import { LearningMaterialCard } from '../components/LearningMaterialCard';
import { LearningCardSkeleton } from '../components/LearningCardSkeleton';
import { LearningDetailModal } from '../components/LearningDetailModal';
import { CreateMaterialModal } from '../components/CreateMaterialModal';
import { LearningVideoPlayerModal } from '../components/LearningVideoPlayerModal';

export function LearningScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();

  // Search and Filter State
  const [searchInputValue, setSearchInputValue] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [isDebouncing, setIsDebouncing] = useState(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<CategoryPillFilter>('All');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [myMaterialsOnly, setMyMaterialsOnly] = useState(false);

  // 3-dot Menu dropdown state
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Modals state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<LearningMaterial | null>(null);
  const [isDetailModalVisible, setIsDetailModalVisible] = useState(false);
  const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
  const [isVideoPlayerVisible, setIsVideoPlayerVisible] = useState(false);
  const [videoPlayerUrl, setVideoPlayerUrl] = useState('');
  const [videoPlayerTitle, setVideoPlayerTitle] = useState('');
  const [videoPlayerAuthor, setVideoPlayerAuthor] = useState('');

  const handlePlayVideo = (material: LearningMaterial) => {
    const streamUrl = material.mediaUrl || material.externalUrl || '';
    setVideoPlayerUrl(streamUrl);
    setVideoPlayerTitle(material.title);
    setVideoPlayerAuthor(material.author?.fullName || material.author?.username || '');
    setIsVideoPlayerVisible(true);
  };

  // Debounced Search Input Handler (5 second gap)
  const handleSearchChange = (text: string) => {
    setSearchInputValue(text);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmed = text.trim();
    if (!trimmed) {
      setActiveSearchQuery('');
      setIsDebouncing(false);
      return;
    }

    setIsDebouncing(true);

    debounceTimerRef.current = setTimeout(() => {
      setActiveSearchQuery(trimmed);
      setIsDebouncing(false);
    }, 5000);
  };

  // Immediate search on pressing Enter / Search button on keyboard
  const handleSearchSubmit = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setIsDebouncing(false);
    setActiveSearchQuery(searchInputValue.trim());
  };

  // Immediate clear
  const handleClearSearch = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setSearchInputValue('');
    setActiveSearchQuery('');
    setIsDebouncing(false);
  };

  // Map Category Pill & Filters to query
  const filter = useMemo<ListLearningMaterialsFilter>(() => {
    const f: ListLearningMaterialsFilter = {
      query: activeSearchQuery || undefined,
      bookmarkedOnly: bookmarkedOnly || undefined,
      userId: myMaterialsOnly && user?.id ? user.id : undefined,
    };

    switch (selectedCategory) {
      case 'PDF':
        f.postType = 'pdf';
        break;
      case 'Videos':
        f.postType = 'video';
        break;
      case 'Notes':
        f.materialCategory = 'lecture_note';
        break;
      case 'Books':
        f.materialCategory = 'textbook';
        break;
      case 'Past Exams':
        f.materialCategory = 'past_exam';
        break;
      case 'All':
      default:
        break;
    }

    return f;
  }, [activeSearchQuery, selectedCategory, bookmarkedOnly, myMaterialsOnly, user?.id]);

  // Data fetching
  const { materials, isLoading, isFetching, isRefetching, refetch } = useLearningMaterials(filter);

  // Mutations
  const toggleLikeMutation = useToggleLike();
  const toggleBookmarkMutation = useToggleBookmark();
  const createMaterialMutation = useCreateLearningMaterial();

  const handleRefresh = useCallback(() => {
    setBookmarkedOnly(false);
    setMyMaterialsOnly(false);
    refetch();
  }, [refetch]);

  const handleSelectCategory = useCallback((category: CategoryPillFilter) => {
    setSelectedCategory(category);
    if (category === 'All') {
      setBookmarkedOnly(false);
      setMyMaterialsOnly(false);
    }
  }, []);

  const handleOpenDetail = (material: LearningMaterial) => {
    setSelectedMaterial(material);
    setIsDetailModalVisible(true);
  };

  // Auth-guarded action triggers
  const handleTriggerCreate = () => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setIsCreateModalVisible(true);
  };

  const handleTriggerBookmarkedFilter = () => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setMyMaterialsOnly(false);
    setBookmarkedOnly((prev) => !prev);
  };

  const handleTriggerMyMaterialsFilter = () => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setBookmarkedOnly(false);
    setMyMaterialsOnly((prev) => !prev);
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

  const showCardSkeletons = isDebouncing || isFetching || (isLoading && materials.length === 0);

  return (
    <ScreenContainer activeItem="Learn">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* Top App Bar Header with 3-dot vertical menu */}
        <View
          style={{
            borderBottomColor: colors.border,
            backgroundColor: colors.surface,
          }}
          className="w-full h-14 justify-between items-center px-4 border-b flex-row"
        >
          <View>
            <Text
              style={{ color: colors.textPrimary }}
              className="text-xl font-bold tracking-tight"
            >
              Learn
            </Text>
          </View>

          {/* 3-dot vertical icon trigger */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setIsMenuOpen(true)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-10 h-10 rounded-full items-center justify-center"
          >
            <Ionicons
              name="ellipsis-vertical"
              size={22}
              color={colors.iconPrimary}
            />
          </TouchableOpacity>
        </View>

        {/* 3-Dot Popup Menu Modal */}
        <Modal
          visible={isMenuOpen}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setIsMenuOpen(false)}
        >
          <Pressable
            onPress={() => setIsMenuOpen(false)}
            className="flex-1 bg-black/35"
          >
            <View
              style={{
                position: 'absolute',
                top: insets.top + 52,
                right: 16,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
                width: 195,
                borderRadius: 16,
                borderWidth: 1,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.25,
                shadowRadius: 10,
                elevation: 8,
                paddingVertical: 6,
              }}
            >
              {/* 1. Create */}
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  handleTriggerCreate();
                }}
                style={({ pressed }) => [
                  {
                    backgroundColor: pressed
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  },
                ]}
                className="flex-row items-center px-4 py-3"
              >
                <Ionicons name="add-circle-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold ml-3"
                >
                  Create
                </Text>
              </Pressable>

              {/* 2. My Materials */}
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  handleTriggerMyMaterialsFilter();
                }}
                style={({ pressed }) => [
                  {
                    backgroundColor: pressed
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  },
                ]}
                className="flex-row items-center px-4 py-3"
              >
                <Ionicons
                  name={myMaterialsOnly ? 'folder' : 'folder-outline'}
                  size={19}
                  color={myMaterialsOnly ? colors.activeText : colors.iconPrimary}
                />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold ml-3"
                >
                  {myMaterialsOnly ? 'Show All' : 'My Materials'}
                </Text>
              </Pressable>

              {/* 3. Find Tutor */}
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  setSelectedCategory('All');
                  setBookmarkedOnly(false);
                  setMyMaterialsOnly(false);
                  setSearchInputValue('Tutor');
                  setActiveSearchQuery('Tutor');
                }}
                style={({ pressed }) => [
                  {
                    backgroundColor: pressed
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  },
                ]}
                className="flex-row items-center px-4 py-3"
              >
                <Ionicons name="school-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold ml-3"
                >
                  Find Tutor
                </Text>
              </Pressable>

              {/* 4. Tech Tutor */}
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  setSelectedCategory('All');
                  setBookmarkedOnly(false);
                  setMyMaterialsOnly(false);
                  setSearchInputValue('Backend');
                  setActiveSearchQuery('Backend');
                }}
                style={({ pressed }) => [
                  {
                    backgroundColor: pressed
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  },
                ]}
                className="flex-row items-center px-4 py-3"
              >
                <Ionicons name="code-slash-outline" size={19} color={colors.iconPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold ml-3"
                >
                  Tech Tutor
                </Text>
              </Pressable>

              {/* 5. Bookmarked */}
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  handleTriggerBookmarkedFilter();
                }}
                style={({ pressed }) => [
                  {
                    backgroundColor: pressed
                      ? isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  },
                ]}
                className="flex-row items-center px-4 py-3"
              >
                <Ionicons
                  name={bookmarkedOnly ? 'bookmark' : 'bookmark-outline'}
                  size={19}
                  color={bookmarkedOnly ? colors.activeText : colors.iconPrimary}
                />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold ml-3"
                >
                  {bookmarkedOnly ? 'Show All' : 'Bookmarked'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Modal>

        {/* Learning Feed FlatList */}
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
              {/* 1. Search Input */}
              <LearningSearchBar
                value={searchInputValue}
                onChangeText={handleSearchChange}
                onSubmit={handleSearchSubmit}
                onClear={handleClearSearch}
              />

              {/* 2. Category Filter Pills */}
              <LearningCategoryPills
                selectedCategory={selectedCategory}
                onSelectCategory={handleSelectCategory}
              />

              {/* Feed Section Title */}
              <View className="px-4 py-2 flex-row items-center justify-between">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-bold"
                >
                  {myMaterialsOnly
                    ? 'My Materials'
                    : bookmarkedOnly
                    ? 'Bookmarked Materials'
                    : activeSearchQuery || searchInputValue
                    ? `Results for "${activeSearchQuery || searchInputValue}"`
                    : 'Learning Resources'}
                </Text>
                {showCardSkeletons ? (
                  <Text
                    style={{ color: colors.textTertiary }}
                    className="text-xs font-medium"
                  >
                    Searching...
                  </Text>
                ) : null}
              </View>

              {/* Card Skeletons while searching / loading */}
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
              onPress={() => handleOpenDetail(item)}
              onLikePress={() => handleToggleLike(item.id)}
              onBookmarkPress={() => handleToggleBookmark(item.id)}
              onDownloadPress={() => {
                if (item.postType === 'video') {
                  handlePlayVideo(item);
                } else {
                  handleOpenDetail(item);
                }
              }}
            />
          )}
          ListEmptyComponent={
            showCardSkeletons ? null : (
              <View className="py-16 px-6 items-center justify-center">
                <View
                  style={{ backgroundColor: colors.surfaceElevated }}
                  className="w-16 h-16 rounded-full items-center justify-center mb-3"
                >
                  <Ionicons
                    name="book-outline"
                    size={32}
                    color={colors.textTertiary}
                  />
                </View>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-bold mb-1 text-center"
                >
                  {myMaterialsOnly ? 'No materials uploaded yet' : 'No materials found'}
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs text-center leading-relaxed mb-4 max-w-xs"
                >
                  {myMaterialsOnly
                    ? 'Materials you upload and publish will appear here.'
                    : bookmarkedOnly
                    ? "You haven't bookmarked any study materials yet."
                    : 'Try checking your spelling or adjusting your category filters.'}
                </Text>
                {(activeSearchQuery || searchInputValue || selectedCategory !== 'All' || bookmarkedOnly || myMaterialsOnly) && (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      handleClearSearch();
                      setSelectedCategory('All');
                      setBookmarkedOnly(false);
                      setMyMaterialsOnly(false);
                    }}
                    style={{ backgroundColor: colors.surfaceElevated, borderColor: colors.border }}
                    className="px-4 py-2 rounded-xl border"
                  >
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-xs font-semibold"
                    >
                      Clear Filters
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )
          }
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

        {/* Upload / Share Material Modal */}
        <CreateMaterialModal
          visible={isCreateModalVisible}
          onClose={() => setIsCreateModalVisible(false)}
          onSubmit={handleCreateSubmit}
          isLoading={createMaterialMutation.isPending}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}

export default LearningScreen;
