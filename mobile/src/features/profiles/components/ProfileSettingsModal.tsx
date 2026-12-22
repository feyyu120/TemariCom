import React, { memo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { HelpSupportModal } from '@/components/common/HelpSupportModal';
import { useTheme } from '@/theme';
import { useAuth } from '@/features/auth/context/AuthContext';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';

const TERMS_URL = 'https://www.temaricom.tech/terms';
const PRIVACY_URL = 'https://www.temaricom.tech/privacy';
const ABOUT_URL = 'https://www.temaricom.tech/about';

interface ProfileSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenEditProfile: () => void;
  onOpenAddAccount: () => void;
  onDeleteAccount: () => Promise<void>;
}

type ActivePopup = 'notifications' | 'terms' | null;

const ProfileSettingsModalContent = memo(function ProfileSettingsModalContent({
  visible,
  onClose,
  onOpenEditProfile,
  onOpenAddAccount,
  onDeleteAccount,
}: ProfileSettingsModalProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user, accounts, activeAccountId, switchAccount, signOut } = useAuth();

  const [isAccountsOpen, setIsAccountsOpen] = useState(false);
  const [activePopup, setActivePopup] = useState<ActivePopup>(null);
  const [helpVisible, setHelpVisible] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleOpenExternalUrl = (url: string, fallbackMessage?: string) => {
    Linking.openURL(url).catch(() => {
      Alert.alert('Unable to Open Link', fallbackMessage || `Please visit ${url}`);
    });
  };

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

  const iconBg = isDark ? '#1F2430' : '#E8EBF0';
  const pressedBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';

  const settingRows: {
    key: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    danger?: boolean;
  }[] = [
    {
      key: 'privacy',
      label: 'Privacy',
      icon: 'shield-checkmark-outline',
      onPress: () => {},
    },
    {
      key: 'notifications',
      label: 'Notifications & Alerts',
      icon: 'notifications-outline',
      onPress: () => setActivePopup('notifications'),
    },
    {
      key: 'help',
      label: 'Help & Support',
      icon: 'help-circle-outline',
      onPress: () => setHelpVisible(true),
    },
    {
      key: 'terms',
      label: 'Terms of Service',
      icon: 'document-text-outline',
      onPress: () => setActivePopup('terms'),
    },
    {
      key: 'about',
      label: 'About',
      icon: 'information-circle-outline',
      onPress: () => handleOpenExternalUrl(ABOUT_URL),
    },
    {
      key: 'logout',
      label: 'Log Out',
      icon: 'log-out-outline',
      onPress: handleLogout,
    },
    {
      key: 'delete',
      label: 'Delete Account',
      icon: 'trash-outline',
      onPress: () => setDeleteConfirmVisible(true),
      danger: true,
    },
  ];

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
            borderBottomColor: colors.borderSubtle,
            borderBottomWidth: 1,
            backgroundColor: colors.background,
          }}
          className="flex-row items-center justify-between px-4 pb-3.5 pt-1"
        >
          <Pressable
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="p-1 active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel="Close settings"
          >
            <Ionicons name="close" size={26} color={colors.iconPrimary} />
          </Pressable>

          <Text style={{ color: colors.textPrimary }} className="text-lg font-bold">
            Settings
          </Text>

          <View style={{ width: 28 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        >
          {/* 1. Profile Row + Pencil Edit + Connected Accounts Dropdown directly on screen */}
          {user && (
            <View
              style={{
                borderBottomColor: colors.borderSubtle,
                borderBottomWidth: 6,
              }}
            >
              <View className="flex-row items-center justify-between px-5 py-4">
                <Pressable
                  onPress={() => setIsAccountsOpen((prev) => !prev)}
                  className="flex-row items-center flex-1 mr-3 min-w-0 active:opacity-75"
                  accessibilityRole="button"
                  accessibilityLabel="Toggle connected accounts"
                >
                  {avatarUrl ? (
                    <Image
                      source={{ uri: avatarUrl }}
                      style={{ width: 50, height: 50, borderRadius: 25 }}
                      contentFit="cover"
                      transition={200}
                      className="mr-3.5 border"
                    />
                  ) : (
                    <View
                      style={{ backgroundColor: iconBg }}
                      className="w-[50px] h-[50px] rounded-full items-center justify-center mr-3.5"
                    >
                      <Ionicons
                        name="person"
                        size={24}
                        color={isDark ? '#9CA3AF' : '#64748B'}
                      />
                    </View>
                  )}

                  <View className="flex-row items-center flex-1 min-w-0">
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.textPrimary }}
                      className="text-[17px] font-bold shrink"
                    >
                      {displayName}
                    </Text>
                    <Ionicons
                      name={isAccountsOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.iconSecondary}
                      style={{ marginLeft: 8 }}
                    />
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenEditProfile();
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={{
                    backgroundColor: iconBg,
                    borderColor: colors.border,
                  }}
                  className="w-10 h-10 rounded-xl border items-center justify-center active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel="Edit profile"
                >
                  <Ionicons
                    name="pencil-outline"
                    size={19}
                    color={colors.iconPrimary}
                  />
                </Pressable>
              </View>

              {/* Connected Accounts Dropdown Content */}
              {isAccountsOpen && (
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderTopColor: colors.borderSubtle,
                    borderTopWidth: 1,
                  }}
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
                          borderBottomColor: colors.borderSubtle,
                          borderBottomWidth: 1,
                        }}
                        className="flex-row items-center justify-between px-5 py-3.5 active:opacity-75"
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
                              className="w-9 h-9 rounded-full items-center justify-center mr-3"
                            >
                              <Ionicons name="person" size={16} color="#FFFFFF" />
                            </View>
                          )}
                          <Text
                            numberOfLines={1}
                            style={{
                              color: colors.textPrimary,
                              fontWeight: isCurrent ? '700' : '600',
                            }}
                            className="text-[15px] shrink"
                          >
                            {accName}
                          </Text>
                        </View>

                        {isCurrent ? (
                          <View
                            style={{ backgroundColor: colors.active }}
                            className="w-6 h-6 rounded-full items-center justify-center"
                          >
                            <Ionicons
                              name="checkmark"
                              size={14}
                              color={colors.activeText}
                            />
                          </View>
                        ) : (
                          <Text
                            style={{ color: colors.textSecondary }}
                            className="text-sm font-semibold"
                          >
                            Switch
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenAddAccount();
                    }}
                    className="flex-row items-center justify-center py-3.5 px-5 active:opacity-70"
                  >
                    <Ionicons
                      name="add-circle-outline"
                      size={19}
                      color={colors.textPrimary}
                      style={{ marginRight: 7 }}
                    />
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-sm font-bold"
                    >
                      {accounts.length >= 2 ? 'Add Account' : 'Connect Second Account'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {/* 2-8: Open Full-Screen Settings List (No Card Container) */}
          <View className="pt-1">
            {settingRows.map((row, index) => {
              const isLast = index === settingRows.length - 1;
              const isDividerGap = row.key === 'about';
              return (
                <Pressable
                  key={row.key}
                  onPress={row.onPress}
                  style={({ pressed }) => [
                    {
                      backgroundColor: row.danger
                        ? pressed
                          ? 'rgba(229,57,53,0.12)'
                          : 'transparent'
                        : pressed
                        ? pressedBg
                        : 'transparent',
                      borderBottomColor: colors.borderSubtle,
                      borderBottomWidth: isLast ? 0 : isDividerGap ? 6 : 1,
                    },
                  ]}
                  className="flex-row items-center justify-between px-5 py-4"
                  accessibilityRole="button"
                  accessibilityLabel={row.label}
                >
                  <View className="flex-row items-center flex-1 mr-3 min-w-0">
                    <View
                      style={{
                        backgroundColor: row.danger ? 'rgba(229,57,53,0.12)' : iconBg,
                      }}
                      className="w-10 h-10 rounded-xl items-center justify-center mr-4"
                    >
                      <Ionicons
                        name={row.icon}
                        size={21}
                        color={row.danger ? colors.danger : colors.iconPrimary}
                      />
                    </View>
                    <Text
                      style={{ color: row.danger ? colors.danger : colors.textPrimary }}
                      className="text-[16px] font-semibold"
                    >
                      {row.label}
                    </Text>
                  </View>
                  <Ionicons
                    name={row.key === 'about' ? 'open-outline' : 'chevron-forward'}
                    size={18}
                    color={row.danger ? colors.danger : colors.iconSecondary}
                  />
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {/* ================= SHARED HELP & SUPPORT MODAL ================= */}
        <HelpSupportModal
          visible={helpVisible}
          onClose={() => setHelpVisible(false)}
        />

        {/* ================= POPUP MODAL (Notifications / Terms) ================= */}
        {activePopup && (
          <Modal
            visible
            transparent
            animationType="fade"
            onRequestClose={() => setActivePopup(null)}
          >
            <View className="flex-1 items-center justify-center bg-black/75 px-5">
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="w-full max-w-sm rounded-3xl border shadow-2xl overflow-hidden"
              >
                <View
                  style={{ borderBottomColor: colors.border }}
                  className="flex-row items-center justify-between px-4 py-3.5 border-b"
                >
                  <View className="flex-row items-center flex-1 mr-2">
                    <View
                      style={{ backgroundColor: iconBg }}
                      className="w-8 h-8 rounded-lg items-center justify-center mr-2.5"
                    >
                      <Ionicons
                        name={
                          activePopup === 'notifications'
                            ? 'notifications-outline'
                            : 'document-text-outline'
                        }
                        size={17}
                        color={colors.iconPrimary}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.textPrimary }}
                      className="text-base font-bold flex-1"
                    >
                      {activePopup === 'notifications'
                        ? 'Notifications & Alerts'
                        : 'Terms & Privacy'}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => setActivePopup(null)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="p-1 active:opacity-60"
                  >
                    <Ionicons name="close" size={20} color={colors.iconPrimary} />
                  </Pressable>
                </View>

                <View className="p-4">
                  {activePopup === 'notifications' && (
                    <View
                      style={{
                        backgroundColor: isDark ? '#171A20' : '#F8FAFC',
                        borderColor: colors.border,
                      }}
                      className="flex-row items-center justify-between px-4 py-3 rounded-2xl border mb-4"
                    >
                      <Text
                        style={{ color: colors.textPrimary }}
                        className="text-sm font-semibold"
                      >
                        Notifications & Alerts
                      </Text>
                      <Switch
                        value={notificationsEnabled}
                        onValueChange={setNotificationsEnabled}
                        trackColor={{
                          false: isDark ? '#374151' : '#CBD5E1',
                          true: '#10B981',
                        }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  )}

                  {activePopup === 'terms' && (
                    <View
                      style={{
                        backgroundColor: isDark ? '#171A20' : '#F8FAFC',
                        borderColor: colors.border,
                      }}
                      className="rounded-2xl border overflow-hidden mb-4"
                    >
                      <Pressable
                        onPress={() => handleOpenExternalUrl(TERMS_URL)}
                        style={{
                          borderBottomColor: colors.border,
                          borderBottomWidth: 1,
                        }}
                        className="flex-row items-center justify-between px-4 py-3.5 active:opacity-75"
                        accessibilityRole="link"
                        accessibilityLabel="Open Terms of Service"
                      >
                        <Text
                          style={{ color: colors.textPrimary }}
                          className="text-sm font-semibold underline"
                        >
                          Terms of Service
                        </Text>
                        <Ionicons
                          name="open-outline"
                          size={16}
                          color={colors.iconSecondary}
                        />
                      </Pressable>

                      <Pressable
                        onPress={() => handleOpenExternalUrl(PRIVACY_URL)}
                        className="flex-row items-center justify-between px-4 py-3.5 active:opacity-75"
                        accessibilityRole="link"
                        accessibilityLabel="Open Privacy Policy"
                      >
                        <Text
                          style={{ color: colors.textPrimary }}
                          className="text-sm font-semibold underline"
                        >
                          Privacy Policy
                        </Text>
                        <Ionicons
                          name="open-outline"
                          size={16}
                          color={colors.iconSecondary}
                        />
                      </Pressable>
                    </View>
                  )}

                  <Pressable
                    onPress={() => setActivePopup(null)}
                    style={{ backgroundColor: colors.active }}
                    className="w-full py-2.5 rounded-xl items-center justify-center active:opacity-85 shadow-sm"
                  >
                    <Text style={{ color: colors.activeText }} className="font-bold text-xs">
                      Done
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>
        )}

        {/* ================= DELETE CONFIRMATION MODAL ================= */}
        {deleteConfirmVisible && (
          <Modal
            visible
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
        )}
      </View>
    </Modal>
  );
});

export const ProfileSettingsModal = memo(function ProfileSettingsModal(
  props: ProfileSettingsModalProps
) {
  if (!props.visible) return null;
  return <ProfileSettingsModalContent {...props} />;
});

export default ProfileSettingsModal;
