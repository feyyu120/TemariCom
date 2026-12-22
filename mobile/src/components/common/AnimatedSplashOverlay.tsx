import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Appearance, Easing, Image, StyleSheet } from 'react-native';

const LOGO_SIZE = 160;
const ZOOM_DURATION_MS = 380;
const FADE_DELAY_MS = 160;
const FADE_DURATION_MS = 220;
const SAFETY_TIMEOUT_MS = 1000;

interface AnimatedSplashOverlayProps {
  canStart: boolean;
  onImageReady: () => void;
  onComplete: () => void;
}

/**
 * Seamlessly hands off from the native Android splash screen and plays
 * a fast logo zoom-in + fade transition over the mounted app.
 */
export function AnimatedSplashOverlay({
  canStart,
  onImageReady,
  onComplete,
}: AnimatedSplashOverlayProps) {
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [opacityAnim] = useState(() => new Animated.Value(1));
  const [backgroundColor] = useState(() =>
    Appearance.getColorScheme() === 'dark' ? '#0B0D10' : '#171A20'
  );
  const [imageReady, setImageReady] = useState(false);

  const startedRef = useRef(false);
  const completedRef = useRef(false);
  const imageReadyCalledRef = useRef(false);

  const finishOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const handleImageReady = useCallback(() => {
    if (!imageReadyCalledRef.current) {
      imageReadyCalledRef.current = true;
      setImageReady(true);
      onImageReady();
    }
  }, [onImageReady]);

  useEffect(() => {
    if (!canStart) return;
    const fallback = setTimeout(() => {
      handleImageReady();
    }, 120);
    return () => clearTimeout(fallback);
  }, [canStart, handleImageReady]);

  useEffect(() => {
    if (!canStart || !imageReady || startedRef.current) return;
    startedRef.current = true;

    const safetyTimer = setTimeout(finishOnce, SAFETY_TIMEOUT_MS);

    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 1.24,
        duration: ZOOM_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        delay: FADE_DELAY_MS,
        duration: FADE_DURATION_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => {
      clearTimeout(safetyTimer);
      finishOnce();
    });

    return () => clearTimeout(safetyTimer);
  }, [canStart, imageReady, scaleAnim, opacityAnim, finishOnce]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        {
          backgroundColor,
          opacity: opacityAnim,
        },
      ]}
    >
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Image
          source={require('../../../assets/images/splash-icon.png')}
          style={styles.logo}
          resizeMode="contain"
          onLoadEnd={handleImageReady}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
});
