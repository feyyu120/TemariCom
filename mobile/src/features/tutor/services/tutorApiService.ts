import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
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
} from '@/features/tutor/types';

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
   */
  async getTutors(filter: ListTutorsFilter = {}): Promise<{ items: Tutor[]; meta: TutorPaginationMeta }> {
    const params: Record<string, string | number | boolean> = {};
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
    const rawList = Array.isArray(rawData) ? rawData : [];

    const page = filter.page || 1;
    const limit = filter.limit || 20;
    const meta = res?.data?.meta || {
      total: rawList.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(rawList.length / limit)),
    };

    return {
      items: rawList.map(mapBackendTutor),
      meta: {
        total: meta.total ?? rawList.length,
        page: meta.page ?? page,
        limit: meta.limit ?? limit,
        totalPages: meta.total_pages ?? meta.totalPages ?? 1,
      },
    };
  },

  /**
   * Retrieves single tutor profile by ID.
   */
  async getTutorById(id: string): Promise<Tutor> {
    const res = await apiClient.get<any>(ENDPOINTS.TUTOR.TUTOR_BY_ID(id));
    const rawData = res?.data?.data !== undefined ? res.data.data : res?.data;
    if (rawData && rawData.id) {
      return mapBackendTutor(rawData);
    }
    throw new Error('Tutor not found');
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
      return null;
    } catch (err: any) {
      if (err?.status === 404 || err?.status === 401) {
        return null;
      }
      throw err;
    }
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

    const res = await apiClient.post<any>(ENDPOINTS.TUTOR.REQUESTS(tutorId), payload);
    const rawData = res?.data?.data !== undefined ? res.data.data : res?.data;
    if (rawData && rawData.id) {
      return rawData as TutorRequest;
    }
    throw new Error('Could not send booking request. Please try again.');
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
