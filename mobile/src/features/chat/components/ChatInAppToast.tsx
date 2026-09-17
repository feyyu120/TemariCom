import React, { useEffect, useRef } from 'react';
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

export interface ChatToastData {
  id: string;
  conversationId: string;
  title: string;
  message: string;
  avatarUrl?: string;
}

interface ChatInAppToastProps {
  toast: ChatToastData | null;
  onPress: (toast: ChatToastData) => void;
  onDismiss: () => void;
}

export const ChatInAppToast: React.FC<ChatInAppToastProps> = ({
  toast,
  onPress,
  onDismiss,
}) => {
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (toast) {
      // Light haptic feedback on arrival
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}

      // Animate in with smooth spring
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          tension: 80,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      // Auto-dismiss after 4.5 seconds
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        dismiss();
      }, 4500);
    } else {
      translateY.setValue(-120);
      opacity.setValue(0);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [toast]);

  const dismiss = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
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
  };

  const panResponder = useRef(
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
    })
  ).current;

  if (!toast) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlayContainer,
        { top: Math.max(insets.top, 12) + 4 },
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
            shadowColor: isDark ? '#000' : '#8A8F9B',
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => {
            if (timerRef.current) clearTimeout(timerRef.current);
            onPress(toast);
          }}
          style={styles.contentRow}
        >
          {/* Avatar / Icon */}
          <View style={styles.avatarContainer}>
            {toast.avatarUrl ? (
              <Image
                source={{ uri: toast.avatarUrl }}
                style={styles.avatar}
                contentFit="cover"
                transition={150}
              />
            ) : (
              <View
                style={[
                  styles.avatarFallback,
                  { backgroundColor: theme.colors.active },
                ]}
              >
                <Text style={[styles.avatarInitial, { color: theme.colors.activeText }]}>
                  {toast.title.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View
              style={[
                styles.badgeDot,
                { backgroundColor: theme.colors.unread, borderColor: theme.colors.surfaceElevated },
              ]}
            />
          </View>

          {/* Text Information */}
          <View style={styles.textContainer}>
            <View style={styles.headerRow}>
              <Text
                numberOfLines={1}
                style={[styles.senderName, { color: theme.colors.textPrimary }]}
              >
                {toast.title}
              </Text>
              <Text style={[styles.timeLabel, { color: theme.colors.textTertiary }]}>
                Now
              </Text>
            </View>

            <Text
              numberOfLines={2}
              style={[styles.messagePreview, { color: theme.colors.textSecondary }]}
            >
              {toast.message}
            </Text>
          </View>

          {/* Close Button */}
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
    zIndex: 99999,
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
    shadowOpacity: 0.18,
    shadowRadius: 10,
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
  badgeDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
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
  senderName: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    marginRight: 6,
  },
  timeLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  messagePreview: {
    fontSize: 12,
    lineHeight: 16,
  },
  closeBtn: {
    marginLeft: 8,
    padding: 2,
  },
});

