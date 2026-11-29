import React, { memo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { useAuth } from '@/features/auth/context/AuthContext';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';

interface ProfileSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenEditProfile: () => void;
  onOpenAddAccount: () => void;
  onDeleteAccount: () => Promise<void>;
}

interface SettingDetailItem {
  heading: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  points: { label: string; value: string; status?: string }[];
  footerNote: string;
}

export const ProfileSettingsModal = memo(function ProfileSettingsModal({
  visible,
  onClose,
  onOpenEditProfile,
  onOpenAddAccount,
  onDeleteAccount,
}: ProfileSettingsModalProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark, toggleTheme } = useTheme();
  const { user, accounts, activeAccountId, switchAccount, signOut } = useAuth();

  // Active detail popup state
  const [activeDetail, setActiveDetail] = useState<SettingDetailItem | null>(null);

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

  const handleLogout = async () => {
    onClose();
    await signOut();
  };

  const avatarUrl = resolveAvatarUrl(user?.avatar_url);
  const displayName =
    user?.full_name?.trim() ||
    user?.username ||
    user?.email?.split('@')[0] ||
    'Temari Student';
  const displayIdentifier = user?.email || user?.phone || (user?.username ? `@${user.username}` : '');

  // Pre-configured Detail Items matching hackathon specifications
  const privacySetting: SettingDetailItem = {
    heading: 'Student Privacy & Policy',
    icon: 'shield-checkmark-outline',
    description:
      'TemariCom is dedicated to protecting student privacy, academic integrity, and campus communications.',
    points: [
      { label: 'Profile Visibility', value: 'Public to Campus Members', status: 'Active' },
      { label: 'Direct Messages', value: 'Verified Students Only', status: 'Active' },
      { label: 'Online Status', value: 'Visible to Chat Contacts', status: 'Active' },
      { label: 'Data Encryption', value: 'AES-256 in Transit & at Rest', status: 'Enforced' },
      { label: 'Academic ID Protection', value: 'Encrypted & Never Shared', status: 'Protected' },
    ],
    footerNote:
      'Customizable privacy toggles, stealth mode, and selective read receipt preferences will be interactive in the upcoming update.',
  };

  const securitySetting: SettingDetailItem = {
    heading: 'Security & Access Control',
    icon: 'lock-closed-outline',
    description:
      'Manage Google identity authentication, active sessions, and student account safety.',
    points: [
      { label: 'Authentication Mode', value: 'Google OIDC + Opaque Session', status: 'Active' },
      { label: 'Active Sessions', value: 'Current Mobile Device', status: '1 Device' },
      { label: 'Identity Verification', value: 'Verified Google Account', status: 'Active' },
      { label: 'Session Storage', value: 'Encrypted SecureStore', status: 'Protected' },
    ],
    footerNote:
      'Biometric authentication (fingerprint/face) and multi-device session revocation are scheduled for the next release.',
  };

  const notificationsSetting: SettingDetailItem = {
    heading: 'Notification Preferences',
    icon: 'notifications-outline',
    description:
      'Configure real-time push, in-app badges, and campus opportunity notices.',
    points: [
      { label: 'Direct Messages', value: 'Push & Sound Alerts', status: 'Enabled' },
      { label: 'Campus Announcements', value: 'Official University Notices', status: 'Enabled' },
      { label: 'Opportunities & Jobs', value: 'Internship & Research Alerts', status: 'Enabled' },
      { label: 'Lost & Found Matches', value: 'Smart Keyword Matches', status: 'Active' },
    ],
    footerNote:
      'Granular sound selectors, quiet hours, and channel-specific notification frequency will be available soon.',
  };

  const helpSetting: SettingDetailItem = {
    heading: 'Help & Student Support',
    icon: 'help-circle-outline',
    description:
      'Need help navigating TemariCom, accessing course resources, or reporting an issue?',
    points: [
      { label: 'Campus Support', value: 'support@temaricom.com', status: 'Online' },
      { label: 'Response Time', value: 'Within 24 Hours', status: 'Active' },
      { label: 'Community Guidelines', value: 'Verified Students', status: 'Standard' },
      { label: 'App Version', value: '1.0.0 (Production Tier)', status: 'Latest' },
    ],
    footerNote:
      'Our student support team is available 24/7 to assist with academic and account verification inquiries.',
  };

  const termsSetting: SettingDetailItem = {
    heading: 'Campus Community Terms',
    icon: 'document-text-outline',
    description:
      'Guidelines ensuring respectful, harassment-free, and productive collaboration across all university departments.',
    points: [
      { label: 'Code of Conduct', value: 'Zero Tolerance for Harassment', status: 'Strict' },
      { label: 'Academic Integrity', value: 'No Unauthorized Exam Sharing', status: 'Strict' },
      { label: 'Marketplace Safety', value: 'Safe In-Person Campus Exchanges', status: 'Standard' },
      { label: 'User Agreement', value: 'Version 2.4 - University Tier', status: 'Current' },
    ],
    footerNote:
      'Full legal documentation and campus terms can be downloaded or reviewed anytime at temaricom.com/terms.',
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
            accessibilityRole="button"
            accessibilityLabel="Close settings"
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
            Settings
          </Text>

          <View style={{ width: 28 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}
        >
          {/* User Mini Card (matching Hackathon reference) */}
          {user && (
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="p-3.5 rounded-2xl border flex-row items-center justify-between mb-4 shadow-sm"
            >
              <View className="flex-row items-center flex-1 mr-3 min-w-0">
                {avatarUrl ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    style={{ width: 44, height: 44, borderRadius: 22 }}
                    contentFit="cover"
                    transition={200}
                    className="mr-3 border"
                  />
                ) : (
                  <View
                    style={{ backgroundColor: isDark ? '#1F2430' : '#E2E8F0' }}
                    className="w-11 h-11 rounded-full items-center justify-center mr-3 shadow-sm"
                  >
                    <Ionicons
                      name="person"
                      size={20}
                      color={isDark ? '#9CA3AF' : '#64748B'}
                    />
                  </View>
                )}

                <View className="flex-1 min-w-0">
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-bold truncate leading-tight"
                  >
                    {displayName}
                  </Text>
                  {displayIdentifier ? (
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.textSecondary }}
                      className="text-xs truncate mt-0.5"
                    >
                      {displayIdentifier}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Edit Profile Button Pill */}
              <Pressable
                onPress={() => {
                  onClose();
                  onOpenEditProfile();
                }}
                style={{
                  backgroundColor: isDark ? '#171A20' : '#F1F3F6',
                  borderColor: colors.border,
                }}
                className="px-3.5 py-1.5 rounded-full border active:opacity-70"
                accessibilityRole="button"
                accessibilityLabel="Edit profile information"
              >
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-xs font-bold"
                >
                  Edit
                </Text>
              </Pressable>
            </View>
          )}

          {/* Group 1: Core Preferences */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="rounded-2xl border mb-4 overflow-hidden shadow-sm"
          >
            {/* Privacy & Policy */}
            <Pressable
              onPress={() => setActiveDetail(privacySetting)}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255,255,255,0.05)'
                      : 'rgba(0,0,0,0.03)'
                    : 'transparent',
                  borderBottomColor: colors.border,
                  borderBottomWidth: 1,
                },
              ]}
              className="flex-row items-center justify-between p-3.5"
              accessibilityRole="button"
            >
              <View className="flex-row items-center flex-1 mr-2 min-w-0">
                <View
                  style={{ backgroundColor: isDark ? '#1F2430' : '#F1F3F6' }}
                  className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={18}
                    color={colors.iconPrimary}
                  />
                </View>
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center">
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-sm font-semibold"
                    >
                      Privacy & Policy
                    </Text>
                    <View
                      style={{
                        backgroundColor: isDark ? '#1F2430' : '#E8EBEF',
                        borderColor: colors.border,
                      }}
                      className="ml-2 px-1.5 py-0.5 rounded-full border"
                    >
                      <Text
                        style={{ color: colors.textSecondary }}
                        className="text-[10px] font-bold"
                      >
                        Standard
                      </Text>
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textSecondary }}
                    className="text-xs mt-0.5"
                  >
                    Profile visibility, read receipts & data policies
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.iconSecondary} />
            </Pressable>

            {/* Security & Access */}
            <Pressable
              onPress={() => setActiveDetail(securitySetting)}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255,255,255,0.05)'
                      : 'rgba(0,0,0,0.03)'
                    : 'transparent',
                  borderBottomColor: colors.border,
                  borderBottomWidth: 1,
                },
              ]}
              className="flex-row items-center justify-between p-3.5"
              accessibilityRole="button"
            >
              <View className="flex-row items-center flex-1 mr-2 min-w-0">
                <View
                  style={{ backgroundColor: isDark ? '#1F2430' : '#F1F3F6' }}
                  className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={colors.iconPrimary}
                  />
                </View>
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center">
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-sm font-semibold"
                    >
                      Security & Access
                    </Text>
                    <View
                      style={{
                        backgroundColor: isDark ? '#1F2430' : '#E8EBEF',
                        borderColor: colors.border,
                      }}
                      className="ml-2 px-1.5 py-0.5 rounded-full border"
                    >
                      <Text
                        style={{ color: colors.textSecondary }}
                        className="text-[10px] font-bold"
                      >
                        Secure
                      </Text>
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textSecondary }}
                    className="text-xs mt-0.5"
                  >
                    Password, two-step verification & active sessions
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.iconSecondary} />
            </Pressable>

            {/* Notifications & Alerts */}
            <Pressable
              onPress={() => setActiveDetail(notificationsSetting)}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255,255,255,0.05)'
                      : 'rgba(0,0,0,0.03)'
                    : 'transparent',
                  borderBottomColor: colors.border,
                  borderBottomWidth: 1,
                },
              ]}
              className="flex-row items-center justify-between p-3.5"
              accessibilityRole="button"
            >
              <View className="flex-row items-center flex-1 mr-2 min-w-0">
                <View
                  style={{ backgroundColor: isDark ? '#1F2430' : '#F1F3F6' }}
                  className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                >
                  <Ionicons
                    name="notifications-outline"
                    size={18}
                    color={colors.iconPrimary}
                  />
                </View>
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center">
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-sm font-semibold"
                    >
                      Notifications & Alerts
                    </Text>
                    <View
                      style={{
                        backgroundColor: isDark ? '#1F2430' : '#E8EBEF',
                        borderColor: colors.border,
                      }}
                      className="ml-2 px-1.5 py-0.5 rounded-full border"
                    >
                      <Text
                        style={{ color: colors.textSecondary }}
                        className="text-[10px] font-bold"
                      >
                        On
                      </Text>
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textSecondary }}
                    className="text-xs mt-0.5"
                  >
                    Direct messages, campus updates & study alerts
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.iconSecondary} />
            </Pressable>

            {/* Theme Toggle */}
            <Pressable
              onPress={toggleTheme}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255,255,255,0.05)'
                      : 'rgba(0,0,0,0.03)'
                    : 'transparent',
                },
              ]}
              className="flex-row items-center justify-between p-3.5 active:opacity-75"
              accessibilityRole="button"
              accessibilityLabel={`Toggle theme, currently ${isDark ? 'Dark' : 'Light'}`}
            >
              <View className="flex-row items-center flex-1 mr-2 min-w-0">
                <View
                  style={{ backgroundColor: isDark ? '#1F2430' : '#F1F3F6' }}
                  className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                >
                  <Ionicons
                    name={isDark ? 'moon' : 'sunny'}
                    size={18}
                    color={isDark ? '#C084FC' : '#F59E0B'}
                  />
                </View>
                <View className="flex-1 min-w-0">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-semibold"
                  >
                    Theme & Display
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textSecondary }}
                    className="text-xs mt-0.5"
                  >
                    Currently using {isDark ? 'Dark Theme' : 'Light Theme'} (Tap to switch)
                  </Text>
                </View>
              </View>
              <View
                style={{
                  backgroundColor: isDark ? '#1F2430' : '#E8EBEF',
                  borderColor: colors.border,
                }}
                className="px-2.5 py-1 rounded-full border"
              >
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-xs font-bold"
                >
                  {isDark ? 'Dark' : 'Light'}
                </Text>
              </View>
            </Pressable>
          </View>

          {/* Group 2: Connected Accounts (Multi-Account Support) */}
          <View className="mb-4">
            <View className="flex-row items-center justify-between mb-2 px-1">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs font-bold uppercase tracking-wider"
              >
                Connected Accounts
              </Text>
              <View
                style={{
                  backgroundColor: isDark ? '#171A20' : '#F1F3F6',
                  borderColor: colors.border,
                }}
                className="px-2 py-0.5 rounded-full border"
              >
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-[10px] font-semibold"
                >
                  {accounts.length} / 2 Active
                </Text>
              </View>
            </View>

            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="rounded-2xl border overflow-hidden mb-2 shadow-sm"
            >
              {accounts.map((acc, index) => {
                const isCurrent = acc.user.id === activeAccountId;
                const accName =
                  acc.user.full_name?.trim() ||
                  acc.user.username ||
                  acc.user.email?.split('@')[0] ||
                  'Temari Student';
                const accAvatar = resolveAvatarUrl(acc.user.avatar_url);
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
                      borderBottomColor: colors.border,
                      borderBottomWidth: index === accounts.length - 1 ? 0 : 1,
                      backgroundColor: isCurrent
                        ? isDark
                          ? '#1A202C'
                          : '#F8FAFC'
                        : 'transparent',
                    }}
                    className="flex-row items-center justify-between p-3.5 active:opacity-75"
                  >
                    <View className="flex-row items-center flex-1 mr-2 min-w-0">
                      {accAvatar ? (
                        <Image
                          source={{ uri: accAvatar }}
                          style={{ width: 36, height: 36, borderRadius: 18 }}
                          contentFit="cover"
                          className="mr-3 border"
                        />
                      ) : (
                        <View
                          style={{ backgroundColor: bgCol }}
                          className="w-9 h-9 rounded-full items-center justify-center mr-3 shadow-sm"
                        >
                          <Ionicons name="person" size={17} color="#FFFFFF" />
                        </View>
                      )}
                      <View className="flex-1 min-w-0">
                        <View className="flex-row items-center">
                          <Text
                            numberOfLines={1}
                            style={{
                              color: colors.textPrimary,
                              fontWeight: isCurrent ? '700' : '600',
                            }}
                            className="text-sm shrink"
                          >
                            {accName}
                          </Text>
                          {isCurrent && (
                            <Text
                              style={{ color: colors.active }}
                              className="ml-2 text-[10px] font-bold uppercase"
                            >
                              ACTIVE
                            </Text>
                          )}
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.textSecondary }}
                          className="text-xs mt-0.5 truncate"
                        >
                          {acc.user.email || acc.user.phone || 'Student Account'}
                        </Text>
                      </View>
                    </View>

                    {isCurrent ? (
                      <View
                        style={{ backgroundColor: colors.active }}
                        className="w-6 h-6 rounded-full items-center justify-center shadow-xs"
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

            {/* Add Account Trigger Button */}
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

          {/* Group 3: Support & Guidelines */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="rounded-2xl border mb-4 overflow-hidden shadow-sm"
          >
            {/* Help & FAQ */}
            <Pressable
              onPress={() => setActiveDetail(helpSetting)}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255,255,255,0.05)'
                      : 'rgba(0,0,0,0.03)'
                    : 'transparent',
                  borderBottomColor: colors.border,
                  borderBottomWidth: 1,
                },
              ]}
              className="flex-row items-center justify-between p-3.5"
              accessibilityRole="button"
            >
              <View className="flex-row items-center flex-1 mr-2 min-w-0">
                <View
                  style={{ backgroundColor: isDark ? '#1F2430' : '#F1F3F6' }}
                  className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                >
                  <Ionicons
                    name="help-circle-outline"
                    size={18}
                    color={colors.iconPrimary}
                  />
                </View>
                <View className="flex-1 min-w-0">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-semibold"
                  >
                    Help & Support
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textSecondary }}
                    className="text-xs mt-0.5"
                  >
                    Frequently asked questions & student support
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.iconSecondary} />
            </Pressable>

            {/* Terms of Service */}
            <Pressable
              onPress={() => setActiveDetail(termsSetting)}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255,255,255,0.05)'
                      : 'rgba(0,0,0,0.03)'
                    : 'transparent',
                },
              ]}
              className="flex-row items-center justify-between p-3.5"
              accessibilityRole="button"
            >
              <View className="flex-row items-center flex-1 mr-2 min-w-0">
                <View
                  style={{ backgroundColor: isDark ? '#1F2430' : '#F1F3F6' }}
                  className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                >
                  <Ionicons
                    name="document-text-outline"
                    size={18}
                    color={colors.iconPrimary}
                  />
                </View>
                <View className="flex-1 min-w-0">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-semibold"
                  >
                    Terms of Service
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textSecondary }}
                    className="text-xs mt-0.5"
                  >
                    Student guidelines and campus community terms
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.iconSecondary} />
            </Pressable>
          </View>

          {/* Group 4: Account Actions & Danger Zone */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="rounded-2xl border mb-5 overflow-hidden shadow-sm"
          >
            {/* Log Out */}
            <Pressable
              onPress={handleLogout}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255,255,255,0.05)'
                      : 'rgba(0,0,0,0.03)'
                    : 'transparent',
                  borderBottomColor: colors.border,
                  borderBottomWidth: 1,
                },
              ]}
              className="flex-row items-center justify-between p-3.5"
              accessibilityRole="button"
              accessibilityLabel="Sign out of account"
            >
              <View className="flex-row items-center flex-1 mr-2 min-w-0">
                <View
                  style={{ backgroundColor: isDark ? '#1F2430' : '#F1F3F6' }}
                  className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                >
                  <Ionicons
                    name="log-out-outline"
                    size={18}
                    color={colors.iconPrimary}
                  />
                </View>
                <View className="flex-1 min-w-0">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-semibold"
                  >
                    Log Out
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textSecondary }}
                    className="text-xs mt-0.5"
                  >
                    Sign out of this session
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.iconSecondary} />
            </Pressable>

            {/* Delete Account */}
            <Pressable
              onPress={() => setDeleteConfirmVisible(true)}
              style={({ pressed }) => [
                {
                  backgroundColor: pressed
                    ? 'rgba(229,57,53,0.12)'
                    : 'rgba(229,57,53,0.04)',
                },
              ]}
              className="flex-row items-center justify-between p-3.5"
              accessibilityRole="button"
              accessibilityLabel="Permanently delete account"
            >
              <View className="flex-row items-center flex-1 mr-2 min-w-0">
                <View
                  style={{ backgroundColor: 'rgba(229,57,53,0.12)' }}
                  className="w-9 h-9 rounded-xl items-center justify-center mr-3 border border-red-500/20"
                >
                  <Ionicons
                    name="trash-outline"
                    size={18}
                    color={colors.danger}
                  />
                </View>
                <View className="flex-1 min-w-0">
                  <Text
                    style={{ color: colors.danger }}
                    className="text-sm font-semibold"
                  >
                    Delete Account
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: 'rgba(229,57,53,0.7)' }}
                    className="text-xs mt-0.5"
                  >
                    Permanently delete account and all profile data
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.danger} />
            </Pressable>
          </View>
        </ScrollView>

        {/* ================= DETAIL POPUP DIALOG ================= */}
        {activeDetail && (
          <Modal
            visible={!!activeDetail}
            transparent
            animationType="fade"
            onRequestClose={() => setActiveDetail(null)}
          >
            <View className="flex-1 items-center justify-center bg-black/75 px-5">
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="w-full max-w-sm rounded-3xl border shadow-2xl overflow-hidden"
              >
                {/* Header */}
                <View
                  style={{ borderBottomColor: colors.border }}
                  className="flex-row items-center justify-between px-4 py-3.5 border-b"
                >
                  <View className="flex-row items-center flex-1 mr-2">
                    <View
                      style={{ backgroundColor: isDark ? '#1F2430' : '#F1F3F6' }}
                      className="w-8 h-8 rounded-lg items-center justify-center mr-2.5"
                    >
                      <Ionicons
                        name={activeDetail.icon}
                        size={17}
                        color={colors.iconPrimary}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.textPrimary }}
                      className="text-base font-bold flex-1"
                    >
                      {activeDetail.heading}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => setActiveDetail(null)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="p-1 active:opacity-60"
                  >
                    <Ionicons name="close" size={20} color={colors.iconPrimary} />
                  </Pressable>
                </View>

                {/* Body */}
                <View className="p-4 space-y-3.5">
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs leading-relaxed"
                  >
                    {activeDetail.description}
                  </Text>

                  {/* Points list */}
                  <View
                    style={{
                      backgroundColor: isDark ? '#171A20' : '#F8FAFC',
                      borderColor: colors.border,
                    }}
                    className="rounded-2xl border overflow-hidden"
                  >
                    {activeDetail.points.map((pt, i) => (
                      <View
                        key={i}
                        style={{
                          borderBottomColor: colors.border,
                          borderBottomWidth: i === activeDetail.points.length - 1 ? 0 : 1,
                        }}
                        className="flex-row items-center justify-between px-3.5 py-2.5"
                      >
                        <Text
                          style={{ color: colors.textSecondary }}
                          className="text-xs font-medium"
                        >
                          {pt.label}
                        </Text>
                        <View className="flex-row items-center">
                          <Text
                            style={{ color: colors.textPrimary }}
                            className="text-xs font-semibold mr-1.5"
                          >
                            {pt.value}
                          </Text>
                          {pt.status && (
                            <View className="px-1.5 py-0.5 rounded-full bg-emerald-500/15">
                              <Text className="text-[10px] font-bold text-emerald-500">
                                {pt.status}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Informative Note */}
                  <View
                    style={{
                      backgroundColor: isDark ? '#1F2430' : '#F1F5F9',
                      borderColor: colors.border,
                    }}
                    className="flex-row items-start p-3 rounded-xl border"
                  >
                    <Ionicons
                      name="information-circle-outline"
                      size={16}
                      color={colors.active}
                      style={{ marginRight: 8, marginTop: 1 }}
                    />
                    <Text
                      style={{ color: colors.textTertiary }}
                      className="text-xs leading-relaxed flex-1"
                    >
                      {activeDetail.footerNote}
                    </Text>
                  </View>

                  {/* Got It Button */}
                  <Pressable
                    onPress={() => setActiveDetail(null)}
                    style={{ backgroundColor: colors.active }}
                    className="w-full py-2.5 rounded-xl items-center justify-center active:opacity-85 shadow-sm"
                  >
                    <Text style={{ color: colors.activeText }} className="font-bold text-xs">
                      Got It
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>
        )}

        {/* ================= DELETE CONFIRMATION MODAL ================= */}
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
                Delete Account Forever?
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
                    <ActivityIndicator color={colors.activeText} size="small" />
                  ) : (
                    <Text style={{ color: colors.activeText }} className="text-xs font-bold">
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
