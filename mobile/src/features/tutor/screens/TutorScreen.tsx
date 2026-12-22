import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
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
import { Conversation, DirectChatModal, chatApiService } from '@/features/chat';
import { useInAppToast } from '@/context';
import { useTheme } from '@/theme';
import {
  CreateTutorProfileInput,
  ListTutorsFilter,
  Tutor,
  TutoringType,
} from '../types';
import {
  useMyTutorProfile,
  useRegisterTutor,
  useTutors,
} from '../hooks/useTutor';
import { BecomeTutorBanner } from '../components/BecomeTutorBanner';
import { TutorCard } from '../components/TutorCard';
import { TutorSearchBar } from '../components/TutorSearchBar';
import { TutorFilterBar } from '../components/TutorFilterBar';
import { TutorCardSkeleton } from '../components/TutorCardSkeleton';
import { TutorDetailModal } from '../components/TutorDetailModal';
import { TutorFilterModal } from '../components/TutorFilterModal';
import { ApplyTutorModal } from '../components/ApplyTutorModal';

export function TutorScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();
  const currentUserId = user?.id;
  const { showSystemToast } = useInAppToast();

  // Search and Filter State
  const [searchInputValue, setSearchInputValue] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [isDebouncing, setIsDebouncing] = useState(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [selectedDelivery, setSelectedDelivery] = useState<TutoringType | 'all'>('all');
  const [extraFilter, setExtraFilter] = useState<Partial<ListTutorsFilter>>({
    sortBy: 'rating',
  });
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [selectedTutor, setSelectedTutor] = useState<Tutor | null>(null);
  const [isDetailModalVisible, setIsDetailModalVisible] = useState(false);
  const [isApplyModalVisible, setIsApplyModalVisible] = useState(false);
  const [isFilterModalVisible, setIsFilterModalVisible] = useState(false);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [isChatModalVisible, setIsChatModalVisible] = useState(false);
  const [isOpeningDM, setIsOpeningDM] = useState(false);

  // Debounced search input handler (350ms)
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
      setCurrentPage(1);
    }, 350);
  };

  const handleSearchSubmit = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setIsDebouncing(false);
    setActiveSearchQuery(searchInputValue.trim());
    setCurrentPage(1);
  };

  const handleClearSearch = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setSearchInputValue('');
    setActiveSearchQuery('');
    setIsDebouncing(false);
    setCurrentPage(1);
  };

  // Filter query parameters
  const queryFilter = useMemo<ListTutorsFilter>(() => {
    return {
      query: activeSearchQuery || undefined,
      tutoringType: selectedDelivery !== 'all' ? selectedDelivery : undefined,
      minRating: extraFilter.minRating,
      pricingType: extraFilter.pricingType,
      maxRate: extraFilter.maxRate,
      sortBy: (extraFilter.sortBy as any) || 'rating',
      page: currentPage,
      limit: 20,
    };
  }, [activeSearchQuery, selectedDelivery, extraFilter, currentPage]);

  // Data fetching
  const { tutors, isLoading, isRefetching, error, refetch } = useTutors(queryFilter);
  const { data: myTutorProfile } = useMyTutorProfile(isAuthenticated);

  // Mutations
  const registerTutorMutation = useRegisterTutor();

  const handleRefresh = useCallback(() => {
    setCurrentPage(1);
    refetch();
  }, [refetch]);

  // Check active filter count
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (extraFilter.minRating) count++;
    if (extraFilter.pricingType && extraFilter.pricingType !== 'all') count++;
    if (extraFilter.maxRate) count++;
    if (extraFilter.sortBy && extraFilter.sortBy !== 'rating') count++;
    return count;
  }, [extraFilter]);

  // Card & Action Handlers
  const handleOpenDetail = (tutor: Tutor) => {
    setSelectedTutor(tutor);
    setIsDetailModalVisible(true);
  };

  const handleMessageTutor = useCallback(
    async (tutor: Tutor) => {
      if (isOpeningDM) return;

      if (!isAuthenticated) {
        setIsDetailModalVisible(false);
        setIsAuthModalOpen(true);
        return;
      }

      if (currentUserId && tutor.userId === currentUserId) {
        showSystemToast({
          title: 'Your Profile',
          message: 'This is your own tutor profile.',
        });
        return;
      }

      setIsOpeningDM(true);
      try {
        const conversation = await chatApiService.createDirectConversation(tutor.userId);
        setIsDetailModalVisible(false);
        setSelectedTutor(null);
        setActiveConversation(conversation);
        setIsChatModalVisible(true);
      } catch (err: any) {
        showSystemToast({
          title: 'Could Not Start Chat',
          message: err?.message || 'Unable to message this tutor right now.',
        });
      } finally {
        setIsOpeningDM(false);
      }
    },
    [isOpeningDM, isAuthenticated, currentUserId, showSystemToast]
  );

  const handleTriggerApply = () => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setIsApplyModalVisible(true);
  };

  const handleApplySubmit = async (input: CreateTutorProfileInput) => {
    await registerTutorMutation.mutateAsync(input);
    showSystemToast({
      title: 'Application Submitted',
      message: 'Your tutor profile is now active on campus!',
    });
  };

  const showSkeletons = (isLoading || isDebouncing) && tutors.length === 0;

  return (
    <ScreenContainer>
      <SafeAreaView edges={['top']} className="flex-1">
        {/* Header: Text-only Bold Title (Matches Chat & Marketplace) */}
        <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
          <Text
            style={{ color: colors.textPrimary }}
            className="text-xl font-bold tracking-tight text-textPrimary-light dark:text-textPrimary"
          >
            Find Tutor
          </Text>
        </View>

        {/* Main Feed FlatList */}
        <FlatList
          data={tutors}
          extraData={colors}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          initialNumToRender={5}
          maxToRenderPerBatch={4}
          windowSize={5}
          contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={handleRefresh}
              tintColor={colors.active}
            />
          }
          ListHeaderComponent={
            <View className="pt-3">
              {/* 1. Become a Tutor Top Banner */}
              <BecomeTutorBanner
                onPress={handleTriggerApply}
                isAlreadyTutor={Boolean(myTutorProfile)}
              />

              {/* 2. Section Header: Available Tutors Nearby */}
              <View className="px-4 mb-3">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-lg font-bold"
                >
                  Available Tutors Nearby
                </Text>
              </View>

              {/* 3. Search Bar */}
              <TutorSearchBar
                value={searchInputValue}
                onChangeText={handleSearchChange}
                onSubmit={handleSearchSubmit}
                onClear={handleClearSearch}
              />

              {/* 4. Filter Chips Bar (Online, In Person, Filter) */}
              <TutorFilterBar
                selectedDelivery={selectedDelivery}
                onSelectDelivery={(mode) => {
                  setSelectedDelivery(mode);
                  setCurrentPage(1);
                }}
                onOpenFilterModal={() => setIsFilterModalVisible(true)}
                activeFilterCount={activeFilterCount}
              />

              {/* Skeletons while searching or loading */}
              {showSkeletons && (
                <View className="pt-1">
                  <TutorCardSkeleton />
                  <TutorCardSkeleton />
                  <TutorCardSkeleton />
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <TutorCard
              tutor={item}
              onPress={() => handleOpenDetail(item)}
              onBookPress={() => handleOpenDetail(item)}
            />
          )}
          ListEmptyComponent={
            showSkeletons ? undefined : error ? (
              <View className="py-16 px-6 items-center justify-center">
                <View
                  style={{ backgroundColor: colors.surfaceElevated }}
                  className="w-16 h-16 rounded-full items-center justify-center mb-3"
                >
                  <Ionicons
                    name="cloud-offline-outline"
                    size={32}
                    color={colors.textTertiary}
                  />
                </View>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-bold mb-1 text-center"
                >
                  Could not load tutors
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs text-center leading-relaxed mb-4 max-w-xs"
                >
                  {error instanceof Error ? error.message : 'Unable to reach server. Please try again.'}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleRefresh}
                  style={{ backgroundColor: colors.surfaceElevated, borderColor: colors.border }}
                  className="px-4 py-2 rounded-xl border"
                >
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-xs font-semibold"
                  >
                    Retry
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View className="py-16 px-6 items-center justify-center">
                <View
                  style={{ backgroundColor: colors.surfaceElevated }}
                  className="w-16 h-16 rounded-full items-center justify-center mb-3"
                >
                  <Ionicons
                    name="people-outline"
                    size={32}
                    color={colors.textTertiary}
                  />
                </View>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-bold mb-1 text-center"
                >
                  No tutors found
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs text-center leading-relaxed mb-4 max-w-xs"
                >
                  {activeSearchQuery || searchInputValue || selectedDelivery !== 'all' || activeFilterCount > 0
                    ? 'Try adjusting your search terms or relaxing delivery and budget filters.'
                    : 'There are currently no active tutors registered for your campus.'}
                </Text>
                {(activeSearchQuery || searchInputValue || selectedDelivery !== 'all' || activeFilterCount > 0) && (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      handleClearSearch();
                      setSelectedDelivery('all');
                      setExtraFilter({ sortBy: 'rating' });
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

        {/* Tutor Detail Modal (Opened when clicking Book or Card) */}
        <TutorDetailModal
          visible={isDetailModalVisible}
          tutor={selectedTutor}
          currentUserId={currentUserId}
          onClose={() => {
            setIsDetailModalVisible(false);
            setSelectedTutor(null);
          }}
          onMessageTutor={handleMessageTutor}
          isStartingChat={isOpeningDM}
        />

        {/* Direct Chat Modal for DMing Tutor */}
        <DirectChatModal
          isVisible={isChatModalVisible}
          conversation={activeConversation}
          onClose={() => {
            setIsChatModalVisible(false);
            setActiveConversation(null);
          }}
        />

        {/* Filter & Sort Modal */}
        <TutorFilterModal
          visible={isFilterModalVisible}
          filter={queryFilter}
          onClose={() => setIsFilterModalVisible(false)}
          onApply={(updated) => {
            setExtraFilter((prev) => ({ ...prev, ...updated }));
            setCurrentPage(1);
          }}
          onReset={() => {
            setExtraFilter({ sortBy: 'rating' });
            setSelectedDelivery('all');
            setCurrentPage(1);
          }}
        />

        {/* Apply / Register Tutor Modal */}
        <ApplyTutorModal
          visible={isApplyModalVisible}
          onClose={() => setIsApplyModalVisible(false)}
          onSubmit={handleApplySubmit}
          isLoading={registerTutorMutation.isPending}
        />

        {/* Auth Modal for Unauthenticated Users */}
        <AuthModal
          visible={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          initialStep="login"
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}

export default TutorScreen;
