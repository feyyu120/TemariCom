import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { marketplaceService } from '../services/marketplaceService';
import {
  CreateMarketplaceItemPayload,
  MarketplaceFilterQuery,
  UpdateMarketplaceItemPayload,
} from '../types';

export const marketplaceQueryKeys = {
  all: ['marketplace'] as const,
  lists: () => [...marketplaceQueryKeys.all, 'list'] as const,
  list: (filter: MarketplaceFilterQuery) =>
    [...marketplaceQueryKeys.lists(), filter] as const,
  details: () => [...marketplaceQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...marketplaceQueryKeys.details(), id] as const,
};

export function useMarketplaceItems(
  filter: MarketplaceFilterQuery = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: marketplaceQueryKeys.list(filter),
    queryFn: () => marketplaceService.getItems(filter),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
}

export function useMarketplaceItem(id?: string) {
  return useQuery({
    queryKey: marketplaceQueryKeys.detail(id || ''),
    queryFn: () => marketplaceService.getItemById(id!),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

export function useCreateMarketplaceItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateMarketplaceItemPayload) =>
      marketplaceService.createItem(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: marketplaceQueryKeys.lists() });
    },
  });
}

export function useUpdateMarketplaceItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateMarketplaceItemPayload;
    }) => marketplaceService.updateItem(id, payload),
    onSuccess: (updatedItem) => {
      queryClient.invalidateQueries({ queryKey: marketplaceQueryKeys.lists() });
      queryClient.setQueryData(
        marketplaceQueryKeys.detail(updatedItem.id),
        updatedItem
      );
    },
  });
}

export function useDeleteMarketplaceItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => marketplaceService.deleteItem(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: marketplaceQueryKeys.lists() });
    },
  });
}
