import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  PressableProps,
  Text,
} from 'react-native';
import { useTheme } from '@/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  textClassName?: string;
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  textClassName = '',
  ...rest
}: ButtonProps) {
  const getVariantClasses = () => {
    switch (variant) {
      case 'primary':
        return {
          container: 'bg-active-light dark:bg-active active:opacity-85',
          text: 'text-active-text-light dark:text-active-text',
        };
      case 'secondary':
        return {
          container:
            'bg-surface-elevated-light dark:bg-surface-elevated border border-border-light dark:border-border active:opacity-85',
          text: 'text-textPrimary-light dark:text-textPrimary',
        };
      case 'danger':
        return {
          container: 'bg-danger active:opacity-85', // #E53935
          text: 'text-white',
        };
      case 'ghost':
        return {
          container: 'bg-transparent active:opacity-75',
          text: 'text-textSecondary-light dark:text-textSecondary',
        };
    }
  };

  const getSizeClasses = () => {
    switch (size) {
      case 'sm':
        return {
          container: 'py-1.5 px-3 rounded-small',
          text: 'text-xs font-semibold',
        };
      case 'lg':
        return {
          container: 'py-4 px-8 rounded-medium',
          text: 'text-base font-semibold',
        };
      case 'md':
      default:
        return {
          container: 'py-3 px-6 rounded-medium',
          text: 'text-sm font-semibold',
        };
    }
  };

  const { colors } = useTheme();
  const variantClasses = getVariantClasses();
  const sizeClasses = getSizeClasses();

  return (
    <Pressable
      disabled={disabled || loading}
      className={`flex-row items-center justify-center ${variantClasses.container} ${sizeClasses.container} ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
      accessibilityRole="button"
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={
            variant === 'danger'
              ? '#FFFFFF'
              : variant === 'primary'
              ? colors.activeText
              : colors.textSecondary
          }
        />
      ) : (
        <Text
          className={`${variantClasses.text} ${sizeClasses.text} ${textClassName}`}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

