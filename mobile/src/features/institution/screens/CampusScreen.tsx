import React, { useState, useMemo, useCallback } from 'react';
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ScreenContainer } from '@/components/common';
import { useInAppToast } from '@/context';
import { useTheme } from '@/theme';

import { useInstitution } from '../hooks/useInstitution';
import { CampusHeader } from '../components/CampusHeader';
import { QuickAccessGrid } from '../components/QuickAccessGrid';
import { CampusMapCard } from '../components/CampusMapCard';
import { PopularPlacesCarousel } from '../components/PopularPlacesCarousel';
import { CampusServicesList } from '../components/CampusServicesList';
import { InstitutionPickerModal } from '../components/InstitutionPickerModal';
import { PlaceDetailModal } from '../components/PlaceDetailModal';
import { CampusPlace, CampusServiceItem, QuickAccessAction } from '../types';

export default function CampusScreen() {
  const { colors, isDark } = useTheme();
  const { showSystemToast } = useInAppToast();

  const {
    activeInstitution,
    handleSelectInstitution,
    institutions,
    places,
    searchQuery,
    setSearchQuery,
    institutionPickerVisible,
    setInstitutionPickerVisible,
    isLoading,
    refetchPlaces,
  } = useInstitution();

  const [refreshing, setRefreshing] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<CampusPlace | null>(null);

  // Filter places based on search query
  const filteredPlaces = useMemo(() => {
    if (!searchQuery.trim()) return places;
    const q = searchQuery.toLowerCase().trim();
    return places.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        p.tags?.toLowerCase().includes(q)
    );
  }, [places, searchQuery]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetchPlaces();
    } catch {
      // Ignored - fallback data is always ready
    } finally {
      setRefreshing(false);
    }
  }, [refetchPlaces]);

  const handlePlaceSelect = useCallback((place: CampusPlace) => {
    setSelectedPlace(place);
  }, []);

  const handleQuickAccessPress = useCallback((item: QuickAccessAction) => {
    if (item.id === 'lost_item') {
      router.push('/(tabs)/lostfound');
      return;
    }

    if (item.id === 'marketplace') {
      showSystemToast({
        title: 'Marketplace',
        message: 'Opening campus student marketplace...',
        type: 'info',
      });
      return;
    }

    if (item.id === 'delivery') {
      showSystemToast({
        title: 'Campus Delivery',
        message: 'Delivery service is preparing for your campus.',
        type: 'info',
      });
      return;
    }

    if (item.id === 'navigate') {
      showSystemToast({
        title: 'Campus Navigation',
        message: 'Select any place on the map to get step-by-step directions.',
        type: 'info',
      });
    }
  }, [showSystemToast]);

  const handleServicePress = useCallback((service: CampusServiceItem) => {
    showSystemToast({
      title: service.title,
      message: `${service.subtitle} - Service details loading...`,
      type: 'info',
    });
  }, [showSystemToast]);

  const handleNavigateToPlace = useCallback((place: CampusPlace) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showSystemToast({
      title: 'Routing',
      message: `Navigating to ${place.name} (${place.walkTime || '5 min walk'}).`,
      type: 'system',
    });
    setSelectedPlace(null);
  }, [showSystemToast]);

  return (
    <ScreenContainer activeItem="Campus">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1 bg-background-light dark:bg-background"
      >
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing || isLoading}
              onRefresh={onRefresh}
              tintColor={isDark ? '#F2F3F5' : '#17191D'}
              colors={['#1D2B53', '#3B82F6']}
            />
          }
        >
          {/* Top Institution Switcher & Place Search */}
          <CampusHeader
            institution={activeInstitution}
            onOpenInstitutionPicker={() => setInstitutionPickerVisible(true)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
          />

          {/* Quick Access Action Grid */}
          <QuickAccessGrid onActionPress={handleQuickAccessPress} />

          {/* Campus Map View with Interactive Pins */}
          <CampusMapCard
            places={filteredPlaces}
            onSelectPlace={handlePlaceSelect}
            onMyLocationPress={() => {
              showSystemToast({
                title: 'ASTU Campus Center',
                message: 'Your current location centered on ASTU campus.',
                type: 'info',
              });
            }}
          />

          {/* Search result count indicator when filtering */}
          {searchQuery.trim().length > 0 && (
            <View className="px-4 py-1">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium">
                Found {filteredPlaces.length} {filteredPlaces.length === 1 ? 'place' : 'places'} for "{searchQuery}"
              </Text>
            </View>
          )}

          {/* Popular Places Horizontal Carousel */}
          <PopularPlacesCarousel
            places={filteredPlaces}
            onSelectPlace={handlePlaceSelect}
            onSeeAllPress={() => {
              showSystemToast({
                title: 'All Places',
                message: `Displaying all ${places.length} registered campus locations.`,
                type: 'info',
              });
            }}
          />

          {/* Campus Services Section */}
          <CampusServicesList
            onServicePress={handleServicePress}
            onSeeAllPress={() => {
              showSystemToast({
                title: 'Campus Services',
                message: 'All campus student facilities and clubs.',
                type: 'info',
              });
            }}
          />

          <View className="h-10" />
        </ScrollView>

        {/* Institution Switcher Modal (University Search) */}
        <InstitutionPickerModal
          visible={institutionPickerVisible}
          onClose={() => setInstitutionPickerVisible(false)}
          institutions={institutions}
          selectedInstitution={activeInstitution}
          onSelectInstitution={handleSelectInstitution}
        />

        {/* Place Detail Sheet */}
        <PlaceDetailModal
          place={selectedPlace}
          visible={selectedPlace !== null}
          onClose={() => setSelectedPlace(null)}
          onNavigateToPlace={handleNavigateToPlace}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}
