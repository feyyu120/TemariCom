import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LearnSkeleton, ScreenContainer, TopBar } from '@/components';
import { useTheme } from '@/theme';

export default function LearnScreen() {
  const { isDark } = useTheme();
  const scrollViewRef = useRef<ScrollView>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 450);
    return () => clearTimeout(timer);
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 600);
  }, []);

  const handleScrollToTopAndRefresh = useCallback(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    handleRefresh();
  }, [handleRefresh]);

  return (
    <ScreenContainer activeItem="Learn">
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-background-light dark:bg-background"
      >
        <TopBar
          title="Learn"
          notificationCount={3}
          onTitlePress={handleScrollToTopAndRefresh}
          onSearchPress={() => {}}
          onNotificationsPress={() => {}}
        />

        {isLoading ? (
          <LearnSkeleton />
        ) : (
          <ScrollView
            ref={scrollViewRef}
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'center',
              alignItems: 'center',
              paddingHorizontal: 24,
              paddingVertical: 32,
            }}
            className="flex-1"
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={isDark ? '#F2F3F5' : '#17191D'}
                colors={['#EF4444', '#3B82F6']}
              />
            }
          >
            <Text className="text-2xl font-bold text-textPrimary-light dark:text-textPrimary mb-2 text-center">
              Learning Hub
            </Text>
            <Text className="text-sm text-textSecondary-light dark:text-textSecondary text-center leading-relaxed">
              Find verified peer tutors, past university exams, department course notes, and study resources.
            </Text>
          </ScrollView>
        )}
      </SafeAreaView>
    </ScreenContainer>
  );
}
