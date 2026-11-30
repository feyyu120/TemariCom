import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';

export type InAppToastType =
  | 'chat'
  | 'like'
  | 'comment'
  | 'follow'
  | 'connection_request'
  | 'connection_accepted'
  | 'system'
  | 'info'
  | 'success'
  | 'warning';

export interface InAppToastOptions {
  id?: string;
  type?: InAppToastType;
  title: string;
  message: string;
  avatarUrl?: string;
  iconName?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  duration?: number;
  onPress?: () => void;
  actionData?: Record<string, any>;
  metadata?: Record<string, any>;
}

interface InAppNotificationToastProps {
  toast: InAppToastOptions | null;
  onDismiss: () => void;
}

export const InAppNotificationToast: React.FC<InAppNotificationToastProps> = ({
  toast,
  onDismiss,
}) => {
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const [translateY] = useState(() => new Animated.Value(-120));
  const [opacity] = useState(() => new Animated.Value(0));
  const [dismissingToast, setDismissingToast] = useState<InAppToastOptions | null>(null);

  const dismiss = useCallback(() => {
    setDismissingToast(toast);
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -120,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismiss();
    });
  }, [onDismiss, opacity, toast, translateY]);

  useEffect(() => {
    if (!toast) {
      translateY.setValue(-120);
      opacity.setValue(0);
      return;
    }
    if (dismissingToast === toast) {
      return;
    }

    // Haptic feedback upon appearance
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    // Animate in smoothly
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        tension: 85,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();

    // Auto dismiss
    const timer = setTimeout(() => {
      dismiss();
    }, toast.duration || 4500);

    return () => {
      clearTimeout(timer);
    };
  }, [toast, dismissingToast, dismiss, opacity, translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          return Math.abs(gestureState.dy) > 5;
        },
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dy < 0) {
            translateY.setValue(gestureState.dy);
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy < -20 || gestureState.vy < -0.5) {
            dismiss();
          } else {
            Animated.spring(translateY, {
              toValue: 0,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [dismiss, translateY]
  );

  if (!toast) return null;

  const renderBadgeIcon = () => {
    switch (toast.type) {
      case 'like':
        return (
          <View style={[styles.badgeContainer, { backgroundColor: '#EF4444' }]}>
            <Ionicons name="heart" size={10} color="#FFFFFF" />
          </View>
        );
      case 'comment':
        return (
          <View style={[styles.badgeContainer, { backgroundColor: '#3B82F6' }]}>
            <Ionicons name="chatbubble" size={9} color="#FFFFFF" />
          </View>
        );
      case 'follow':
      case 'connection_request':
        return (
          <View style={[styles.badgeContainer, { backgroundColor: '#1D2B53' }]}>
            <Ionicons name="person-add" size={9} color="#FFFFFF" />
          </View>
        );
      case 'connection_accepted':
        return (
          <View style={[styles.badgeContainer, { backgroundColor: '#10B981' }]}>
            <Ionicons name="people" size={9} color="#FFFFFF" />
          </View>
        );
      case 'chat':
        return (
          <View style={[styles.badgeContainer, { backgroundColor: '#0284C7' }]}>
            <Ionicons name="chatbubble-ellipses" size={9} color="#FFFFFF" />
          </View>
        );
      case 'warning':
        return (
          <View style={[styles.badgeContainer, { backgroundColor: '#F59E0B' }]}>
            <Ionicons name="warning" size={9} color="#FFFFFF" />
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlayContainer,
        { top: Math.max(insets.top, 14) + 4 },
      ]}
    >
      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.toastCard,
          {
            backgroundColor: theme.colors.surfaceElevated,
            borderColor: theme.colors.border,
            transform: [{ translateY }],
            opacity,
            shadowColor: isDark ? '#000000' : '#8A8F9B',
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => {
            dismiss();
            toast.onPress?.();
          }}
          style={styles.contentRow}
        >
          {/* Avatar or Icon */}
          <View style={styles.avatarContainer}>
            {toast.avatarUrl ? (
              <Image
                source={{ uri: toast.avatarUrl }}
                style={styles.avatar}
                contentFit="cover"
                transition={150}
              />
            ) : toast.iconName ? (
              <View
                style={[
                  styles.avatarFallback,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <Ionicons
                  name={toast.iconName}
                  size={20}
                  color={toast.iconColor || theme.colors.activeText}
                />
              </View>
            ) : (
              <View
                style={[
                  styles.avatarFallback,
                  { backgroundColor: theme.colors.active },
                ]}
              >
                <Ionicons name="person" size={16} color={theme.colors.activeText} />
              </View>
            )}
            {renderBadgeIcon()}
          </View>

          {/* Text details */}
          <View style={styles.textContainer}>
            <View style={styles.headerRow}>
              <Text
                numberOfLines={1}
                style={[styles.title, { color: theme.colors.textPrimary }]}
              >
                {toast.title}
              </Text>
              <Text style={[styles.timeLabel, { color: theme.colors.textTertiary }]}>
                Now
              </Text>
            </View>

            <Text
              numberOfLines={2}
              style={[styles.message, { color: theme.colors.textSecondary }]}
            >
              {toast.message}
            </Text>
          </View>

          {/* Close button */}
          <TouchableOpacity
            onPress={dismiss}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.closeBtn}
          >
            <Ionicons
              name="close"
              size={18}
              color={theme.colors.textTertiary}
            />
          </TouchableOpacity>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 999999,
    elevation: 10,
    alignItems: 'center',
  },
  toastCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 8,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 10,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  avatarFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 16,
    fontWeight: '700',
  },
  badgeContainer: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  textContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    marginRight: 6,
  },
  timeLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  message: {
    fontSize: 12,
    lineHeight: 16,
  },
  closeBtn: {
    marginLeft: 8,
    padding: 2,
  },
});
