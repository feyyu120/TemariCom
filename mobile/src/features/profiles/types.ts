/**
 * Profile Feature Types & DTOs
 * Strictly aligned with Go Backend (Option B)
 */

export type StudyLevel =
  | 'elementary'
  | 'high_school'
  | 'undergraduate'
  | 'postgraduate'
  | 'masters'
  | 'phd'
  | 'diploma'
  | 'other';

export interface StudentProfile {
  user_id: string;
  study_level?: StudyLevel | null;
  academic_year?: number | null;
  institution_id?: string | null;
  institution_name?: string | null;
  department_id?: string | null;
  department_name?: string | null;
  portfolio_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserProfileSummary {
  id: string;
  username?: string | null;
  email?: string | null;
  phone?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  is_verified: boolean;
}

export interface SocialCounts {
  followers_count: number;
  following_count: number;
}

export interface FullProfileResponse {
  user: UserProfileSummary;
  student_profile?: StudentProfile | null;
  social_counts: SocialCounts;
  is_following: boolean;
  is_own_profile: boolean;
}

export interface PresignAvatarResponse {
  upload_url: string;
  key: string;
  public_url: string;
}

export interface UpdateProfileInput {
  username?: string;
  phone?: string;
  full_name?: string;
  avatar_url?: string;
  bio?: string;
  study_level?: StudyLevel;
  academic_year?: number;
  institution_id?: string;
  institution_name?: string;
  department_id?: string;
  department_name?: string;
  portfolio_url?: string;
}

export interface AcademicMeta {
  institution_name?: string;
  institution_code?: string;
  department_name?: string;
  department_code?: string;
  year_label?: string;
}
