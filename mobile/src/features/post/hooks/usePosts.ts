import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  profileQueryKeys,
  syncAuthorConnectionState,
  syncConnectionCaches,
} from '@/features/profiles/hooks/useProfile';
import { profileService } from '@/features/profiles/services/profileService';
import { postApiService } from '@/features/post/services/postApiService';
import { ListPostsFilter, Post } from '@/features/post/types';

export const postQueryKeys = {
  all: ['post'] as const,
  lists: () => [...postQueryKeys.all, 'list'] as const,
  list: (filter: ListPostsFilter = {}) => [
    ...postQueryKeys.lists(),
    {
      query: filter.query?.trim() || '',
      postType: filter.postType || 'all',
      category: filter.category || 'all',
      subject: filter.subject || 'all',
      studyLevel: filter.studyLevel || 'all',
      institutionId: filter.institutionId ?? null,
      departmentId: filter.departmentId ?? null,
      userId: filter.userId || 'all',
      bookmarkedOnly: Boolean(filter.bookmarkedOnly),
      likedOnly: Boolean(filter.likedOnly),
      sortBy: filter.sortBy || 'newest',
      page: filter.page ?? 1,
      limit: filter.limit ?? 50,
    },
  ] as const,
  detail: (id: string) => [...postQueryKeys.all, 'detail', id] as const,
  authorConnection: (authorId: string) =>
    [...postQueryKeys.all, 'author-connection', authorId] as const,
};

/**
 * Hook to retrieve posts with TanStack Query caching.
 */
export function usePosts(filter: ListPostsFilter = {}) {
  const queryClient = useQueryClient();
  const queryKey = postQueryKeys.list(filter);

  const query = useQuery<Post[]>({
    queryKey,
    queryFn: async () => {
      const items = await postApiService.getPosts(filter);
      items.forEach((m) => {
        const authorId = m.author?.id || m.userId;
        if (authorId && m.connectionStatus) {
          queryClient.setQueryData(
            postQueryKeys.authorConnection(authorId),
            m.connectionStatus
          );
        }
      });
      return items;
    },
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  return {
    posts: query.data ?? [],
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isRefetching: query.isRefetching,
    error: query.error,
    refetch: query.refetch,
  };
}

/**
 * Hook for toggling like with optimistic UI update.
 */
export function useToggleLike() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => postApiService.toggleLike(id),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: postQueryKeys.lists() });

      // Optimistically update all matching queries in the cache
      const queries = queryClient.getQueriesData<Post[]>({
        queryKey: postQueryKeys.lists(),
      });

      queries.forEach(([key, oldData]) => {
        if (!oldData) return;
        queryClient.setQueryData<Post[]>(
          key,
          oldData.map((item) => {
            if (item.id === id) {
              const nextLiked = !item.isLikedByCaller;
              return {
                ...item,
                isLikedByCaller: nextLiked,
                likeCount: nextLiked ? item.likeCount + 1 : Math.max(0, item.likeCount - 1),
              };
            }
            return item;
          })
        );
      });

      return { queries };
    },
    onError: (_err, _id, context) => {
      // Revert if error
      if (context?.queries) {
        context.queries.forEach(([key, oldData]) => {
          queryClient.setQueryData(key, oldData);
        });
      }
    },
    onSuccess: (data, id) => {
      // Reconcile server response directly into cache without invalidating/refreshing
      const queries = queryClient.getQueriesData<Post[]>({
        queryKey: postQueryKeys.lists(),
      });
      queries.forEach(([key, oldData]) => {
        if (!oldData) return;
        queryClient.setQueryData<Post[]>(
          key,
          oldData.map((item) => {
            if (item.id === id) {
              return {
                ...item,
                isLikedByCaller: data.active,
                likeCount: data.totalCount,
              };
            }
            return item;
          })
        );
      });
    },
  });
}

/**
 * Hook for toggling bookmark with optimistic UI update.
 */
