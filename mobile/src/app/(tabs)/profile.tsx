import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, ProfileSkeleton, ScreenContainer } from '@/components';
import { AuthModal, useAuth } from '@/features/auth';
import { useTheme } from '@/theme';

export default function ProfileScreen() {
  const { isDark, toggleTheme, colors } = useTheme();
  const { isAuthenticated, user, signOut, isLoading } = useAuth();
  const [authModalVisible, setAuthModalVisible] = useState(false);

  const displayName = user?.username || user?.email?.split('@')[0] || 'Temari Student';
  const displayEmail = user?.email || 'No email registered';

  return (
    <ScreenContainer activeItem="Profile">
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-background-light dark:bg-background"
      >
        {isLoading ? (
          <ProfileSkeleton />
        ) : (
          <ScrollView
            contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
          >
            {isAuthenticated && user ? (

          /* ================= Authenticated Student Profile ================= */
          <>
            {/* Main Profile Card */}
            <Card className="items-center py-6 mb-6">
              <View className="w-20 h-20 rounded-full bg-active items-center justify-center mb-3 border-2 border-border-light dark:border-border overflow-hidden">
                <Text className="text-3xl font-bold text-active-text">
                  {displayName.charAt(0).toUpperCase()}
                </Text>
              </View>

              <View className="flex-row items-center justify-center">
                <Text className="text-xl font-bold text-textPrimary-light dark:text-textPrimary mr-1.5">
                  {displayName}
                </Text>
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={colors.verification}
                />
              </View>

              <Text className="text-sm text-textSecondary-light dark:text-textSecondary mt-1">
                {displayEmail}
              </Text>

              {/* Status / Role Badges */}
              <View className="flex-row items-center mt-4 space-x-2">
                <Badge label="Active Student" variant="verification" className="mr-2" />
                <Badge label="ASTU Campus" variant="active" />
              </View>
            </Card>

            {/* Account Details Card */}
            <Card className="mb-6">
              <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary mb-3">
                Account & Security
              </Text>

              <View className="py-2.5 flex-row justify-between items-center border-b border-border-light dark:border-border">
                <Text className="text-sm text-textSecondary-light dark:text-textSecondary">
                  Account Status
                </Text>
                <Text className="text-sm font-semibold text-textPrimary-light dark:text-textPrimary capitalize">
                  {user.account_status || 'Active'}
                </Text>
              </View>

              <View className="py-2.5 flex-row justify-between items-center border-b border-border-light dark:border-border">
                <Text className="text-sm text-textSecondary-light dark:text-textSecondary">
                  Two-Step Verification
                </Text>
                <Text className="text-sm font-semibold text-textPrimary-light dark:text-textPrimary">
                  {user.two_step_enabled ? 'Enabled' : 'Disabled'}
                </Text>
              </View>

              <View className="py-2.5 flex-row justify-between items-center">
                <Text className="text-sm text-textSecondary-light dark:text-textSecondary">
                  Theme Mode
                </Text>
                <Text className="text-sm font-semibold text-textPrimary-light dark:text-textPrimary capitalize">
                  {isDark ? 'Dark Mode' : 'Light Mode'}
                </Text>
              </View>
            </Card>

            {/* Actions */}
            <Button
              title={`Switch to ${isDark ? 'Light' : 'Dark'} Mode`}
              variant="secondary"
              onPress={toggleTheme}
              className="mb-3"
            />

            <Button
              title="Sign Out"
              variant="danger"
              onPress={signOut}
            />
          </>
        ) : (
          /* ================= Guest / Unauthenticated State ================= */
          <Card className="items-center py-10 px-6">
            <View className="w-16 h-16 rounded-2xl bg-active items-center justify-center mb-4 border border-border-light dark:border-border">
              <Ionicons name="person-outline" size={32} color={colors.activeText} />
            </View>

            <Text className="text-xl font-bold text-textPrimary-light dark:text-textPrimary text-center mb-2">
              Sign In to TemariCom
            </Text>

            <Text className="text-sm text-textSecondary-light dark:text-textSecondary text-center mb-8 leading-relaxed">
              Create an account or sign in to access student chat channels, campus delivery, marketplace, and tutor bookings.
            </Text>

            <Button
              title="Sign In / Register"
              variant="primary"
              size="lg"
              className="w-full mb-3"
              onPress={() => setAuthModalVisible(true)}
            />

            <Button
              title={`Switch to ${isDark ? 'Light' : 'Dark'} Mode`}
              variant="secondary"
              size="md"
              className="w-full"
              onPress={toggleTheme}
            />
          </Card>
        )}
      </ScrollView>
      )}


      {/* Global Auth Modal */}
      <AuthModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
      />
    </SafeAreaView>
  </ScreenContainer>
  );
}
