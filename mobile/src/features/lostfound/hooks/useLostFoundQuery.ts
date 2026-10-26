import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lostFoundService } from '../services/lostFoundService';
import {
  CreateItemPayload,
  ItemFilterQuery,
  ItemListResponse,
  LostFoundItem,
  UpdateItemPayload,
} from '../types';

/**
 * Standardized Query Key Factory for Lost & Found.
 * Pattern can be mirrored directly for Posts and other features.
 */
export const lostFoundQueryKeys = {
  all: ['lost-found'] as const,
  lists: () => [...lostFoundQueryKeys.all, 'list'] as const,
  list: (filter: ItemFilterQuery = {}) => [
    ...lostFoundQueryKeys.lists(),
    {
      type: filter.type || 'all',
      status: filter.status || 'all',
      category: filter.category || 'all',
      search: filter.search?.trim() || '',
      page: filter.page ?? 0,
      limit: filter.limit ?? 50,
    },
  ] as const,
  detail: (id: string) => [...lostFoundQueryKeys.all, 'detail', id] as const,
  saved: () => [...lostFoundQueryKeys.all, 'saved'] as const,
};

/**
 * Hook to retrieve lost and found items with TanStack Query caching.
 * Prevents redundant HTTP requests when toggling between tabs (All / Lost / Found).
 */
export function useLostFoundItems(filter: ItemFilterQuery = {}) {
  const queryKey = lostFoundQueryKeys.list(filter);

  const query = useQuery<ItemListResponse>({
    queryKey,
    queryFn: () => lostFoundService.getItems(filter),
    staleTime: 60_000, // 1 minute fresh cache: instant tab switching with 0 requests
    gcTime: 10 * 60_000, // Keep in cache for 10 minutes
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  return {
    items: query.data?.items ?? [],
    pagination: query.data?.pagination,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isRefetching: query.isRefetching,
    error: query.error,
    refetch: query.refetch,
  };
}

/**
 * Mutation hook to create a lost or found post.
 * Invalidates cached lists so feed stays up to date.
 */
export function useCreateLostFoundItem() {
  const queryClient = useQueryClient();

  return useMutation<LostFoundItem, Error, CreateItemPayload>({
    mutationFn: (payload: CreateItemPayload) => lostFoundService.createItem(payload),
    onSuccess: (newItem) => {
      // Invalidate all list queries to refresh the feed
      queryClient.invalidateQueries({ queryKey: lostFoundQueryKeys.lists() });
    },
  });
}

/**
 * Mutation hook to update item status (active / resolved) or details.
 * Optimistically updates the cached list item in place.
 */
export function useUpdateLostFoundItem() {
  const queryClient = useQueryClient();

  return useMutation<LostFoundItem, Error, { id: string; payload: UpdateItemPayload }>({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateItemPayload }) =>
      lostFoundService.updateItem(id, payload),
    onSuccess: (updatedItem) => {
      // Update in-memory cache across all active list views
      queryClient.setQueriesData<ItemListResponse>(
        { queryKey: lostFoundQueryKeys.lists() },
        (old) => {
          if (!old || !old.items) return old;
          return {
            ...old,
            items: old.items.map((it) => (it.id === updatedItem.id ? updatedItem : it)),
          };
        }
      );
      queryClient.setQueryData(lostFoundQueryKeys.detail(updatedItem.id), updatedItem);
    },
  });
}

/**
 * Mutation hook to delete a post.
 * Removes the item from in-memory cache and invalidates query.
 */
export function useDeleteLostFoundItem() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id: string) => lostFoundService.deleteItem(id),
    onSuccess: (_, deletedId) => {
      queryClient.setQueriesData<ItemListResponse>(
        { queryKey: lostFoundQueryKeys.lists() },
        (old) => {
          if (!old || !old.items) return old;
          return {
            ...old,
            items: old.items.filter((it) => it.id !== deletedId),
          };
        }
      );
      queryClient.removeQueries({ queryKey: lostFoundQueryKeys.detail(deletedId) });
    },
  });
}

/**
 * Hook to manage saved/bookmarked item IDs with TanStack Query.
 */
export function useSavedLostFound() {
  const queryClient = useQueryClient();

  const query = useQuery<string[]>({
    queryKey: lostFoundQueryKeys.saved(),
    queryFn: () => lostFoundService.getSavedItemIds(),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const toggleMutation = useMutation<string[], Error, string>({
    mutationFn: (itemId: string) => lostFoundService.toggleSaveItem(itemId),
    onSuccess: (newIds) => {
      queryClient.setQueryData(lostFoundQueryKeys.saved(), newIds);
    },
  });

  return {
    savedItemIds: query.data ?? [],
    isLoading: query.isLoading,
    toggleSave: toggleMutation.mutateAsync,
  };
}

