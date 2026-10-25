import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tutorApiService } from '../services/tutorApiService';
import {
  CreateBookingInput,
  CreateTutorProfileInput,
  ListTutorsFilter,
  Tutor,
  TutorPaginationMeta,
  UpdateTutorProfileInput,
} from '../types';

export const tutorQueryKeys = {
  all: ['tutor'] as const,
  lists: () => [...tutorQueryKeys.all, 'list'] as const,
  list: (filter: ListTutorsFilter = {}) => [
    ...tutorQueryKeys.lists(),
    {
      query: filter.query?.trim() || '',
      tutoringType: filter.tutoringType || 'all',
      location: filter.location || 'all',
      institutionId: filter.institutionId ?? null,
      departmentId: filter.departmentId ?? null,
      pricingType: filter.pricingType || 'all',
      minRate: filter.minRate ?? null,
      maxRate: filter.maxRate ?? null,
      minRating: filter.minRating ?? null,
      sortBy: filter.sortBy || 'rating',
      page: filter.page ?? 1,
      limit: filter.limit ?? 20,
    },
  ] as const,
  detail: (id: string) => [...tutorQueryKeys.all, 'detail', id] as const,
  myProfile: () => [...tutorQueryKeys.all, 'my-profile'] as const,
  myRequests: (role: string) => [...tutorQueryKeys.all, 'my-requests', role] as const,
};

/**
 * Hook to retrieve tutors with TanStack Query caching and pagination.
 */
export function useTutors(filter: ListTutorsFilter = {}) {
  const queryKey = tutorQueryKeys.list(filter);

  const query = useQuery<{ items: Tutor[]; meta: TutorPaginationMeta }>({
    queryKey,
    queryFn: () => tutorApiService.getTutors(filter),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  return {
    tutors: query.data?.items ?? [],
    meta: query.data?.meta,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isRefetching: query.isRefetching,
    error: query.error,
    refetch: query.refetch,
  };
}

/**
 * Hook to retrieve single tutor detail.
 */
export function useTutorDetail(id: string) {
  return useQuery<Tutor>({
    queryKey: tutorQueryKeys.detail(id),
    queryFn: () => tutorApiService.getTutorById(id),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });
}

/**
 * Hook to retrieve current user's tutor profile.
 */
export function useMyTutorProfile(enabled = true) {
  return useQuery<Tutor | null>({
    queryKey: tutorQueryKeys.myProfile(),
    queryFn: () => tutorApiService.getMyTutorProfile(),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/**
 * Hook to apply / register as a tutor.
 */
export function useRegisterTutor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateTutorProfileInput) => tutorApiService.registerTutorProfile(input),
    onSuccess: (newTutor) => {
      queryClient.setQueryData(tutorQueryKeys.myProfile(), newTutor);
      queryClient.invalidateQueries({ queryKey: tutorQueryKeys.lists() });
    },
  });
}

/**
 * Hook to update existing tutor profile.
 */
export function useUpdateTutor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateTutorProfileInput) => tutorApiService.updateTutorProfile(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(tutorQueryKeys.myProfile(), updated);
      queryClient.invalidateQueries({ queryKey: tutorQueryKeys.lists() });
    },
  });
}

/**
 * Hook to submit a booking or inquiry request.
 */
export function useBookTutor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ tutorId, input }: { tutorId: string; input: CreateBookingInput }) =>
      tutorApiService.createBookingRequest(tutorId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tutorQueryKeys.myRequests('student') });
    },
  });
}

