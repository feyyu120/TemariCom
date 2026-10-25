export type TutoringType = 'online' | 'in_person' | 'hybrid';

export type PricingType = 'hourly' | 'per_session' | 'negotiable' | 'free';

export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled';

export interface TutorAuthor {
  id: string;
  fullName: string;
  username: string;
  avatarUrl?: string | null;
  institutionName?: string | null;
  departmentName?: string | null;
}

export interface Tutor {
  id: string;
  userId: string;
  headline: string;
  bio: string;
  tutoringType: TutoringType;
  subjects: string[];
  locations: string[];
  institutionId?: string | null;
  departmentId?: string | null;
  pricingType: PricingType;
  hourlyRate?: number | null;
  currency: string;
  experienceYears: number;
  availability?: string | null;
  phone?: string | null;
  telegramUsername?: string | null;
  isActive: boolean;
  isVerified: boolean;
  ratingAverage: number;
  reviewCount: number;
  studentCount: number;
  createdAt: string;
  updatedAt: string;
  author: TutorAuthor;
}

export interface TutorReview {
  id: string;
  tutorId: string;
  studentId: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  student: TutorAuthor;
}

export interface TutorRequest {
  id: string;
  tutorId: string;
  studentId: string;
  subject: string;
  message: string;
  tutoringType: TutoringType;
  preferredSchedule?: string | null;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  student: TutorAuthor;
  tutorHeadline?: string;
}

export interface ListTutorsFilter {
  query?: string;
  subject?: string;
  tutoringType?: TutoringType | 'all';
  location?: string;
  institutionId?: string;
  departmentId?: string;
  pricingType?: PricingType | 'all';
  minRate?: number;
  maxRate?: number;
  minRating?: number;
  isActive?: boolean;
  sortBy?: 'rating' | 'newest' | 'price_low' | 'price_high' | 'relevance';
  page?: number;
  limit?: number;
}

export interface CreateTutorProfileInput {
  headline: string;
  bio: string;
  tutoringType: TutoringType;
  subjects: string[];
  locations: string[];
  institutionId?: string;
  departmentId?: string;
  pricingType: PricingType;
  hourlyRate?: number;
  currency?: string;
  experienceYears: number;
  availability?: string;
  phone?: string;
  telegramUsername?: string;
}

export interface UpdateTutorProfileInput {
  headline?: string;
  bio?: string;
  tutoringType?: TutoringType;
  subjects?: string[];
  locations?: string[];
  institutionId?: string;
  departmentId?: string;
  pricingType?: PricingType;
  hourlyRate?: number;
  currency?: string;
  experienceYears?: number;
  availability?: string;
  phone?: string;
  telegramUsername?: string;
  isActive?: boolean;
}

export interface CreateBookingInput {
  subject: string;
  message: string;
  tutoringType: TutoringType;
  preferredSchedule?: string;
}

export interface CreateReviewInput {
  rating: number;
  comment?: string;
}

export interface TutorPaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
