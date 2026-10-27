import React, { useState, useCallback } from 'react';
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { ScreenContainer } from '@/components/common';
import { useTheme } from '@/theme';

export default function CampusScreen() {
  const { colors, isDark } = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 600);
  }, []);

  return (
    <ScreenContainer activeItem="Campus">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1 bg-background-light dark:bg-background"
      >
        {/* Top Header */}
        <View
          style={{ borderBottomColor: colors.border }}
          className="w-full h-14 flex-row items-center px-4 border-b"
        >
          <TouchableOpacity
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.navigate('/');
              }
            }}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="mr-3 p-1 rounded-full active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text
            style={{ color: colors.textPrimary }}
            className="text-xl font-bold tracking-tight text-textPrimary-light dark:text-textPrimary"
          >
            Campus
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 28,
            paddingVertical: 32,
          }}
          className="flex-1"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={isDark ? '#F2F3F5' : '#17191D'}
              colors={['#1D2B53', '#3B82F6']}
            />
          }
        >
          {/* Institution Icon */}
          <View
            style={{
              backgroundColor: isDark ? 'rgba(59, 130, 246, 0.12)' : 'rgba(59, 130, 246, 0.08)',
              borderColor: colors.border,
            }}
            className="w-20 h-20 rounded-full items-center justify-center mb-5 border"
          >
            <Ionicons
              name="school-outline"
              size={36}
              color={colors.active}
            />
          </View>

          <Text
            style={{ color: colors.textPrimary }}
            className="text-xl font-extrabold tracking-tight text-center mb-2"
          >
            Campus Information Unavailable
          </Text>

          <Text
            style={{ color: colors.textSecondary }}
            className="text-sm text-center leading-relaxed max-w-[280px]"
          >
            Campus information is currently unavailable. Real university details and services will be available once updated by administration.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </ScreenContainer>
  );
}
