import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  View,
  ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

const ZOOM_DURATION_MS = 900;
const EXPLOSION_DURATION_MS = 250;

const PARTICLE_DIRECTIONS: readonly [number, number][] = [
  [0, -1],
  [0.707, -0.707],
  [1, 0],
  [0.707, 0.707],
  [0, 1],
  [-0.707, 0.707],
  [-1, 0],
  [-0.707, -0.707],
];

export const ThemeToggleButton = memo(function ThemeToggleButton() {
  const { colors, isDark, toggleTheme } = useTheme();
  const [overlayVisible, setOverlayVisible] = useState(false);
  const [overlayDarkSnapshot, setOverlayDarkSnapshot] = useState(isDark);

  const [zoomAnim] = useState(() => new Animated.Value(0));
  const [explodeAnim] = useState(() => new Animated.Value(0));

  const mainAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const explodeAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const activeRef = useRef(false);

  const cleanupAnimations = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
    mainAnimRef.current?.stop();
    mainAnimRef.current = null;
    explodeAnimRef.current?.stop();
    explodeAnimRef.current = null;
    activeRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      cleanupAnimations();
    };
  }, [cleanupAnimations]);

  const handlePress = useCallback(() => {
    if (activeRef.current) return;

    activeRef.current = true;
    setOverlayDarkSnapshot(isDark);
    zoomAnim.setValue(0);
    explodeAnim.setValue(0);
    setOverlayVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    // Apply theme behind the frosted overlay once the Modal has painted
    const themeTimer = setTimeout(() => {
      toggleTheme();
    }, 150);

    // 1. Zoom in & rotate smoothly over 1.75s
    const zoomPhase = Animated.timing(zoomAnim, {
      toValue: 1,
      duration: ZOOM_DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    mainAnimRef.current = zoomPhase;

    zoomPhase.start(({ finished }) => {
      if (!finished || !activeRef.current) return;

      // 2. Fast BOOM explode over 0.25s (2.0s total)
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});

      const burstPhase = Animated.timing(explodeAnim, {
        toValue: 1,
        duration: EXPLOSION_DURATION_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      explodeAnimRef.current = burstPhase;

      burstPhase.start(() => {
        cleanupAnimations();
        setOverlayVisible(false);
      });
    });

    // Safety fallback if Android pauses animations in background
    const fallbackTimer = setTimeout(() => {
      if (activeRef.current) {
        cleanupAnimations();
        setOverlayVisible(false);
      }
    }, ZOOM_DURATION_MS + EXPLOSION_DURATION_MS + 600);

    timersRef.current = [themeTimer, fallbackTimer];
  }, [isDark, zoomAnim, explodeAnim, toggleTheme, cleanupAnimations]);

  const gearZoom = zoomAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 1.15],
  });
  const gearSpin = zoomAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '540deg'],
  });

  const gearBurstScale = explodeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.5],
  });
  const gearOpacity = explodeAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 0.5, 0],
  });
  const overlayOpacity = explodeAnim.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [1, 0.85, 0],
  });
  const ringScale = explodeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 4.2],
  });
  const ringOpacity = explodeAnim.interpolate({
    inputRange: [0, 0.15, 0.8, 1],
    outputRange: [0, 0.9, 0.3, 0],
  });

  const themeIconName: keyof typeof Ionicons.glyphMap = overlayDarkSnapshot
    ? 'sunny'
    : 'moon';
  const themeIconColor = overlayDarkSnapshot ? '#F59E0B' : '#4F46E5';
  const backdropTintColor = overlayDarkSnapshot
    ? 'rgba(13, 16, 22, 0.72)'
    : 'rgba(241, 243, 246, 0.78)';
  const webBlurStyle: (ViewStyle & { backdropFilter?: string }) | undefined =
    Platform.OS === 'web' ? { backdropFilter: 'blur(14px)' } : undefined;

  return (
    <>
      <Pressable
        onPress={handlePress}
        disabled={overlayVisible}
        className="w-10 h-10 rounded-full items-center justify-center active:opacity-60"
        accessibilityRole="button"
        accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      >
        <Ionicons
          name={isDark ? 'sunny' : 'moon-outline'}
          size={22}
          color={colors.iconPrimary}
        />
      </Pressable>

      {overlayVisible ? (
        <Modal
          visible
          transparent
          statusBarTranslucent
          animationType="none"
          onRequestClose={() => {}}
        >
          <Animated.View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: overlayOpacity,
            }}
          >
            <BlurView
              intensity={48}
              tint={overlayDarkSnapshot ? 'dark' : 'light'}
              blurMethod="dimezisBlurViewSdk31Plus"
              style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
            />
            <View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                  backgroundColor: backdropTintColor,
                },
                webBlurStyle,
              ]}
            />

            {/* Explosion Shockwave Ring */}
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: 90,
                height: 90,
                borderRadius: 45,
                borderWidth: 2.5,
                borderColor: themeIconColor,
                opacity: ringOpacity,
                transform: [{ scale: ringScale }],
              }}
            />

            {/* Radial Boom Burst Sparks */}
            {PARTICLE_DIRECTIONS.map(([dx, dy], index) => {
              const tx = explodeAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, dx * 110],
              });
              const ty = explodeAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, dy * 110],
              });
              const particleScale = explodeAnim.interpolate({
                inputRange: [0, 0.2, 1],
                outputRange: [0, 1.25, 0.15],
              });
              const particleOpacity = explodeAnim.interpolate({
                inputRange: [0, 0.12, 0.8, 1],
                outputRange: [0, 1, 0.75, 0],
              });

              return (
                <Animated.View
                  key={index}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: themeIconColor,
                    opacity: particleOpacity,
                    transform: [
                      { translateX: tx },
                      { translateY: ty },
                      { scale: particleScale },
                    ],
                  }}
                />
              );
            })}

            {/* Gear: Outer handles burst scale/opacity, Inner handles zoom-in + spin */}
            <Animated.View
              style={{
                opacity: gearOpacity,
                transform: [{ scale: gearBurstScale }],
              }}
              className="items-center justify-center"
            >
              <Animated.View
                style={{
                  transform: [{ scale: gearZoom }, { rotate: gearSpin }],
                }}
              >
                <Ionicons name={themeIconName} size={68} color={themeIconColor} />
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </Modal>
      ) : null}
    </>
  );
});

export default ThemeToggleButton;
