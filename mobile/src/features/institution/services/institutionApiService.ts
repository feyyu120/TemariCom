import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import { Institution, CampusPlace } from '../types';
import {
  AVAILABLE_INSTITUTIONS,
  DEFAULT_INSTITUTION,
  ASTU_CAMPUS_PLACES,
} from '../data/mockInstitutions';

export const institutionApiService = {
  /**
   * Retrieves all available institutions from backend or falls back to mock list.
   */
  async getInstitutions(searchQuery?: string): Promise<Institution[]> {
    try {
      const response = await apiClient.get<any>(ENDPOINTS.INSTITUTIONS.LIST, {
        params: searchQuery ? { search: searchQuery } : undefined,
      });

      const list = Array.isArray(response?.data)
        ? response.data
        : (Array.isArray(response?.data?.data) ? response.data.data : null);

      if (list && list.length > 0) {
        return list.map((item: any) => ({
          id: item.id,
          name: item.name,
          shortName: item.short_name || item.name.split(' ').map((w: string) => w[0]).join('').slice(0, 5),
          slug: item.slug,
          city: item.city,
          region: item.region,
          countryCode: item.country_code || 'ET',
          institutionType: item.institution_type || 'university',
          logoUrl: item.logo_url,
          description: item.description,
          websiteUrl: item.website_url,
          latitude: item.latitude,
          longitude: item.longitude,
          isFeatured: Boolean(item.is_featured),
          isActive: Boolean(item.is_active),
          departmentCount: item.department_count || 0,
        }));
      }
    } catch {
      // Backend not yet migrated or empty: gracefully fall back to mock data
    }

    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return AVAILABLE_INSTITUTIONS.filter(
        (inst) =>
          inst.name.toLowerCase().includes(q) ||
          inst.shortName.toLowerCase().includes(q) ||
          inst.city.toLowerCase().includes(q)
      );
    }

    return AVAILABLE_INSTITUTIONS;
  },

  /**
   * Retrieves single institution by ID or slug.
   */
  async getInstitution(idOrSlug: string | number): Promise<Institution> {
    try {
      const response = await apiClient.get<any>(ENDPOINTS.INSTITUTIONS.BY_ID_OR_SLUG(idOrSlug));
      const item = response?.data?.data || response?.data;
      if (item && item.name) {
        return {
          id: item.id,
          name: item.name,
          shortName: item.short_name || 'ASTU',
          slug: item.slug,
          city: item.city,
          region: item.region,
          countryCode: item.country_code || 'ET',
          institutionType: item.institution_type || 'university',
          logoUrl: item.logo_url,
          description: item.description,
          websiteUrl: item.website_url,
          latitude: item.latitude,
          longitude: item.longitude,
          isFeatured: Boolean(item.is_featured),
          isActive: Boolean(item.is_active),
          departmentCount: item.department_count || 0,
        };
      }
    } catch {
      // Fallback
    }

    const found = AVAILABLE_INSTITUTIONS.find(
      (inst) => String(inst.id) === String(idOrSlug) || inst.slug === String(idOrSlug)
    );
    return found || DEFAULT_INSTITUTION;
  },

  /**
   * Returns campus places (locations/buildings) for the active campus.
   */
  async getCampusPlaces(_institutionId: string | number, searchQuery?: string): Promise<CampusPlace[]> {
    // Ready for future endpoint /institutions/:id/places
    if (!searchQuery || !searchQuery.trim()) {
      return ASTU_CAMPUS_PLACES;
    }

    const q = searchQuery.toLowerCase().trim();
    return ASTU_CAMPUS_PLACES.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.tags.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  },
};
