import React from 'react';
import { Text, View, ViewProps } from 'react-native';

export type BadgeVariant = 'unread' | 'verification' | 'active' | 'neutral';

export interface BadgeProps extends ViewProps {
  label: string;
  variant?: BadgeVariant;
  className?: string;
  textClassName?: string;
}

export function Badge({
  label,
  variant = 'neutral',
  className = '',
  textClassName = '',
  ...rest
}: BadgeProps) {
  const getVariantStyles = () => {
    switch (variant) {
      case 'unread':
        return {
          container: 'bg-unread', // Red only (#E53935)
          text: 'text-white font-bold',
        };
      case 'verification':
        return {
          container: 'bg-surface-elevated-light dark:bg-surface-elevated border border-border-light dark:border-border',
          text: 'text-verification-light dark:text-verification font-semibold',
        };
      case 'active':
        return {
          container: 'bg-active-light dark:bg-active',
          text: 'text-active-text-light dark:text-active-text font-semibold',
        };
      case 'neutral':
      default:
        return {
          container: 'bg-surface-elevated-light dark:bg-surface-elevated border border-border-light dark:border-border',
          text: 'text-textSecondary-light dark:text-textSecondary font-medium',
        };
    }
  };

  const { container, text } = getVariantStyles();

  return (
    <View
      className={`px-2.5 py-0.5 rounded-small items-center justify-center ${container} ${className}`}
      {...rest}
    >
      <Text className={`text-xs ${text} ${textClassName}`}>{label}</Text>
    </View>
  );
}

