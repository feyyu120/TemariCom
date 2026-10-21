import { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Institution, CampusPlace } from '../types';
import { DEFAULT_INSTITUTION, ASTU_CAMPUS_PLACES } from '../data/mockInstitutions';
import { institutionApiService } from '../services/institutionApiService';

export const institutionQueryKeys = {
  all: ['institutions'] as const,
  list: (search?: string) => ['institutions', 'list', search || ''] as const,
  detail: (idOrSlug: string | number) => ['institutions', 'detail', String(idOrSlug)] as const,
  places: (instId: string | number, search?: string) => ['institutions', 'places', String(instId), search || ''] as const,
};

export function useInstitution() {
  const [activeInstitution, setActiveInstitution] = useState<Institution>(DEFAULT_INSTITUTION);
  const [searchQuery, setSearchQuery] = useState('');
  const [institutionPickerVisible, setInstitutionPickerVisible] = useState(false);
  const [universitySearchQuery, setUniversitySearchQuery] = useState('');

  // 1. Query available institutions
  const institutionsQuery = useQuery({
    queryKey: institutionQueryKeys.list(universitySearchQuery),
    queryFn: () => institutionApiService.getInstitutions(universitySearchQuery),
    staleTime: 10 * 60 * 1000,
  });

  // 2. Query campus places
  const placesQuery = useQuery({
    queryKey: institutionQueryKeys.places(activeInstitution.id, searchQuery),
    queryFn: () => institutionApiService.getCampusPlaces(activeInstitution.id, searchQuery),
    staleTime: 5 * 60 * 1000,
  });

  const places = placesQuery.data || ASTU_CAMPUS_PLACES;
  const institutions = institutionsQuery.data || [];

  const handleSelectInstitution = useCallback((inst: Institution) => {
    setActiveInstitution(inst);
    setInstitutionPickerVisible(false);
    setSearchQuery('');
  }, []);

  return {
    activeInstitution,
    setActiveInstitution,
    handleSelectInstitution,
    institutions,
    places,
    searchQuery,
    setSearchQuery,
    universitySearchQuery,
    setUniversitySearchQuery,
    institutionPickerVisible,
    setInstitutionPickerVisible,
    isLoading: placesQuery.isLoading,
    refetchPlaces: placesQuery.refetch,
  };
}