export function useToggleBookmark() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => postApiService.toggleBookmark(id),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: postQueryKeys.lists() });

      const queries = queryClient.getQueriesData<Post[]>({
        queryKey: postQueryKeys.lists(),
      });

      queries.forEach(([key, oldData]) => {
        if (!oldData) return;
        queryClient.setQueryData<Post[]>(
          key,
          oldData.map((item) => {
            if (item.id === id) {
              const nextBookmarked = !item.isBookmarkedByMe;
              return {
                ...item,
                isBookmarkedByMe: nextBookmarked,
                bookmarkCount: nextBookmarked
                  ? item.bookmarkCount + 1
                  : Math.max(0, item.bookmarkCount - 1),
              };
            }
            return item;
          })
        );
      });

      return { queries };
    },
    onError: (_err, _id, context) => {
      if (context?.queries) {
        context.queries.forEach(([key, oldData]) => {
          queryClient.setQueryData(key, oldData);
        });
      }
    },
    onSuccess: (data, id) => {
      // Reconcile server response directly into cache without invalidating/refreshing
      const queries = queryClient.getQueriesData<Post[]>({
        queryKey: postQueryKeys.lists(),
      });
      queries.forEach(([key, oldData]) => {
        if (!oldData) return;
        queryClient.setQueryData<Post[]>(
          key,
          oldData.map((item) => {
            if (item.id === id) {
              return {
                ...item,
                isBookmarkedByMe: data.active,
                bookmarkCount: data.totalCount,
              };
            }
            return item;
          })
        );
      });
    },
  });
}

/**
 * Hook for creating/uploading new posts.
 */
export function useCreatePost() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: any) => postApiService.createPost(payload),
    onSuccess: () => {
      // Refresh active post feeds
      queryClient.invalidateQueries({ queryKey: postQueryKeys.lists() });
      // Ensure user's profile posts list refreshes even if ProfileScreen is inactive/unmounted
      queryClient.invalidateQueries({
        queryKey: postQueryKeys.lists(),
        predicate: (query) => {
          const third = query.queryKey[2];
          return Boolean(
            third &&
              typeof third === 'object' &&
              'userId' in third &&
              (third as { userId?: string }).userId &&
              (third as { userId?: string }).userId !== 'all'
          );
        },
        refetchType: 'all',
      });
      // Refresh /profile/me right after posting so ProfileScreen shows latest stats/data immediately
      queryClient.invalidateQueries({
        queryKey: profileQueryKeys.me(),
        refetchType: 'all',
      });
    },
  });
}

/**
 * Coordinates mutual connection actions (Connect / Cancel Request / Accept / Remove Friend)
 * from post cards/modals and keeps post feeds + profile caches synchronized.
 */
export function usePostConnectionAction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      authorId: string;
      action: 'send' | 'accept' | 'cancel' | 'remove';
    }) => {
      switch (params.action) {
        case 'send':
          return profileService.sendConnectionRequest(params.authorId);
        case 'accept':
          return profileService.acceptConnectionRequest(params.authorId);
        case 'cancel':
          return profileService.cancelConnectionRequest(params.authorId);
        case 'remove':
          return profileService.removeConnection(params.authorId);
      }
    },
    onSuccess: (result) => {
      syncConnectionCaches(queryClient, result);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: async (err: any, vars) => {
      const httpStatus = err?.status;
      if (httpStatus !== 404 && httpStatus !== 409) {
        return;
      }

      // Only reconcile the affected author's connection status on 404/409 race conflicts.
      try {
        const latest = await profileService.getConnectionStatus(vars.authorId);
        syncAuthorConnectionState(
          queryClient,
          vars.authorId,
          latest.status,
          latest.connections_count
        );
      } catch {
        queryClient.invalidateQueries({ queryKey: profileQueryKeys.user(vars.authorId) });
      }
    },
  });
}
