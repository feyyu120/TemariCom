import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Dimensions,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, Octicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import { PremiumModal } from '@/components/common/PremiumModal';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { profileService } from '@/features/profiles/services/profileService';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';
import { useTheme } from '@/theme';

const SCREEN_WIDTH = Dimensions.get('window').width;
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.78, 305);

export interface SideBarProps {
  visible?: boolean;
  onClose?: () => void;
  activeItem?: string;
}

// Telegram-style clean menu item: NO active background, transparent by default, subtle press feedback
interface MenuItemProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  onPress: () => void;
  iconColor: string;
  textColor: string;
  isDanger?: boolean;
}

const MenuItem = memo(function MenuItem({
  icon,
  title,
  onPress,
  iconColor,
  textColor,
  isDanger = false,
}: MenuItemProps) {
  const { isDark } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuItem,
        pressed && {
          backgroundColor: isDanger
            ? 'rgba(229, 57, 53, 0.1)'
            : isDark
            ? 'rgba(255, 255, 255, 0.07)'
            : 'rgba(0, 0, 0, 0.05)',
        },
      ]}
      className="flex-row items-center px-4 py-3 rounded-lg mx-1 my-0.5"
    >
      {icon === 'home-outline' ? (
        <Octicons
          name="home"
          size={22}
          color={isDanger ? '#E53935' : iconColor}
        />
      ) : (
        <Ionicons
          name={icon}
          size={24}
          color={isDanger ? '#E53935' : iconColor}
        />
      )}
      <Text
        className={`ml-5 text-[16.5px] ${isDanger ? 'font-semibold text-danger' : 'font-medium'}`}
        style={{ color: isDanger ? '#E53935' : textColor }}
      >
        {title}
      </Text>
    </Pressable>
  );
});

