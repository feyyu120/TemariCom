import React from 'react';
import { View, ViewProps } from 'react-native';

export interface CardProps extends ViewProps {
  children: React.ReactNode;
  elevated?: boolean;
  bordered?: boolean;
  className?: string;
}

export function Card({
  children,
  elevated = false,
  bordered = true,
  className = '',
  ...rest
}: CardProps) {
  const bgClass = elevated
    ? 'bg-surface-elevated-light dark:bg-surface-elevated'
    : 'bg-surface-light dark:bg-surface';

  const borderClass = bordered
    ? 'border border-border-light dark:border-border'
    : '';

  return (
    <View
      className={`w-full rounded-card p-4 ${bgClass} ${borderClass} ${className}`}
      {...rest}
    >
      {children}
    </View>
  );
}

