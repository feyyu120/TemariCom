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
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/common';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth';
import { useInAppToast } from '@/context';
import { useTheme } from '@/theme';
import {
  CreateBookingInput,
  CreateTutorProfileInput,
  ListTutorsFilter,
  Tutor,
  TutoringType,
} from '../types';
import {
  useBookTutor,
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
import { BookTutorModal } from '../components/BookTutorModal';
import { TutorFilterModal } from '../components/TutorFilterModal';
import { ApplyTutorModal } from '../components/ApplyTutorModal';

export function TutorScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();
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
  const [bookingTutor, setBookingTutor] = useState<Tutor | null>(null);
  const [isBookModalVisible, setIsBookModalVisible] = useState(false);
  const [isApplyModalVisible, setIsApplyModalVisible] = useState(false);
  const [isFilterModalVisible, setIsFilterModalVisible] = useState(false);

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
  const { tutors, meta, isLoading, isFetching, isRefetching, refetch } = useTutors(queryFilter);
  const { data: myTutorProfile } = useMyTutorProfile(isAuthenticated);

  // Mutations
  const bookTutorMutation = useBookTutor();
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

  // Subtitle matching university
  const campusSubtitle = useMemo(() => {
    const uni = (user as any)?.institution_name || (user as any)?.institutionName || 'ASTU';
    const dept = (user as any)?.department_name || (user as any)?.departmentName || 'Software Engineering';
    return `Matched to University • ${dept} • ${uni}`;
  }, [user]);

  // Card & Action Handlers
  const handleOpenDetail = (tutor: Tutor) => {
    setSelectedTutor(tutor);
    setIsDetailModalVisible(true);
  };

  const handleTriggerBook = (tutor: Tutor) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setBookingTutor(tutor);
    setIsBookModalVisible(true);
  };

  const handleTriggerApply = () => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setIsApplyModalVisible(true);
  };

  const handleBookingSubmit = async (tutorId: string, input: CreateBookingInput) => {
    await bookTutorMutation.mutateAsync({ tutorId, input });
    showSystemToast({
      title: 'Booking Request Sent',
      message: 'Your tutoring session request was delivered to the tutor.',
    });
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
        {/* Navigation Top Bar */}
        <View
          style={{ borderColor: colors.borderSubtle }}
          className="flex-row items-center justify-between px-4 py-2.5 border-b"
        >
          <View className="flex-row items-center">
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => router.back()}
              style={{
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
              }}
              className="w-9 h-9 rounded-full items-center justify-center mr-3"
            >
              <Ionicons
                name="arrow-back"
                size={20}
                color={colors.textPrimary}
              />
            </TouchableOpacity>
            <Text
              style={{ color: colors.textPrimary }}
              className="text-lg font-bold"
            >
              Find Tutor
            </Text>
          </View>
        </View>

        {/* Main Feed FlatList */}
        <FlatList
          data={tutors}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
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
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs mt-0.5"
                >
                  {campusSubtitle}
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
              onViewProfilePress={() => handleOpenDetail(item)}
              onBookPress={() => handleTriggerBook(item)}
            />
          )}
          ListEmptyComponent={
            showSkeletons ? undefined : (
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

        {/* Tutor Detail Modal */}
        <TutorDetailModal
          visible={isDetailModalVisible}
          tutor={selectedTutor}
          onClose={() => {
            setIsDetailModalVisible(false);
            setSelectedTutor(null);
          }}
          onBookPress={(tutor) => {
            setIsDetailModalVisible(false);
            handleTriggerBook(tutor);
          }}
        />

        {/* Book Tutor Session Modal */}
        <BookTutorModal
          visible={isBookModalVisible}
          tutor={bookingTutor}
          onClose={() => {
            setIsBookModalVisible(false);
            setBookingTutor(null);
          }}
          onSubmit={handleBookingSubmit}
          isLoading={bookTutorMutation.isPending}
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