export const SideBar = memo(function SideBar({
  visible = false,
  onClose,
}: SideBarProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark, toggleTheme } = useTheme();
  const {
    isAuthenticated,
    user,
    accounts,
    activeAccountId,
    switchAccount,
    signOut,
    updateUser,
  } = useAuth();

  const [imageError, setImageError] = useState(false);
  const hasSyncedProfileRef = useRef<string | null>(null);

  // Lazy sync: Only fetch if avatar_url is missing and hasn't been fetched yet for this account
  useEffect(() => {
    if (
      visible &&
      isAuthenticated &&
      activeAccountId &&
      !user?.avatar_url &&
      hasSyncedProfileRef.current !== activeAccountId
    ) {
      hasSyncedProfileRef.current = activeAccountId;
      profileService
        .getMyProfile()
        .then((data) => {
          if (data?.user) {
            updateUser(data.user);
          }
        })
        .catch(() => {
          hasSyncedProfileRef.current = null;
        });
    }
  }, [visible, isAuthenticated, activeAccountId, user?.avatar_url, updateUser]);

  // Telegram-style account switch dropdown state
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [premiumModalVisible, setPremiumModalVisible] = useState(false);

  // Pre-rendered overlay lifecycle with instant pointerEvents control
  const [pointerEvents, setPointerEvents] = useState<'auto' | 'none'>(
    visible ? 'auto' : 'none'
  );
  const translateX = useRef(new Animated.Value(visible ? 0 : -DRAWER_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(visible ? 1 : 0)).current;

  // Handle hardware Back button on Android
  useEffect(() => {
    if (visible) {
      const onBackPress = () => {
        onClose?.();
        return true;
      };
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress
      );
      return () => subscription.remove();
    }
  }, [visible, onClose]);

  // Smooth slide in/out animations with zero layout thrashing
  useEffect(() => {
    if (visible) {
      setPointerEvents('auto');
      Animated.parallel([
        Animated.timing(translateX, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateX, {
          toValue: -DRAWER_WIDTH,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setPointerEvents('none');
          setAccountDropdownOpen(false);
        }
      });
    }
  }, [visible, translateX, backdropOpacity]);

  const handleClose = useCallback(() => {
    onClose?.();
  }, [onClose]);

  // Swipe left gesture on drawer to close smoothly
  const drawerPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          const { dx, dy } = gestureState;
          return Math.abs(dx) > Math.abs(dy) * 1.5 && dx < -12;
        },
        onPanResponderMove: (_, gestureState) => {
          const { dx } = gestureState;
          if (dx < 0) {
            translateX.setValue(Math.max(dx, -DRAWER_WIDTH));
            backdropOpacity.setValue((DRAWER_WIDTH + dx) / DRAWER_WIDTH);
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          const { dx, vx } = gestureState;
          if (dx < -50 || vx < -0.3) {
            handleClose();
          } else {
            Animated.parallel([
              Animated.spring(translateX, {
                toValue: 0,
                bounciness: 0,
                useNativeDriver: true,
              }),
              Animated.timing(backdropOpacity, {
                toValue: 1,
                duration: 150,
                useNativeDriver: true,
              }),
            ]).start();
          }
        },
      }),
    [handleClose, translateX, backdropOpacity]
  );

  const handleNavigate = useCallback(
    (route?: string) => {
      setPointerEvents('none');
      handleClose();
      if (route) {
        setTimeout(() => {
          router.push(route as any);
        }, 80);
      }
    },
    [handleClose]
  );

  const handleOpenAuth = useCallback(() => {
    handleClose();
    setTimeout(() => {
      if (accounts.length >= 2) {
        setPremiumModalVisible(true);
      } else {
        setAuthModalVisible(true);
      }
    }, 120);
  }, [handleClose, accounts.length]);

  const handleLogout = useCallback(async () => {
    handleClose();
    await signOut();
  }, [handleClose, signOut]);

  const avatarUrl = resolveAvatarUrl(user?.avatar_url);

  useEffect(() => {
    setImageError(false);
  }, [avatarUrl]);

  const displayName =
    user?.full_name?.trim() ||
    user?.username ||
    user?.email?.split('@')[0] ||
    'Temari Student';
  const displayIdentifier = user?.phone || user?.email || '';
  const iconColor = isDark ? '#9EA4B0' : '#5E6573';
  const textColor = isDark ? '#F2F3F5' : '#17191D';

  return (
    <>
      {/* Absolute Root Overlay - Pre-rendered at app launch with clean display hiding when idle */}
      <View
        pointerEvents={pointerEvents}
        style={[
          styles.overlayContainer,
          { display: pointerEvents === 'none' && !visible ? 'none' : 'flex' },
        ]}
      >
        {/* Telegram-style Subtle Dimmed Backdrop */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: 'rgba(0, 0, 0, 0.42)',
              opacity: backdropOpacity,
            },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel="Close sidebar"
          />
        </Animated.View>

        {/* Drawer Panel */}
        <Animated.View
          {...drawerPanResponder.panHandlers}
          style={[
            styles.drawer,
            {
              width: DRAWER_WIDTH,
              transform: [{ translateX }],
              backgroundColor: isDark ? colors.background : colors.surface,
              paddingTop: Math.max(insets.top, 20) + 6,
            },
          ]}
          className="justify-between"
        >
          <View className="flex-1">
            {/* ================= TELEGRAM-STYLE SEAMLESS TOP PROFILE ================= */}
            {isAuthenticated && user ? (
              <View key="auth-header" className="px-4 pb-2">
                {/* Top Row: Avatar on Left, Sun/Moon Theme Toggle on Right */}
                <View className="flex-row items-center justify-between mb-3.5">
                  {/* Large Circular Avatar */}
                  <Pressable
                    onPress={() => handleNavigate('/profile')}
                    style={[
                      styles.avatarContainer,
                      {
                        backgroundColor:
                          avatarUrl && !imageError
                            ? isDark
                              ? '#1F2937'
                              : '#E5E7EB'
                            : isDark
                            ? '#1F2430'
                            : '#E2E8F0',
                        borderColor: colors.border,
                      },
                    ]}
                    className="w-16 h-16 rounded-full overflow-hidden items-center justify-center shadow-sm border active:opacity-80"
                    accessibilityRole="button"
                    accessibilityLabel="View your profile"
                  >
                    {avatarUrl && !imageError ? (
                      <Image
                        source={{ uri: avatarUrl }}
                        style={styles.avatarImage}
                        contentFit="cover"
                        transition={200}
                        cachePolicy="memory-disk"
                        onError={() => setImageError(true)}
                      />
                    ) : (
                      /* User icon fallback instead of character */
                      <Ionicons
                        name="person"
                        size={30}
                        color={isDark ? '#9CA3AF' : '#64748B'}
                      />
                    )}
                  </Pressable>

                  {/* Clean Sun/Moon Dark/Light Mode Toggle */}
                  <Pressable
                    onPress={toggleTheme}
                    className="w-10 h-10 rounded-full items-center justify-center active:opacity-60"
                    accessibilityRole="button"
                    accessibilityLabel="Toggle dark mode"
                  >
                    <Ionicons
                      name={isDark ? 'sunny' : 'moon-outline'}
                      size={22}
                      color={isDark ? '#F2F3F5' : '#17191D'}
                    />
                  </Pressable>
                </View>

                {/* Name & Phone Row with Dropdown Chevron */}
                <Pressable
                  onPress={() => setAccountDropdownOpen((prev) => !prev)}
                  className="flex-row items-center justify-between active:opacity-75 py-1"
                >
                  <View className="flex-1 mr-2">
                    <View className="flex-row items-center">
                      <Text
                        numberOfLines={1}
                        className="text-[15px] font-bold mr-1.5"
                        style={{ color: textColor }}
                      >
                        {displayName}
                      </Text>
                      <VerificationBadge size={15} />
                    </View>
                    {displayIdentifier ? (
                      <Text
                        numberOfLines={1}
                        className="text-xs mt-0.5 font-medium"
                        style={{ color: isDark ? colors.textSecondary : '#5F636B' }}
                      >
                        {displayIdentifier}
                      </Text>
                    ) : null}
                  </View>

                  {/* Dropdown Chevron */}
                  <Ionicons
                    name={accountDropdownOpen ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color={isDark ? colors.textSecondary : '#17191D'}
                  />
                </Pressable>

                {/* Telegram-style Account Switcher Accordion */}
                {accountDropdownOpen && (
                  <View className="mt-2.5 pt-1">
                    {/* All Connected Accounts */}
                    {accounts.map((acc) => {
                      const isCurrentActive = acc.user.id === activeAccountId;
                      const accName =
                        acc.user.full_name?.trim() ||
                        acc.user.username ||
                        acc.user.email?.split('@')[0] ||
                        'Temari Student';
                      const accAvatarUrl = resolveAvatarUrl(acc.user.avatar_url);

                      return (
                        <Pressable
                          key={acc.user.id}
                          onPress={() => {
                            if (!isCurrentActive) {
                              switchAccount(acc.user.id);
                            }
                          }}
                          className="flex-row items-center justify-between py-2 px-1 active:opacity-75"
                        >
                          <View className="flex-row items-center flex-1 mr-2">
                            <View className="relative mr-3">
                              <View
                                style={{
                                  backgroundColor: accAvatarUrl
                                    ? isDark
                                      ? '#1F2937'
                                      : '#E5E7EB'
                                    : isDark
                                    ? '#1F2430'
                                    : '#E2E8F0',
                                  borderColor: colors.border,
                                }}
                                className="w-8 h-8 rounded-full overflow-hidden items-center justify-center border"
                              >
                                {accAvatarUrl ? (
                                  <Image
                                    source={{ uri: accAvatarUrl }}
                                    style={styles.accountAvatarImage}
                                    contentFit="cover"
                                    transition={200}
                                    cachePolicy="memory-disk"
                                  />
                                ) : (
                                  /* User icon fallback instead of character */
                                  <Ionicons
                                    name="person"
                                    size={16}
                                    color={isDark ? '#9CA3AF' : '#64748B'}
                                  />
                                )}
                              </View>
                              {/* Blue checkmark badge on active account corner like Telegram */}
                              {isCurrentActive && (
                                <View className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#3B82F6] items-center justify-center border border-background-light dark:border-background">
                                  <Ionicons name="checkmark-sharp" size={9} color="#FFFFFF" />
                                </View>
                              )}
                            </View>
                            <View className="flex-1">
                              <Text
                                numberOfLines={1}
                                className={`text-sm ${isCurrentActive ? 'font-bold' : 'font-medium'}`}
                                style={{ color: textColor }}
                              >
                                {accName}
                              </Text>
                              <Text
                                numberOfLines={1}
                                className="text-[11px]"
                                style={{
                                  color: isDark ? colors.textSecondary : '#5F636B',
                                }}
                              >
                                {acc.user.phone || acc.user.email || 'Active Account'}
                              </Text>
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}

                    {/* + Add Account Row */}
                    <Pressable
                      onPress={handleOpenAuth}
                      className="flex-row items-center py-2 px-1 active:opacity-70 mt-0.5"
                    >
                      <View className="w-8 h-8 items-center justify-center mr-3">
                        <Ionicons
                          name="add"
                          size={22}
                          color={textColor}
                        />
                      </View>
                      <View className="flex-1 flex-row items-center justify-between">
                        <Text
                          className="text-sm font-medium"
                          style={{ color: textColor }}
                        >
                          Add Account
                        </Text>
                        {accounts.length >= 2 && (
                          <View className="flex-row items-center px-2 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30">
                            <Ionicons
                              name="star"
                              size={10}
                              color="#F59E0B"
                              style={{ marginRight: 3 }}
                            />
                            <Text className="text-[10px] font-bold text-[#F59E0B]">
                              PREMIUM
                            </Text>
                          </View>
                        )}
                      </View>
                    </Pressable>
                  </View>
                )}
              </View>
            ) : (
              /* Telegram-style Guest Header */
              <View key="guest-header" className="px-4 pb-2">
                <View className="flex-row items-center justify-between mb-3">
                  <View
                    style={{ backgroundColor: isDark ? '#1F2430' : '#E2E8F0' }}
                    className="w-16 h-16 rounded-full items-center justify-center"
                  >
                    <Ionicons
                      name="person"
                      size={28}
                      color={isDark ? '#9CA3AF' : '#64748B'}
                    />
                  </View>
                  <Pressable
                    onPress={toggleTheme}
                    className="w-10 h-10 rounded-full items-center justify-center active:opacity-60"
                  >
                    <Ionicons
                      name={isDark ? 'sunny' : 'moon-outline'}
                      size={22}
                      color={isDark ? '#F2F3F5' : '#17191D'}
                    />
                  </Pressable>
                </View>

                <Text
                  className="text-base font-bold"
                  style={{ color: textColor }}
                >
                  TemariCom
                </Text>
                <Text
                  className="text-xs mt-0.5 mb-2 font-medium"
                  style={{ color: isDark ? colors.textSecondary : '#5F636B' }}
                >
                  Sign in to your student account
                </Text>

                <Pressable
                  onPress={handleOpenAuth}
                  className="flex-row items-center py-2 active:opacity-70"
                >
                  <View className="w-7 h-7 items-center justify-center mr-2">
                    <Ionicons name="add" size={22} color={textColor} />
                  </View>
                  <Text
                    className="text-sm font-semibold"
                    style={{ color: textColor }}
                  >
                    Add Account / Sign In
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Divider below Add Account and above Home */}
            <View
              className="h-[1px] mx-3 my-1"
              style={{ backgroundColor: colors.border }}
            />

            {/* ================= SCROLLABLE NAVIGATION ITEMS ================= */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              className="flex-1 px-2 pt-2"
            >
              {/* 1. Home */}
              <MenuItem
                icon="home-outline"
                title="Home"
                onPress={() => handleNavigate('/')}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 2. Find Tutor */}
              <MenuItem
                icon="book-outline"
                title="Find Tutor"
                onPress={() => handleNavigate('/tutor')}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 3. Lost Item */}
              <MenuItem
                icon="search-outline"
                title="Lost Item"
                onPress={() => handleNavigate('/lostfound')}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 4. Marketplace */}
              <MenuItem
                icon="cart-outline"
                title="Marketplace"
                onPress={() => handleNavigate('/(tabs)/marketplace')}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 5. Campus */}
              <MenuItem
                icon="school-outline"
                title="Campus"
                onPress={() => handleNavigate('/campus')}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 5. Marketplace */}
              <MenuItem
                icon="storefront-outline"
                title="Marketplace"
                onPress={() => handleNavigate('/marketplace')}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 6. Promote */}
              <MenuItem
                icon="megaphone-outline"
                title="Promote"
                onPress={() => handleNavigate()}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 7. Saved */}
              <MenuItem
                icon="bookmark-outline"
                title="Saved"
                onPress={() => handleNavigate()}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 8. Settings */}
              <MenuItem
                icon="settings-outline"
                title="Settings"
                onPress={() => handleNavigate('/(tabs)/profile?settings=true')}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 9. Help */}
              <MenuItem
                icon="help-circle-outline"
                title="Help"
                onPress={() => handleNavigate()}
                iconColor={iconColor}
                textColor={textColor}
              />

              {/* 11. Logout (Only when authenticated) */}
              {isAuthenticated && (
                <MenuItem
                  icon="log-out-outline"
                  title="Logout"
                  onPress={handleLogout}
                  iconColor="#E53935"
                  textColor="#E53935"
                  isDanger={true}
                />
              )}
            </ScrollView>
          </View>

          {/* ================= BOTTOM FOOTER: BRAND & VERSION ================= */}
          <View
            style={{
              paddingBottom: Math.max(insets.bottom, 14) + 6,
              paddingTop: 10,
              borderTopColor: colors.border,
              borderTopWidth: 1,
            }}
            className="items-center px-4"
          >
            <Text
              style={{ color: isDark ? colors.textPrimary : '#17191D' }}
              className="text-xs font-bold tracking-tight"
            >
              TemariCom For Android
            </Text>
            <Text
              style={{ color: isDark ? colors.textSecondary : '#5F636B' }}
              className="text-[11px] font-medium mt-0.5"
            >
              Version 1.0.0
            </Text>
          </View>
        </Animated.View>
      </View>

      {/* Global Auth Modal */}
      <AuthModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
      />

      {/* Premium Upgrade Modal for Account Limit */}
      <PremiumModal
        visible={premiumModalVisible}
        onClose={() => setPremiumModalVisible(false)}
        currentCount={accounts.length}
      />
    </>
  );
});

export default SideBar;

const styles = StyleSheet.create({
  overlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
  },
  menuItem: {
    minHeight: 46,
  },
  avatarContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 32,
  },
  accountAvatarImage: {
    width: '100%',
    height: '100%',
  },
});
