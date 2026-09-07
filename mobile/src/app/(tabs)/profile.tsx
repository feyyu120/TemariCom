import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, ProfileSkeleton, ScreenContainer } from '@/components';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import { PremiumModal } from '@/components/common/PremiumModal';
import { useTheme } from '@/theme';

export default function ProfileScreen() {
  const { isDark, toggleTheme, colors } = useTheme();
  const {
    isAuthenticated,
    user,
    accounts,
    activeAccountId,
    switchAccount,
    signOut,
    isLoading,
  } = useAuth();
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [premiumModalVisible, setPremiumModalVisible] = useState(false);

  const displayName = user?.username || user?.email?.split('@')[0] || 'Temari Student';
  const displayEmail = user?.email || user?.phone || 'No email registered';

  const handleOpenAddAccount = () => {
    if (accounts.length >= 2) {
      setPremiumModalVisible(true);
    } else {
      setAuthModalVisible(true);
    }
  };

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
              <View key="auth-profile">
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
                  <View className="flex-row items-center mt-4 gap-2">
                    <Badge label="Active Student" variant="verification" />
                    <Badge label="ASTU Campus" variant="active" />
                  </View>
                </Card>

                {/* Multi-Account Switcher Card */}
                <Card className="mb-6">
                  <View className="flex-row items-center justify-between mb-3">
                    <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary">
                      Connected Accounts
                    </Text>
                    <View className="flex-row items-center px-2 py-0.5 rounded-full bg-surface-elevated-light dark:bg-surface-elevated border border-border-light dark:border-border">
                      <Text className="text-[11px] font-semibold text-textSecondary-light dark:text-textSecondary">
                        {accounts.length} / 2 Active
                      </Text>
                    </View>
                  </View>

                  {/* List of Accounts */}
                  <View className="gap-2 mb-3">
                    {accounts.map((acc, index) => {
                      const isCurrent = acc.user.id === activeAccountId;
                      const accName =
                        acc.user.username ||
                        acc.user.email?.split('@')[0] ||
                        'Temari Student';
                      const avatarColors = ['#5B96F7', '#10B981', '#8B5CF6', '#F59E0B'];
                      const bgCol = avatarColors[index % avatarColors.length];

                      return (
                        <Pressable
                          key={acc.user.id}
                          onPress={() => {
                            if (!isCurrent) {
                              switchAccount(acc.user.id);
                            }
                          }}
                          className={`flex-row items-center justify-between p-3 rounded-xl border ${
                            isCurrent
                              ? 'border-active bg-active/5 dark:bg-active/10'
                              : 'border-border-light dark:border-border bg-background-light dark:bg-[#0B0E14] active:opacity-75'
                          }`}
                        >
                          <View className="flex-row items-center flex-1 mr-2">
                            <View
                              style={{ backgroundColor: bgCol }}
                              className="w-9 h-9 rounded-full items-center justify-center mr-3"
                            >
                              <Text className="text-sm font-bold text-white">
                                {accName.charAt(0).toUpperCase()}
                              </Text>
                            </View>
                            <View className="flex-1">
                              <View className="flex-row items-center">
                                <Text
                                  numberOfLines={1}
                                  className={`text-sm ${
                                    isCurrent ? 'font-bold' : 'font-semibold'
                                  } text-textPrimary-light dark:text-textPrimary`}
                                >
                                  {accName}
                                </Text>
                                {isCurrent && (
                                  <Text className="ml-2 text-[10px] font-bold text-active uppercase">
                                    ACTIVE
                                  </Text>
                                )}
                              </View>
                              <Text
                                numberOfLines={1}
                                className="text-xs text-textSecondary-light dark:text-textSecondary mt-0.5"
                              >
                                {acc.user.email || acc.user.phone || 'Student Account'}
                              </Text>
                            </View>
                          </View>

                          {isCurrent ? (
                            <View className="w-6 h-6 rounded-full bg-active items-center justify-center">
                              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                            </View>
                          ) : (
                            <Text className="text-xs font-semibold text-textSecondary-light dark:text-textSecondary">
                              Switch
                            </Text>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Add Account or Premium Trigger Button */}
                  <Pressable
                    onPress={handleOpenAddAccount}
                    className="flex-row items-center justify-center py-2.5 px-3 rounded-xl border border-dashed border-border-light dark:border-border active:opacity-70"
                  >
                    <Ionicons
                      name="add-circle-outline"
                      size={18}
                      color={colors.textPrimary}
                      style={{ marginRight: 6 }}
                    />
                    <Text className="text-xs font-bold text-textPrimary-light dark:text-textPrimary">
                      {accounts.length >= 2
                        ? 'Add Another Account (Premium)'
                        : 'Connect Second Account'}
                    </Text>
                  </Pressable>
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
                  title="Sign Out Current Account"
                  variant="danger"
                  onPress={signOut}
                />
              </View>
            ) : (
              /* ================= Guest / Unauthenticated State ================= */
              <Card key="guest-profile" className="items-center py-10 px-6">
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

        {/* Premium Upgrade Modal */}
        <PremiumModal
          visible={premiumModalVisible}
          onClose={() => setPremiumModalVisible(false)}
          currentCount={accounts.length}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}
