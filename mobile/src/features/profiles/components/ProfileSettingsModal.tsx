import React, { memo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Button } from '@/components';

interface ProfileSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenEditProfile: () => void;
  onOpenAddAccount: () => void;
  onDeleteAccount: () => Promise<void>;
}

export const ProfileSettingsModal = memo(function ProfileSettingsModal({
  visible,
  onClose,
  onOpenEditProfile,
  onOpenAddAccount,
  onDeleteAccount,
}: ProfileSettingsModalProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user, accounts, activeAccountId, switchAccount, signOut, signOutAll } = useAuth();

  // Delete account confirmation modal state
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteAccount();
      setDeleteConfirmVisible(false);
      onClose();
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete account. Please try again.');
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 16),
        }}
      >
        {/* Top Header */}
        <View
          style={{
            borderBottomColor: colors.border,
            borderBottomWidth: 1,
            backgroundColor: colors.surface,
          }}
          className="flex-row items-center justify-between px-4 pb-3 pt-1"
        >
          <Pressable
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="p-1 active:opacity-60"
          >
            <Ionicons
              name="close"
              size={24}
              color={colors.iconPrimary}
            />
          </Pressable>

          <Text
            style={{ color: colors.textPrimary }}
            className="text-base font-bold"
          >
            Settings & Accounts
          </Text>

          <View style={{ width: 28 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
        >
          {/* Edit Profile Action */}
          <Pressable
            onPress={() => {
              onClose();
              onOpenEditProfile();
            }}
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
            }}
            className="flex-row items-center justify-between p-4 rounded-2xl mb-5 active:opacity-75"
          >
            <View className="flex-row items-center">
              <Ionicons
                name="create-outline"
                size={20}
                color={colors.iconPrimary}
                style={{ marginRight: 12 }}
              />
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-semibold"
              >
                Edit Profile Information
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.iconSecondary} />
          </Pressable>

          {/* Connected Accounts Section */}
          <View className="mb-6">
            <View className="flex-row items-center justify-between mb-3 px-1">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs font-bold uppercase tracking-wider"
              >
                Connected Accounts
              </Text>
              <View
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  borderWidth: 1,
                }}
                className="px-2 py-0.5 rounded-full"
              >
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-[10px] font-semibold"
                >
                  {accounts.length} / 2 Active
                </Text>
              </View>
            </View>

            <View className="gap-2 mb-3">
              {accounts.map((acc, index) => {
                const isCurrent = acc.user.id === activeAccountId;
                const accName = acc.user.username || acc.user.email?.split('@')[0] || 'Temari Student';
                const avatarColors = ['#5B96F7', '#10B981', '#8B5CF6', '#F59E0B'];
                const bgCol = avatarColors[index % avatarColors.length];

                return (
                  <Pressable
                    key={acc.user.id}
                    onPress={() => {
                      if (!isCurrent) {
                        switchAccount(acc.user.id);
                        onClose();
                      }
                    }}
                    style={{
                      borderColor: isCurrent ? colors.active : colors.border,
                      backgroundColor: isCurrent ? colors.surfaceElevated : colors.surface,
                      borderWidth: 1,
                    }}
                    className="flex-row items-center justify-between p-3.5 rounded-2xl active:opacity-75"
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
                            style={{
                              color: colors.textPrimary,
                              fontWeight: isCurrent ? '700' : '600',
                            }}
                            className="text-sm"
                          >
                            {accName}
                          </Text>
                          {isCurrent && (
                            <Text
                              style={{ color: colors.textPrimary }}
                              className="ml-2 text-[10px] font-bold uppercase underline"
                            >
                              ACTIVE
                            </Text>
                          )}
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.textSecondary }}
                          className="text-xs mt-0.5"
                        >
                          {acc.user.email || acc.user.phone || 'Student Account'}
                        </Text>
                      </View>
                    </View>

                    {isCurrent ? (
                      <View
                        style={{ backgroundColor: colors.active }}
                        className="w-6 h-6 rounded-full items-center justify-center"
                      >
                        <Ionicons name="checkmark" size={14} color={colors.activeText} />
                      </View>
                    ) : (
                      <Text
                        style={{ color: colors.textSecondary }}
                        className="text-xs font-semibold"
                      >
                        Switch
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Add Account Trigger */}
            <Pressable
              onPress={() => {
                onClose();
                onOpenAddAccount();
              }}
              style={{
                borderColor: colors.border,
                borderWidth: 1,
                borderStyle: 'dashed',
                backgroundColor: colors.surface,
              }}
              className="flex-row items-center justify-center py-3 px-4 rounded-2xl active:opacity-70"
            >
              <Ionicons
                name="add-circle-outline"
                size={18}
                color={colors.textPrimary}
                style={{ marginRight: 6 }}
              />
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xs font-bold"
              >
                {accounts.length >= 2 ? 'Add Account (Subscribe Premium)' : 'Connect Second Account'}
              </Text>
            </Pressable>
          </View>


          {/* Sign Out Buttons */}
          <View className="mb-5 gap-2">
            <Button
              title={
                accounts.length > 1
                  ? `Sign Out Current Account (${user?.username ? '@' + user.username : 'Active'})`
                  : 'Sign Out'
              }
              variant="secondary"
              onPress={() => {
                onClose();
                signOut();
              }}
            />

            {accounts.length > 1 && (
              <Button
                title="Sign Out All Accounts"
                variant="secondary"
                onPress={() => {
                  onClose();
                  signOutAll();
                }}
              />
            )}
          </View>

          {/* Danger Zone: Delete Account */}
          <View
            style={{
              borderColor: colors.danger,
              borderWidth: 1,
              backgroundColor: isDark ? 'rgba(229,57,53,0.08)' : 'rgba(229,57,53,0.04)',
            }}
            className="p-4 rounded-2xl"
          >
            <Text
              style={{ color: colors.danger }}
              className="text-xs font-bold uppercase tracking-wider mb-1.5"
            >
              Danger Zone
            </Text>
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs mb-3.5 leading-relaxed"
            >
              Permanently delete your user account and all personal academic records from the database.
            </Text>

            <Pressable
              onPress={() => setDeleteConfirmVisible(true)}
              style={{
                backgroundColor: colors.danger,
              }}
              className="py-3 px-4 rounded-xl flex-row items-center justify-center active:opacity-75"
            >
              <Ionicons name="trash-outline" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text className="text-xs font-bold text-white">
                Delete Account
              </Text>
            </Pressable>
          </View>
        </ScrollView>

        {/* Delete Confirmation Alert Modal */}
        <Modal
          visible={deleteConfirmVisible}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (!isDeleting) setDeleteConfirmVisible(false);
          }}
        >
          <View className="flex-1 items-center justify-center bg-black/60 px-6">
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="w-full max-w-sm p-6 rounded-3xl items-center shadow-2xl"
            >
              <View
                style={{ backgroundColor: 'rgba(229,57,53,0.15)' }}
                className="w-14 h-14 rounded-full items-center justify-center mb-4"
              >
                <Ionicons name="warning-outline" size={30} color={colors.danger} />
              </View>

              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-extrabold text-center mb-2"
              >
                Delete Account Permanently?
              </Text>

              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs text-center mb-4 leading-relaxed"
              >
                This will delete your user record from PostgreSQL, cascading to your profile, posts, and saved items. This action cannot be undone.
              </Text>

              {deleteError && (
                <Text
                  style={{ color: colors.danger }}
                  className="text-xs font-semibold text-center mb-3"
                >
                  {deleteError}
                </Text>
              )}

              <View className="w-full gap-2.5">
                <Pressable
                  onPress={handleConfirmDelete}
                  disabled={isDeleting}
                  style={{ backgroundColor: colors.danger }}
                  className="w-full py-3 rounded-xl items-center justify-center active:opacity-85"
                >
                  {isDeleting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text className="text-xs font-bold text-white">
                      Yes, Delete My Account
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  onPress={() => setDeleteConfirmVisible(false)}
                  disabled={isDeleting}
                  className="w-full py-2.5 items-center justify-center active:opacity-60"
                >
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs font-semibold"
                  >
                    Cancel
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
});

export default ProfileSettingsModal;
