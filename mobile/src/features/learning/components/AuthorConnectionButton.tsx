import React, { memo } from 'react';
import { ActivityIndicator, Alert, Text, TouchableOpacity } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/context/AuthContext';
import { ConnectionStatus } from '@/features/profiles/types';
import { useTheme } from '@/theme';
import {
  learningQueryKeys,
  useMaterialConnectionAction,
} from '../hooks/useLearning';

interface AuthorConnectionButtonProps {
  authorId: string;
  authorName?: string;
  status?: ConnectionStatus;
  compact?: boolean;
  onAuthRequired?: () => void;
}

export const AuthorConnectionButton = memo(function AuthorConnectionButton({
  authorId,
  authorName,
  status = 'none',
  compact = true,
  onAuthRequired,
}: AuthorConnectionButtonProps) {
  const { colors } = useTheme();
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const connectionMutation = useMaterialConnectionAction();

  // Shared zero-fetch cache entry keeps cards, modals, and feeds synced for the same author.
  const { data: cachedStatus } = useQuery<ConnectionStatus | undefined>({
    queryKey: learningQueryKeys.authorConnection(authorId),
    queryFn: () =>
      queryClient.getQueryData<ConnectionStatus>(
        learningQueryKeys.authorConnection(authorId)
      ),
    enabled: false,
  });

  const currentStatus: ConnectionStatus = cachedStatus ?? status ?? 'none';
  const isBusy =
    connectionMutation.isPending &&
    connectionMutation.variables?.authorId === authorId;

  const isOwnAuthor = Boolean(user?.id && authorId && user.id === authorId);
  if (!authorId || isOwnAuthor) {
    return null;
  }

  const label =
    currentStatus === 'connected'
      ? 'Friends'
      : currentStatus === 'pending_sent'
      ? 'Requested'
      : currentStatus === 'pending_received'
      ? 'Accept'
      : 'Connect';

  const isPrimary = currentStatus === 'none' || currentStatus === 'pending_received';

  const handlePress = () => {
    if (isBusy) return;

    if (!isAuthenticated || !user?.id) {
      if (onAuthRequired) {
        onAuthRequired();
      } else {
        Alert.alert(
          'Sign In Required',
          'Please sign in to connect with classmates.'
        );
      }
      return;
    }

    if (currentStatus === 'connected') {
      const display = authorName?.trim() || 'this student';
      Alert.alert(
        'Connected Friends',
        `Remove ${display} from your connections?`,
        [
          { text: 'Keep Friends', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              void connectionMutation
                .mutateAsync({ authorId, action: 'remove' })
                .catch((err: any) =>
                  Alert.alert('Error', err?.message || 'Could not remove connection.')
                );
            },
          },
        ]
      );
      return;
    }

    const action =
      currentStatus === 'pending_sent'
        ? 'cancel'
        : currentStatus === 'pending_received'
        ? 'accept'
        : 'send';

    void connectionMutation
      .mutateAsync({ authorId, action })
      .catch((err: any) => {
        Alert.alert(
          'Connection Failed',
          err?.message || 'Could not update connection. Please try again.'
        );
      });
  };

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={handlePress}
      disabled={isBusy}
      style={{
        backgroundColor: isPrimary ? colors.active : colors.surfaceElevated,
        borderColor: isPrimary ? 'transparent' : colors.border,
      }}
      className={
        compact
          ? 'px-3 py-1 rounded-full border items-center justify-center ml-2 min-w-[68px]'
          : 'px-3.5 py-1.5 rounded-full border items-center justify-center min-w-[76px]'
      }
      accessibilityRole="button"
      accessibilityLabel={`${label}${authorName ? ` with ${authorName}` : ''}`}
    >
      {isBusy ? (
        <ActivityIndicator
          size="small"
          color={isPrimary ? colors.activeText : colors.textPrimary}
        />
      ) : (
        <Text
          style={{
            color:
              currentStatus === 'pending_sent'
                ? colors.textSecondary
                : isPrimary
                ? colors.activeText
                : colors.textPrimary,
          }}
          className={compact ? 'text-[11px] font-semibold' : 'text-xs font-semibold'}
        >
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
});

export default AuthorConnectionButton;
