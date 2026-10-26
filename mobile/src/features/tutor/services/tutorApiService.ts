import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import { MOCK_TUTORS } from '../data/mockTutors';
import {
  CreateBookingInput,
  CreateReviewInput,
  CreateTutorProfileInput,
  ListTutorsFilter,
  Tutor,
  TutorPaginationMeta,
  TutorRequest,
  TutorReview,
  UpdateTutorProfileInput,
} from '../types';

function mapBackendTutor(item: any): Tutor {
  return {
    id: item.id || '',
    userId: item.user_id || item.userId || '',
    headline: item.headline || '',
    bio: item.bio || '',
    tutoringType: item.tutoring_type || item.tutoringType || 'hybrid',
    subjects: Array.isArray(item.subjects) ? item.subjects : [],
    locations: Array.isArray(item.locations) ? item.locations : [],
    institutionId: item.institution_id || item.institutionId || null,
    departmentId: item.department_id || item.departmentId || null,
    pricingType: item.pricing_type || item.pricingType || 'hourly',
    hourlyRate: item.hourly_rate ?? item.hourlyRate ?? null,
    currency: item.currency || 'ETB',
    experienceYears: item.experience_years ?? item.experienceYears ?? 0,
    availability: item.availability || null,
    phone: item.phone || null,
    telegramUsername: item.telegram_username || item.telegramUsername || null,
    isActive: item.is_active ?? item.isActive ?? true,
    isVerified: item.is_verified ?? item.isVerified ?? false,
    ratingAverage: item.rating_average ?? item.ratingAverage ?? 0,
    reviewCount: item.review_count ?? item.reviewCount ?? 0,
    studentCount: item.student_count ?? item.studentCount ?? 0,
    createdAt: item.created_at || item.createdAt || new Date().toISOString(),
    updatedAt: item.updated_at || item.updatedAt || new Date().toISOString(),
    author: {
      id: item.author?.id || item.user_id || '',
      fullName: item.author?.full_name || item.author?.fullName || 'Tutor',
      username: item.author?.username || 'tutor',
      avatarUrl: item.author?.avatar_url || item.author?.avatarUrl || null,
      institutionName: item.author?.institution_name || item.author?.institutionName || null,
      departmentName: item.author?.department_name || item.author?.departmentName || null,
    },
  };
}

