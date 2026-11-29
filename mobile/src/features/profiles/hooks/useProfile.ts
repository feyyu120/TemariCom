import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth';
import { profileService } from '../services/profileService';
import { FullProfileResponse, UpdateProfileInput } from '../types';

export const profileQueryKeys = {
  all: ['profile'] as const,
  me: () => [...profileQueryKeys.all, 'me'] as const,
  user: (id: string) => [...profileQueryKeys.all, 'user', id] as const,
};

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
