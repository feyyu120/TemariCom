import React from 'react';
import { View, ViewProps } from 'react-native';
import { useTheme } from '@/theme';

export interface CardProps extends ViewProps {
  children: React.ReactNode;
  elevated?: boolean;
  bordered?: boolean;
  className?: string;
}

export function Card({
  children,
  elevated = false,
  bordered = false,
  className = '',
  style,
  ...rest
}: CardProps) {
  const { shadows } = useTheme();

  const bgClass = elevated
    ? 'bg-surface-elevated-light dark:bg-surface-elevated'
    : 'bg-surface-light dark:bg-surface';

  const borderClass = bordered
    ? 'border border-border-light dark:border-border'
    : '';

  return (
    <View
      style={[elevated ? shadows.elevated : shadows.card, style]}
      className={`w-full rounded-card p-4 ${bgClass} ${borderClass} ${className}`}
      {...rest}
    >
      {children}
    </View>
  );
}