export const tutorApiService = {
  /**
   * Retrieves a paginated list of tutors with search, delivery mode, and university filters.
   * Gracefully falls back to mock data if backend has no records or is offline.
   */
  async getTutors(filter: ListTutorsFilter = {}): Promise<{ items: Tutor[]; meta: TutorPaginationMeta }> {
    try {
      const params: Record<string, any> = {};
      if (filter.query) params.query = filter.query;
      if (filter.subject) params.subject = filter.subject;
      if (filter.tutoringType && filter.tutoringType !== 'all') params.tutoring_type = filter.tutoringType;
      if (filter.location) params.location = filter.location;
      if (filter.institutionId) params.institution_id = filter.institutionId;
      if (filter.departmentId) params.department_id = filter.departmentId;
      if (filter.pricingType && filter.pricingType !== 'all') params.pricing_type = filter.pricingType;
      if (filter.minRate !== undefined) params.min_rate = filter.minRate;
      if (filter.maxRate !== undefined) params.max_rate = filter.maxRate;
      if (filter.minRating !== undefined) params.min_rating = filter.minRating;
      if (filter.isActive !== undefined) params.is_active = filter.isActive;
      if (filter.sortBy) params.sort_by = filter.sortBy;
      if (filter.page) params.page = filter.page;
      if (filter.limit) params.limit = filter.limit;

      const res = await apiClient.get<any>(ENDPOINTS.TUTOR.TUTORS, { params });
      const rawData = res?.data?.data !== undefined ? res.data.data : res?.data;

      if (Array.isArray(rawData) && rawData.length > 0) {
        const meta = res?.data?.meta || {
          total: rawData.length,
          page: filter.page || 1,
          limit: filter.limit || 20,
          totalPages: Math.ceil(rawData.length / (filter.limit || 20)),
        };
        return {
          items: rawData.map(mapBackendTutor),
          meta: {
            total: meta.total ?? rawData.length,
            page: meta.page ?? 1,
            limit: meta.limit ?? 20,
            totalPages: meta.total_pages ?? meta.totalPages ?? 1,
          },
        };
      }
    } catch {
      // Backend offline or error -> proceed with rich local mock data
    }

    // Client-side fallback filtering on MOCK_TUTORS
    let result = [...MOCK_TUTORS];

    if (filter.tutoringType && filter.tutoringType !== 'all') {
      result = result.filter(
        (t) => t.tutoringType === filter.tutoringType || t.tutoringType === 'hybrid'
      );
    }

    if (filter.query && filter.query.trim()) {
      const q = filter.query.toLowerCase().trim();
      result = result.filter(
        (t) =>
          t.headline.toLowerCase().includes(q) ||
          t.author.fullName.toLowerCase().includes(q) ||
          t.bio.toLowerCase().includes(q) ||
          t.subjects.some((s) => s.toLowerCase().includes(q)) ||
          t.locations.some((l) => l.toLowerCase().includes(q))
      );
    }

    if (filter.minRating) {
      result = result.filter((t) => t.ratingAverage >= (filter.minRating || 0));
    }

    if (filter.minRate !== undefined) {
      result = result.filter((t) => (t.hourlyRate ?? 0) >= (filter.minRate ?? 0));
    }

    if (filter.maxRate !== undefined) {
      result = result.filter((t) => (t.hourlyRate ?? 0) <= (filter.maxRate ?? 999999));
    }

    // Sort
    switch (filter.sortBy) {
      case 'rating':
        result.sort((a, b) => b.ratingAverage - a.ratingAverage);
        break;
      case 'price_low':
        result.sort((a, b) => (a.hourlyRate ?? 0) - (b.hourlyRate ?? 0));
        break;
      case 'price_high':
        result.sort((a, b) => (b.hourlyRate ?? 0) - (a.hourlyRate ?? 0));
        break;
      case 'newest':
        result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      default:
        result.sort((a, b) => b.ratingAverage - a.ratingAverage);
        break;
    }

    const page = filter.page || 1;
    const limit = filter.limit || 20;
    const startIndex = (page - 1) * limit;
    const paginatedItems = result.slice(startIndex, startIndex + limit);

    return {
      items: paginatedItems,
      meta: {
        total: result.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(result.length / limit)),
      },
    };
  },

  /**
   * Retrieves single tutor profile by ID.
   */
  async getTutorById(id: string): Promise<Tutor> {
    try {
      const res = await apiClient.get<any>(ENDPOINTS.TUTOR.TUTOR_BY_ID(id));
      const rawData = res?.data?.data !== undefined ? res.data.data : res?.data;
      if (rawData && rawData.id) {
        return mapBackendTutor(rawData);
      }
    } catch {
      // Fallback
    }

    const found = MOCK_TUTORS.find((t) => t.id === id);
    if (found) return found;
    return MOCK_TUTORS[0];
  },

  /**
   * Retrieves the current authenticated user's tutor profile.
   */
  async getMyTutorProfile(): Promise<Tutor | null> {
    try {
      const res = await apiClient.get<any>(ENDPOINTS.TUTOR.PROFILE_ME);
      const rawData = res?.data?.data !== undefined ? res.data.data : res?.data;
      if (rawData && rawData.id) {
        return mapBackendTutor(rawData);
      }
    } catch {
      // Not registered or offline
    }
    return null;
  },

  /**
   * Registers current user as a tutor.
   */
  async registerTutorProfile(input: CreateTutorProfileInput): Promise<Tutor> {
    const payload = {
      headline: input.headline,
      bio: input.bio,
      tutoring_type: input.tutoringType,
      subjects: input.subjects,
      locations: input.locations,
      institution_id: input.institutionId,
      department_id: input.departmentId,
      pricing_type: input.pricingType,
      hourly_rate: input.hourlyRate,
      currency: input.currency || 'ETB',
      experience_years: input.experienceYears,
      availability: input.availability,
      phone: input.phone,
      telegram_username: input.telegramUsername,
    };

    const res = await apiClient.post<any>(ENDPOINTS.TUTOR.PROFILE, payload);
    const rawData = res?.data?.data !== undefined ? res.data.data : res?.data;
    return mapBackendTutor(rawData);
  },

  /**
   * Updates current user's tutor profile.
   */
  async updateTutorProfile(input: UpdateTutorProfileInput): Promise<Tutor> {
    const payload: Record<string, any> = {};
    if (input.headline !== undefined) payload.headline = input.headline;
    if (input.bio !== undefined) payload.bio = input.bio;
    if (input.tutoringType !== undefined) payload.tutoring_type = input.tutoringType;
    if (input.subjects !== undefined) payload.subjects = input.subjects;
    if (input.locations !== undefined) payload.locations = input.locations;
    if (input.institutionId !== undefined) payload.institution_id = input.institutionId;
    if (input.departmentId !== undefined) payload.department_id = input.departmentId;
    if (input.pricingType !== undefined) payload.pricing_type = input.pricingType;
    if (input.hourlyRate !== undefined) payload.hourly_rate = input.hourlyRate;
    if (input.currency !== undefined) payload.currency = input.currency;
    if (input.experienceYears !== undefined) payload.experience_years = input.experienceYears;
    if (input.availability !== undefined) payload.availability = input.availability;
    if (input.phone !== undefined) payload.phone = input.phone;
    if (input.telegramUsername !== undefined) payload.telegram_username = input.telegramUsername;
    if (input.isActive !== undefined) payload.is_active = input.isActive;

    const res = await apiClient.put<any>(ENDPOINTS.TUTOR.PROFILE, payload);
    const rawData = res?.data?.data !== undefined ? res.data.data : res?.data;
    return mapBackendTutor(rawData);
  },

  /**
   * Submits a booking or inquiry request to a tutor.
   */
  async createBookingRequest(tutorId: string, input: CreateBookingInput): Promise<TutorRequest> {
    const payload = {
      subject: input.subject,
      message: input.message,
      tutoring_type: input.tutoringType,
      preferred_schedule: input.preferredSchedule,
    };

    try {
      const res = await apiClient.post<any>(ENDPOINTS.TUTOR.REQUESTS(tutorId), payload);
      const rawData = res?.data?.data !== undefined ? res.data.data : res?.data;
      if (rawData && rawData.id) {
        return rawData as TutorRequest;
      }
    } catch {
      // Mock booking response for interactive feedback
    }

    return {
      id: 'req-' + Date.now(),
      tutorId,
      studentId: 'current-user',
      subject: input.subject,
      message: input.message,
      tutoringType: input.tutoringType,
      preferredSchedule: input.preferredSchedule,
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      student: {
        id: 'current-user',
        fullName: 'You',
        username: 'student',
      },
    };
  },

  /**
   * Submits a review and rating for a tutor.
   */
  async createReview(tutorId: string, input: CreateReviewInput): Promise<TutorReview> {
    const payload = {
      rating: input.rating,
      comment: input.comment,
    };

    const res = await apiClient.post<any>(ENDPOINTS.TUTOR.REVIEWS(tutorId), payload);
    return (res?.data?.data || res?.data) as TutorReview;
  },
};

