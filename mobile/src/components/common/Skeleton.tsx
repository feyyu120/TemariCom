import React, { useEffect, useState } from 'react';
import {
  Animated,
  DimensionValue,
  StyleProp,
  StyleSheet,
  View,
  ViewProps,
  ViewStyle,
} from 'react-native';
import { useTheme } from '@/theme';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  variant?: 'rect' | 'circle' | 'text';
  className?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Universal, theme-aware animated Skeleton component.
 * Uses native-driver animated opacity pulse for buttery 60fps performance.
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  width,
  height,
  borderRadius,
  variant = 'rect',
  className = '',
  style,
}) => {
  const { isDark } = useTheme();
  const [opacity] = useState(() => new Animated.Value(0.35));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.85,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );

    animation.start();

    return () => animation.stop();
  }, [opacity]);

  // Determine border radius based on variant
  const getRadius = () => {
    if (borderRadius !== undefined) return borderRadius;
    if (variant === 'circle') return 9999;
    if (variant === 'text') return 6;
    return 10;
  };

  const defaultBg = isDark ? '#222834' : '#E5E8ED';

  return (
    <Animated.View
      style={[
        {
          width: width ?? '100%',
          height: height ?? (variant === 'text' ? 14 : 20),
          borderRadius: getRadius(),
          backgroundColor: defaultBg,
          opacity,
        },
        style,
      ]}
      className={className}
    />
  );
};

export interface SkeletonCircleProps {
  size: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export const SkeletonCircle: React.FC<SkeletonCircleProps> = ({
  size,
  className = '',
  style,
}) => {
  return (
    <Skeleton
      width={size}
      height={size}
      borderRadius={size / 2}
      variant="circle"
      className={className}
      style={style}
    />
  );
};

export interface SkeletonTextProps {
  width?: DimensionValue;
  height?: DimensionValue;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export const SkeletonText: React.FC<SkeletonTextProps> = ({
  width = '100%',
  height = 14,
  className = '',
  style,
}) => {
  return (
    <Skeleton
      width={width}
      height={height}
      variant="text"
      className={className}
      style={style}
    />
  );
};

export interface SkeletonCardProps extends ViewProps {
  children: React.ReactNode;
  className?: string;
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({
  children,
  className = '',
  style,
  ...rest
}) => {
  return (
    <View
      className={`p-4 rounded-2xl bg-surface-light dark:bg-surface border border-border-light dark:border-border ${className}`}
      style={style}
      {...rest}
    >
      {children}
    </View>
  );
};

export default Skeleton;

