import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import {
  type NotificationResponse,
  addNotificationResponseReceivedListener,
  addPushTokenListener,
  clearLastNotificationResponse,
  getLastNotificationResponse,
} from 'expo-notifications';
import { InfiniteData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useRootNavigationState } from 'expo-router';
import { useAuth } from '@/features/auth';
import { useInAppToast } from '@/context';
import {
  profileQueryKeys,
  syncAuthorConnectionState,
} from '@/features/profiles/hooks/useProfile';
import {
  notificationApiService,
  normalizeNotificationItem,
} from '../services/notificationApiService';
import { notificationWebSocketService } from '../services/notificationWebSocketService';
import {
  extractPushRoute,
  registerDevicePushToken,
  syncPushTokenValue,
} from '../services/pushNotificationService';
import {
  NotificationItem,
  NotificationListResponse,
  NotificationNewPayload,
  NotificationSyncPayload,
} from '../types';

export const notificationQueryKeys = {
  all: ['notifications'] as const,
  unreadCount: () => [...notificationQueryKeys.all, 'unread-count'] as const,
  lists: () => [...notificationQueryKeys.all, 'list'] as const,
  list: (unreadOnly = false) =>
    [...notificationQueryKeys.lists(), { unreadOnly }] as const,
};

interface NotificationContextValue {
  unreadCount: number;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const CONNECTION_SYNC_REASONS = new Set([
  'connection_request_canceled',
  'connection_request_declined',
  'connection_request_accepted',
  'connection_request_auto_accepted',
]);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();
  const { showSystemToast } = useInAppToast();
  const prevUserIdRef = useRef<string | null>(null);
  const appStateRef = useRef(AppState.currentState);
  const rootNavigationState = useRootNavigationState();

  const isSignedIn = Boolean(isAuthenticated && !isAuthLoading && user?.id);

  // Account switch / logout cleanup
  useEffect(() => {
    const nextUserId = user?.id ?? null;
    if (prevUserIdRef.current !== nextUserId) {
      if (prevUserIdRef.current !== null) {
        notificationWebSocketService.disconnect();
        queryClient.removeQueries({ queryKey: notificationQueryKeys.all });
      }
      prevUserIdRef.current = nextUserId;
    }
  }, [user?.id, queryClient]);

