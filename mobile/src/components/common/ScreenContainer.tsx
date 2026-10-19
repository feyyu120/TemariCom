import React, { useMemo } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { useDrawer } from '@/context/DrawerContext';

export interface ScreenContainerProps {
  children: React.ReactNode;
  activeItem?: string;
  style?: any;
}

export function ScreenContainer({
  children,
  style,
}: ScreenContainerProps) {
  const { isOpen, openDrawer } = useDrawer();

  // Edge swipe responder: captures rightward drag from the left edge before scrollviews can steal it
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gestureState) => {
          const { dx, dy, x0 } = gestureState;
          const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.4;
          return !isOpen && x0 <= 50 && isHorizontal && dx > 10;
        },
        onMoveShouldSetPanResponder: (_, gestureState) => {
          const { dx, dy, x0 } = gestureState;
          const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.4;
          return !isOpen && x0 <= 50 && isHorizontal && dx > 10;
        },
        onPanResponderRelease: (_, gestureState) => {
          const { dx, vx } = gestureState;
          if (dx > 25 || vx > 0.2) {
            openDrawer();
          }
        },
      }),
    [isOpen, openDrawer]
  );

  return (
    <View style={[styles.container, style]} {...panResponder.panHandlers}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default ScreenContainer;
