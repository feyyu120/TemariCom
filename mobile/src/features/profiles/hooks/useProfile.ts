import { useEffect, useRef } from 'react';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth';
import { profileService } from '../services/profileService';
import {
  ConnectionActionResponse,
  ConnectionRequestDirection,
  ConnectionStatus,
  ConnectionsListResponse,
  FullProfileResponse,
  UpdateProfileInput,
} from '../types';

export const profileQueryKeys = {
  all: ['profile'] as const,
  me: () => [...profileQueryKeys.all, 'me'] as const,
  user: (id: string) => [...profileQueryKeys.all, 'user', id] as const,
  connectionsAll: () => [...profileQueryKeys.all, 'connections'] as const,
  connections: (userId?: string, page = 1) =>
    [...profileQueryKeys.connectionsAll(), { userId: userId || 'me', page }] as const,
  requestsAll: () => [...profileQueryKeys.all, 'connection-requests'] as const,
  requests: (direction: ConnectionRequestDirection, page = 1) =>
    [...profileQueryKeys.requestsAll(), { direction, page }] as const,
};

export function syncAuthorConnectionState(
  queryClient: QueryClient,
  targetId: string,
  status: ConnectionStatus,
  connectionsCount?: number,
  myConnectionsCount?: number
) {
  queryClient.setQueryData<FullProfileResponse>(profileQueryKeys.user(targetId), (prev) => {
    if (!prev) return prev;
    return {
      ...prev,
      connection_status: status,
      social_counts: {
        ...prev.social_counts,
        ...(typeof connectionsCount === 'number' ? { connections_count: connectionsCount } : {}),
      },
    };
  });

  if (typeof myConnectionsCount === 'number') {
    queryClient.setQueryData<FullProfileResponse>(profileQueryKeys.me(), (prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        social_counts: {
          ...prev.social_counts,
          connections_count: myConnectionsCount,
        },
      };
    });
  }

  // Update cached learning materials matching this author in-place without refetching feeds.
  queryClient.setQueryData(['learning', 'author-connection', targetId], status);
  const listQueries = queryClient.getQueriesData<any[]>({ queryKey: ['learning', 'list'] });
  listQueries.forEach(([key, oldData]) => {
    if (!Array.isArray(oldData)) return;
    queryClient.setQueryData(
      key,
      oldData.map((item) => {
        const authorId = item?.author?.id || item?.userId;
        if (authorId === targetId) {
          return { ...item, connectionStatus: status };
        }
        return item;
      })
    );
  });
}

export function syncConnectionCaches(
  queryClient: QueryClient,
  result: ConnectionActionResponse
) {
  syncAuthorConnectionState(
    queryClient,
    result.target_user_id,
    result.status,
    result.connections_count,
    result.my_connections_count
  );

  queryClient.invalidateQueries({ queryKey: profileQueryKeys.connectionsAll() });
  queryClient.invalidateQueries({ queryKey: profileQueryKeys.requestsAll() });
  queryClient.invalidateQueries({ queryKey: profileQueryKeys.me() });
}

/**
 * Hook to fetch and cache current user's profile in TanStack Query.
 */
export function useMyProfile() {
  const { isAuthenticated, isLoading: isAuthLoading, user, updateUser } = useAuth();

  return useQuery<FullProfileResponse>({
    queryKey: profileQueryKeys.me(),
    queryFn: async () => {
      const profile = await profileService.getMyProfile();
      if (profile?.user?.id && profile.user.id === user?.id) {
        updateUser(profile.user);
      }
      return profile;
    },
    enabled: isAuthenticated && !isAuthLoading && Boolean(user?.id),
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });
}

/**
 * Hook to update current user's profile and synchronize cache.
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { updateUser } = useAuth();

  return useMutation({
    mutationFn: (data: UpdateProfileInput) => profileService.updateProfile(data),
    onSuccess: (updated) => {
      queryClient.setQueryData(profileQueryKeys.me(), updated);
      if (updated?.user?.id) {
        updateUser(updated.user);
      }
    },
  });
}

/**
 * Hook initialized at the app root level (RootStack in _layout.tsx)
 * that initiates fetching /api/v1/profile/me on app launch when authenticated,
 * and clears stale profile queries upon account switch or logout.
 */
export function useAppProfileInit() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const newUserId = user?.id ?? null;
    if (prevUserIdRef.current !== newUserId) {
      if (prevUserIdRef.current !== null && newUserId === null) {
        queryClient.removeQueries({ queryKey: profileQueryKeys.all });
      }
      prevUserIdRef.current = newUserId;
    }
  }, [user?.id, queryClient]);

  return useMyProfile();
}

export function useConnectionsList(params: { userId?: string; page?: number; limit?: number; enabled?: boolean } = {}) {
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();
  const page = params.page ?? 1;
  const limit = params.limit ?? 30;
  const enabled = params.enabled ?? true;

  return useQuery<ConnectionsListResponse>({
    queryKey: profileQueryKeys.connections(params.userId, page),
    queryFn: () =>
      profileService.listConnections({
        userId: params.userId,
        page,
        limit,
      }),
    enabled: Boolean(enabled && isAuthenticated && !isAuthLoading && user?.id),
    staleTime: 60_000,
  });
}

export function useConnectionRequestsList(
  direction: ConnectionRequestDirection,
  params: { page?: number; limit?: number; enabled?: boolean } = {}
) {
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();
  const page = params.page ?? 1;
  const limit = params.limit ?? 30;
  const enabled = params.enabled ?? true;

  return useQuery<ConnectionsListResponse>({
    queryKey: profileQueryKeys.requests(direction, page),
    queryFn: () => profileService.listConnectionRequests(direction, page, limit),
    enabled: Boolean(enabled && isAuthenticated && !isAuthLoading && user?.id),
    staleTime: 30_000,
  });
}

export function useConnectionMutation() {
  const queryClient = useQueryClient();

  const handleMutationError = async (err: any, targetUserId: string) => {
    const httpStatus = err?.status;
    if (httpStatus !== 404 && httpStatus !== 409) {
      return;
    }

    // Reconcile state only when the server indicates the invitation/connection state changed concurrently.
    queryClient.invalidateQueries({ queryKey: profileQueryKeys.user(targetIdOrEmpty(targetUserId)) });
    queryClient.invalidateQueries({ queryKey: profileQueryKeys.requestsAll() });
    queryClient.invalidateQueries({ queryKey: profileQueryKeys.connectionsAll() });
    try {
      const latest = await profileService.getConnectionStatus(targetUserId);
      syncAuthorConnectionState(queryClient, targetUserId, latest.status, latest.connections_count);
    } catch {
      // Ignore secondary lookup failures after primary mutation error.
    }
  };

  return useMutation({
    mutationFn: async (input: {
      action: 'send' | 'accept' | 'decline' | 'cancel' | 'remove';
      targetUserId: string;
    }) => {
      switch (input.action) {
        case 'send':
          return profileService.sendConnectionRequest(input.targetUserId);
        case 'accept':
          return profileService.acceptConnectionRequest(input.targetUserId);
        case 'decline':
          return profileService.declineConnectionRequest(input.targetUserId);
        case 'cancel':
          return profileService.cancelConnectionRequest(input.targetUserId);
        case 'remove':
          return profileService.removeConnection(input.targetUserId);
      }
    },
    onSuccess: (result) => {
      syncConnectionCaches(queryClient, result);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err, vars) => {
      void handleMutationError(err, vars.targetUserId);
    },
  });
}

function targetIdOrEmpty(id: string): string {
  return id || 'none';
}

export type ConnectionActionType = ConnectionStatus;
