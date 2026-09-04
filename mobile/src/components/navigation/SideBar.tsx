import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AuthModal, useAuth } from '@/features/auth';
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
      <Ionicons
        name={icon}
        size={22}
        color={isDanger ? '#E53935' : iconColor}
      />
      <Text
        className={`ml-5 text-[15px] ${isDanger ? 'font-semibold text-danger' : 'font-medium'}`}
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
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark, toggleTheme } = useTheme();
  const { isAuthenticated, user, signOut } = useAuth();

  // Telegram-style account switch dropdown state
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);

  // Controlled mount lifecycle to eliminate trace/flicker on open/close
  const [isMounted, setIsMounted] = useState(visible);
  const translateX = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const isClosingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      isClosingRef.current = false;
      setIsMounted(true);
      translateX.setValue(-DRAWER_WIDTH);
      backdropOpacity.setValue(0);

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
    } else if (isMounted && !isClosingRef.current) {
      isClosingRef.current = true;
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
          setIsMounted(false);
          isClosingRef.current = false;
          setAccountDropdownOpen(false);
        }
      });
    }
  }, [visible]);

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
      handleClose();
      if (route) {
        setTimeout(() => {
          router.push(route as any);
        }, 120);
      }
    },
    [handleClose, router]
  );

  const handleOpenAuth = useCallback(() => {
    handleClose();
    setTimeout(() => {
      setAuthModalVisible(true);
    }, 120);
  }, [handleClose]);

  const handleLogout = useCallback(async () => {
    handleClose();
    await signOut();
  }, [handleClose, signOut]);

  const displayName = user?.username || user?.email?.split('@')[0] || 'Feysel Yassin';
  const displayIdentifier = user?.phone || user?.email || '+251 717648329';
  const iconColor = isDark ? '#9EA4B0' : '#5E6573';
  const textColor = isDark ? '#F2F3F5' : '#17191D';

  if (!isMounted) {
    return (
      <AuthModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
      />
    );
  }

  return (
    <>
      <Modal
        visible={isMounted}
        transparent={true}
        statusBarTranslucent={true}
        hardwareAccelerated={true}
        animationType="none"
        onRequestClose={handleClose}
      >
        <View style={StyleSheet.absoluteFillObject}>
          {/* Telegram-style Subtle Dimmed Backdrop (underlying screen remains crisp and visible) */}
          <Animated.View
            style={[
              StyleSheet.absoluteFillObject,
              {
                backgroundColor: 'rgba(0, 0, 0, 0.42)',
                opacity: backdropOpacity,
              },
            ]}
          >
            <Pressable
              style={StyleSheet.absoluteFillObject}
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
                borderRightColor: colors.border,
                paddingTop: Math.max(insets.top, 20) + 6,
              },
            ]}
            className="border-r justify-between"
          >
            <View className="flex-1">
              {/* ================= TELEGRAM-STYLE SEAMLESS TOP PROFILE ================= */}
              {isAuthenticated && user ? (
                <View className="px-4 pb-2">
                  {/* Top Row: Avatar on Left, Sun/Moon Theme Toggle on Right */}
                  <View className="flex-row items-center justify-between mb-3.5">
                    {/* Large Circular Avatar */}
                    <View className="w-16 h-16 rounded-full bg-[#5B96F7] items-center justify-center shadow-sm">
                      <Text className="text-2xl font-bold text-white">
                        {displayName.charAt(0).toUpperCase()}
                      </Text>
                    </View>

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
                        <Ionicons
                          name="checkmark-circle"
                          size={15}
                          color={colors.verification}
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        className="text-xs mt-0.5 font-medium"
                        style={{ color: isDark ? colors.textSecondary : '#5F636B' }}
                      >
                        {displayIdentifier}
                      </Text>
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
                    <View className="mt-2.5 pt-1 border-t border-border-light dark:border-border">
                      {/* Active Account */}
                      <View className="flex-row items-center justify-between py-2 px-1">
                        <View className="flex-row items-center flex-1 mr-2">
                          <View className="relative mr-3">
                            <View className="w-8 h-8 rounded-full bg-[#5B96F7] items-center justify-center">
                              <Text className="text-xs font-bold text-white">
                                {displayName.charAt(0).toUpperCase()}
                              </Text>
                            </View>
                            {/* Blue checkmark badge on avatar corner like Telegram */}
                            <View className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#3B82F6] items-center justify-center border border-background-light dark:border-background">
                              <Ionicons name="checkmark-sharp" size={9} color="#FFFFFF" />
                            </View>
                          </View>
                          <Text
                            numberOfLines={1}
                            className="text-sm font-semibold"
                            style={{ color: textColor }}
                          >
                            {displayName}
                          </Text>
                        </View>
                      </View>

                      {/* + Add Account Row */}
                      <Pressable
                        onPress={handleOpenAuth}
                        className="flex-row items-center py-2 px-1 active:opacity-70"
                      >
                        <View className="w-8 h-8 items-center justify-center mr-3">
                          <Ionicons
                            name="add"
                            size={22}
                            color={textColor}
                          />
                        </View>
                        <Text
                          className="text-sm font-medium"
                          style={{ color: textColor }}
                        >
                          Add Account
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              ) : (
                /* Telegram-style Guest Header */
                <View className="px-4 pb-2">
                  <View className="flex-row items-center justify-between mb-3">
                    <View className="w-16 h-16 rounded-full bg-[#5B96F7] items-center justify-center">
                      <Ionicons name="person" size={28} color="#FFFFFF" />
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

              {/* Clean Divider between Profile and Menu Items */}
              <View className="h-[1px] bg-border-light dark:border-border mx-3 my-1" />

              {/* ================= SCROLLABLE NAVIGATION ITEMS ================= */}
              <ScrollView
                showsVerticalScrollIndicator={false}
                className="flex-1 px-2 pt-1"
              >
                {/* 1. Home */}
                <MenuItem
                  icon="home-outline"
                  title="Home"
                  onPress={() => handleNavigate('/(tabs)')}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* 2. Find Tutor */}
                <MenuItem
                  icon="school-outline"
                  title="Find Tutor"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* 3. Promote */}
                <MenuItem
                  icon="megaphone-outline"
                  title="Promote"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* Divider */}
                <View className="h-[1px] bg-border-light dark:bg-border my-2 mx-3" />

                {/* 4. Marketplace */}
                <MenuItem
                  icon="cart-outline"
                  title="Marketplace"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* 5. Campus Delivery */}
                <MenuItem
                  icon="bicycle-outline"
                  title="Campus Delivery"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* 6. Lost Item */}
                <MenuItem
                  icon="search-outline"
                  title="Lost Item"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* 7. Play Chess */}
                <MenuItem
                  icon="trophy-outline"
                  title="Play Chess"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* Divider */}
                <View className="h-[1px] bg-border-light dark:bg-border my-2 mx-3" />

                {/* 8. Saved */}
                <MenuItem
                  icon="bookmark-outline"
                  title="Saved"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* 9. Downloads */}
                <MenuItem
                  icon="download-outline"
                  title="Downloads"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* Divider */}
                <View className="h-[1px] bg-border-light dark:bg-border my-2 mx-3" />

                {/* 10. Settings */}
                <MenuItem
                  icon="settings-outline"
                  title="Settings"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* 11. Help */}
                <MenuItem
                  icon="help-circle-outline"
                  title="Help"
                  onPress={() => handleNavigate()}
                  iconColor={iconColor}
                  textColor={textColor}
                />

                {/* 12. Logout (Only when authenticated) */}
                {isAuthenticated && (
                  <>
                    <View className="h-[1px] bg-border-light dark:bg-border my-2 mx-3" />
                    <MenuItem
                      icon="log-out-outline"
                      title="Logout"
                      onPress={handleLogout}
                      iconColor="#E53935"
                      textColor="#E53935"
                      isDanger={true}
                    />
                  </>
                )}
              </ScrollView>
            </View>

            {/* ================= BOTTOM FOOTER: BRAND & VERSION ================= */}
            <View
              style={{
                paddingBottom: Math.max(insets.bottom, 14) + 6,
                paddingTop: 10,
              }}
              className="border-t border-border-light dark:border-border items-center px-4"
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
      </Modal>

      {/* Global Auth Modal */}
      <AuthModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
      />
    </>
  );
});

const styles = StyleSheet.create({
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
  },
  menuItem: {
    minHeight: 46,
  },
});

export default SideBar;