  // Authoritative unread notification badge count query
  const { data: unreadCount = 0 } = useQuery<number>({
    queryKey: notificationQueryKeys.unreadCount(),
    queryFn: async () => {
      const res = await notificationApiService.getUnreadCount();
      return res.unread_count;
    },
    enabled: isSignedIn,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  // WebSocket real-time subscription + AppState foreground reconciliation
  useEffect(() => {
    if (!isSignedIn) {
      notificationWebSocketService.disconnect();
      return;
    }

    void notificationWebSocketService.connect();

    const applyUnreadCount = (nextCount: number) => {
      const safeCount = Math.max(0, Number(nextCount) || 0);
      void queryClient.cancelQueries({
        queryKey: notificationQueryKeys.unreadCount(),
        exact: true,
      });
      queryClient.setQueryData<number>(notificationQueryKeys.unreadCount(), safeCount);
    };

    const unsubNew = notificationWebSocketService.on(
      'notification:new',
      (payload: NotificationNewPayload) => {
        if (!payload || !payload.notification) return;

        const incoming: NotificationItem = normalizeNotificationItem(payload.notification);
        applyUnreadCount(payload.unread_count);

        // Prepend incoming notification cleanly into cached infinite lists
        [false, true].forEach((unreadOnly) => {
          queryClient.setQueryData<InfiniteData<NotificationListResponse>>(
            notificationQueryKeys.list(unreadOnly),
            (prev) => {
              if (!prev || prev.pages.length === 0) return prev;
              const alreadyExists = prev.pages.some((p) =>
                p.notifications.some((n) => n.id === incoming.id)
              );
              if (alreadyExists) return prev;

              const firstPage = prev.pages[0];
              const updatedFirst: NotificationListResponse = {
                ...firstPage,
                unread_count: Math.max(0, Number(payload.unread_count) || 0),
                notifications: [incoming, ...firstPage.notifications],
              };
              return {
                ...prev,
                pages: [updatedFirst, ...prev.pages.slice(1)],
              };
            }
          );
        });

        // Sync social graph & feed connection badges in-place without refetching all post feeds
        if (
          incoming.type === 'connection_request' ||
          incoming.type === 'connection_accepted'
        ) {
          const actorId = incoming.actor?.id || incoming.actor_id;
          if (actorId) {
            syncAuthorConnectionState(
              queryClient,
              actorId,
              incoming.type === 'connection_accepted'
                ? 'connected'
                : 'pending_received'
            );
          }
          queryClient.invalidateQueries({ queryKey: profileQueryKeys.me() });
          queryClient.invalidateQueries({ queryKey: profileQueryKeys.connectionsAll() });
          queryClient.invalidateQueries({ queryKey: profileQueryKeys.requestsAll() });
        }

        // Surface in-app toast alert so user can jump straight to invitations or notifications
        showSystemToast({
          type:
            incoming.type === 'connection_request'
              ? 'connection_request'
              : incoming.type === 'connection_accepted'
              ? 'connection_accepted'
              : 'system',
          title: incoming.title || 'New Notification',
          message: incoming.body || '',
          avatarUrl: incoming.actor?.avatar_url ?? undefined,
          onPress: () => {
            if (incoming.type === 'connection_request') {
              router.push('/connections?tab=received' as any);
            } else if (incoming.type === 'connection_accepted') {
              router.push('/connections?tab=accepted' as any);
            } else {
              router.push('/notifications' as any);
            }
          },
        });
      }
    );

    const unsubSync = notificationWebSocketService.on(
      'notification:sync',
      (payload: NotificationSyncPayload) => {
        if (!payload) return;
        applyUnreadCount(payload.unread_count);

        const removedId = payload.removed_notification_id;
        const reason = payload.reason || '';

        if (removedId) {
          let canceledActorId: string | null = null;
          const cachedLists = queryClient.getQueriesData<
            InfiniteData<NotificationListResponse>
          >({ queryKey: notificationQueryKeys.lists() });
          for (const [, data] of cachedLists) {
            if (!data) continue;
            for (const page of data.pages) {
              const match = page.notifications.find((n) => n.id === removedId);
              if (match) {
                canceledActorId = match.actor?.id || match.actor_id || null;
                break;
              }
            }
            if (canceledActorId) break;
          }
          if (canceledActorId) {
            syncAuthorConnectionState(queryClient, canceledActorId, 'none');
          }
        }

        if (removedId || reason === 'marked_all_read') {
          [false, true].forEach((unreadOnly) => {
            queryClient.setQueryData<InfiniteData<NotificationListResponse>>(
              notificationQueryKeys.list(unreadOnly),
              (prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  pages: prev.pages.map((page) => {
                    let nextItems = page.notifications;
                    if (removedId) {
                      nextItems = nextItems.filter((n) => n.id !== removedId);
                    }
                    if (reason === 'marked_all_read') {
                      nextItems = unreadOnly
                        ? []
                        : nextItems.map((n) => ({ ...n, is_read: true }));
                    }
                    return {
                      ...page,
                      unread_count: Math.max(0, Number(payload.unread_count) || 0),
                      notifications: nextItems,
                    };
                  }),
                };
              }
            );
          });
        }

        if (CONNECTION_SYNC_REASONS.has(reason)) {
          queryClient.removeQueries({ queryKey: ['post', 'author-connection'] });
          queryClient.invalidateQueries({ queryKey: profileQueryKeys.me() });
          queryClient.invalidateQueries({ queryKey: profileQueryKeys.connectionsAll() });
          queryClient.invalidateQueries({ queryKey: profileQueryKeys.requestsAll() });
        }
      }
    );

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;
      if (nextState === 'background' && prevState !== 'background') {
        notificationWebSocketService.disconnect();
      } else if (prevState !== 'active' && nextState === 'active') {
        void notificationWebSocketService.connect();
        queryClient.invalidateQueries({ queryKey: notificationQueryKeys.unreadCount() });
      }
    });

    return () => {
      unsubNew();
      unsubSync();
      appStateSub.remove();
    };
  }, [isSignedIn, queryClient, showSystemToast]);

  // Register device FCM/APNs token while signed in and handle OS token rotation
  useEffect(() => {
    if (!isSignedIn || !user?.id) {
      return;
    }

    void registerDevicePushToken();

    const tokenSub = addPushTokenListener((deviceToken) => {
      if (typeof deviceToken?.data === 'string' && deviceToken.data.trim()) {
        void syncPushTokenValue(deviceToken.data);
      }
    });

    return () => {
      tokenSub.remove();
    };
  }, [isSignedIn, user?.id]);

  // Deep-link to direct chat or received connection requests when a push notification is tapped
  useEffect(() => {
    if (!isSignedIn || !rootNavigationState?.key) {
      return;
    }

    const handlePushResponse = (response: NotificationResponse | null) => {
      const target = extractPushRoute(response);
      if (!target) {
        return;
      }
      clearLastNotificationResponse();
      router.push(target as any);
    };

    const initialTimer = setTimeout(() => {
      handlePushResponse(getLastNotificationResponse());
    }, 0);

    const responseSub = addNotificationResponseReceivedListener((response) => {
      handlePushResponse(response);
    });

    return () => {
      clearTimeout(initialTimer);
      responseSub.remove();
    };
  }, [isSignedIn, rootNavigationState?.key]);

  const markReadMutation = useMutation({
    mutationFn: (notificationId: string) => notificationApiService.markAsRead(notificationId),
    onSuccess: (res, notificationId) => {
      void queryClient.cancelQueries({
        queryKey: notificationQueryKeys.unreadCount(),
        exact: true,
      });
      queryClient.setQueryData<number>(
        notificationQueryKeys.unreadCount(),
        res.unread_count
      );

      [false, true].forEach((unreadOnly) => {
        queryClient.setQueryData<InfiniteData<NotificationListResponse>>(
          notificationQueryKeys.list(unreadOnly),
          (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              pages: prev.pages.map((page) => ({
                ...page,
                unread_count: res.unread_count,
                notifications: unreadOnly
                  ? page.notifications.filter((n) => n.id !== notificationId)
                  : page.notifications.map((n) =>
                      n.id === notificationId ? { ...n, is_read: true } : n
                    ),
              })),
            };
          }
        );
      });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationApiService.markAllAsRead(),
    onSuccess: (res) => {
      void queryClient.cancelQueries({
        queryKey: notificationQueryKeys.unreadCount(),
        exact: true,
      });
      queryClient.setQueryData<number>(
        notificationQueryKeys.unreadCount(),
        res.unread_count
      );

      [false, true].forEach((unreadOnly) => {
        queryClient.setQueryData<InfiniteData<NotificationListResponse>>(
          notificationQueryKeys.list(unreadOnly),
          (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              pages: prev.pages.map((page) => ({
                ...page,
                unread_count: res.unread_count,
                notifications: unreadOnly
                  ? []
                  : page.notifications.map((n) => ({ ...n, is_read: true })),
              })),
            };
          }
        );
      });
    },
  });

  const markAsRead = useCallback(
    async (notificationId: string) => {
      await markReadMutation.mutateAsync(notificationId);
    },
    [markReadMutation]
  );

  const markAllAsRead = useCallback(async () => {
    await markAllReadMutation.mutateAsync();
  }, [markAllReadMutation]);

  const refreshUnreadCount = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: notificationQueryKeys.unreadCount(),
    });
  }, [queryClient]);

  const value = useMemo<NotificationContextValue>(
    () => ({
      unreadCount: isSignedIn ? unreadCount : 0,
      markAsRead,
      markAllAsRead,
      refreshUnreadCount,
    }),
    [isSignedIn, unreadCount, markAsRead, markAllAsRead, refreshUnreadCount]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return ctx;
}
