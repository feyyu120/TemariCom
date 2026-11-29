import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth';
import { profileQueryKeys, profileService } from '@/features/profiles';
import { chatQueryKeys } from '@/features/chat';
import { notificationQueryKeys } from '@/features/notification';
import { learningQueryKeys, learningApiService } from '@/features/learning';

/**
 * Global cache-warmer hook mounted once at the root level (_layout.tsx).
 * - Pre-warms public learning materials on app launch (requires no authentication).
 * - When authenticated, pre-warms /profile/me into TanStack Query.
 *   (Conversations are fetched once by ChatUnreadContext's root useQuery.)
 * - Cleans up cache on account change or logout.
 * - Prevents duplicate, redundant requests when navigating between screens.
 */
export function useAppCacheWarmer() {
  const { isAuthenticated, user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null>(null);

  // 1. Pre-warm public learning materials on app launch
  useEffect(() => {
    queryClient.prefetchQuery({
      queryKey: learningQueryKeys.list({}),
      queryFn: () => learningApiService.getMaterials({}),
      staleTime: 10 * 60 * 1000,
    });
  }, [queryClient]);

  // 2. Clear query caches if user logs out
  useEffect(() => {
    const newUserId = user?.id ?? null;
    if (prevUserIdRef.current !== newUserId) {
      if (prevUserIdRef.current !== null && newUserId === null) {
        queryClient.removeQueries({ queryKey: profileQueryKeys.all });
        queryClient.removeQueries({ queryKey: chatQueryKeys.all });
        queryClient.removeQueries({ queryKey: notificationQueryKeys.all });
        queryClient.removeQueries({ queryKey: ['learning', 'author-connection'] });
      } else if (prevUserIdRef.current !== null && newUserId !== null) {
        queryClient.invalidateQueries({ queryKey: ['learning', 'author-connection'] });
      }
      prevUserIdRef.current = newUserId;
    }
  }, [user?.id, queryClient]);

  // 3. When authenticated, pre-warm profile/me immediately (deduplicated by TanStack Query)
  useEffect(() => {
    if (!isAuthenticated || isAuthLoading || !user?.id) return;

    queryClient.prefetchQuery({
      queryKey: profileQueryKeys.me(),
      queryFn: () => profileService.getMyProfile(),
      staleTime: 10 * 60 * 1000,
    });
  }, [isAuthenticated, isAuthLoading, user?.id, queryClient]);
}
