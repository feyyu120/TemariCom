import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/common';
import { TopBar } from '@/components/navigation/TopBar';
import { useTheme } from '@/theme';

export default function MarketplaceScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();

  return (
    <ScreenContainer activeItem="Marketplace">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* Navigation TopBar */}
        <TopBar
          title="Marketplace"
          showBack={false}
          onSearchPress={() => router.push('/(tabs)')}
          onNotificationsPress={() => router.push('/notifications' as any)}
        />

        {/* Coming Soon Body */}
        <View className="flex-1 items-center justify-center px-6 -mt-10">
          {/* Animated/Glowing Icon Container */}
          <View
            style={{
              backgroundColor: isDark ? '#22252B' : '#EDF0F4',
              borderColor: colors.border,
            }}
            className="w-24 h-24 rounded-3xl items-center justify-center mb-6 border shadow-sm"
          >
            <Ionicons
              name="storefront-outline"
              size={44}
              color={colors.activeText}
            />
          </View>

          {/* Status Badge */}
          <View
            style={{
              backgroundColor: isDark ? 'rgba(59, 130, 246, 0.12)' : 'rgba(59, 130, 246, 0.08)',
              borderColor: isDark ? 'rgba(59, 130, 246, 0.25)' : 'rgba(59, 130, 246, 0.2)',
            }}
            className="px-3 py-1 rounded-full border mb-4"
          >
            <Text
              style={{ color: colors.activeText }}
              className="text-xs font-bold uppercase tracking-wider"
            >
              Coming Soon
            </Text>
          </View>

          {/* Main Title */}
          <Text
            style={{ color: colors.textPrimary }}
            className="text-2xl font-bold text-center tracking-tight mb-2.5"
          >
            Student Marketplace
          </Text>

          {/* Subtitle */}
          <Text
            style={{ color: colors.textSecondary }}
            className="text-sm text-center leading-relaxed max-w-[300px] mb-8"
          >
            Buy, sell, and exchange campus textbooks, calculators, electronics, and essentials safely with verified students.
          </Text>

          {/* Feature Highlights Card */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="w-full max-w-[320px] rounded-2xl p-4 border mb-8"
          >
            <View className="flex-row items-center mb-3">
              <View className="w-8 h-8 rounded-full bg-emerald-500/10 items-center justify-center mr-3">
                <Ionicons name="shield-checkmark-outline" size={18} color="#10B981" />
              </View>
              <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold flex-1">
                Verified campus peers only
              </Text>
            </View>

            <View className="flex-row items-center mb-3">
              <View className="w-8 h-8 rounded-full bg-sky-500/10 items-center justify-center mr-3">
                <Ionicons name="pricetag-outline" size={18} color="#0EA5E9" />
              </View>
              <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold flex-1">
                Zero platform fees for students
              </Text>
            </View>

            <View className="flex-row items-center">
              <View className="w-8 h-8 rounded-full bg-purple-500/10 items-center justify-center mr-3">
                <Ionicons name="chatbubbles-outline" size={18} color="#8B5CF6" />
              </View>
              <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold flex-1">
                Direct in-app chat & campus pickups
              </Text>
            </View>
          </View>

          {/* Action: Return to Feed */}
          <Pressable
            onPress={() => router.push('/(tabs)')}
            style={({ pressed }) => [
              {
                backgroundColor: colors.textPrimary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
            className="px-6 py-3 rounded-full shadow-sm active:scale-98"
          >
            <Text
              style={{ color: colors.background }}
              className="text-sm font-bold text-center"
            >
              Explore Study Materials
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </ScreenContainer>
  );
}

