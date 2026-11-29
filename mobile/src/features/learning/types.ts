import { ConnectionStatus } from '@/features/profiles/types';

export type PostType =
  | 'pdf'
  | 'document'
  | 'photo'
  | 'video'
  | 'audio'
  | 'link'
  | 'other';

export type MaterialCategory =
  | 'lecture_note'
  | 'past_exam'
  | 'textbook'
  | 'assignment'
  | 'summary'
  | 'reference'
  | 'lab_manual'
  | 'video_lecture'
  | 'other';

export type StudyLevel =
  | 'freshman'
  | 'sophomore'
  | 'junior'
  | 'senior'
  | 'remedial'
  | 'postgraduate'
  | 'highschool'
  | 'other';

export interface AuthorInfo {
  id: string;
  fullName: string;
  username: string;
  avatarUrl?: string;
  departmentName?: string;
  institutionName?: string;
}

export interface LearningMaterial {
  id: string;
  userId: string;
  postType: PostType;
  title: string;
  description?: string;
  subject?: string;
  materialCategory: MaterialCategory;
  studyLevel?: string;
  institutionId?: number;
  institutionName?: string;
  departmentId?: number;
  departmentName?: string;
  mediaKey?: string;
  mediaUrl: string;
  mediaName?: string;
  mediaType?: string;
  mediaSize?: number;
  thumbnailKey?: string;
  thumbnailUrl?: string;
  pageCount?: number;
  durationSeconds?: number;
  externalUrl?: string;
  isPublic: boolean;
  isVerified: boolean;
  status: 'draft' | 'pending' | 'published' | 'rejected' | 'removed';
  likeCount: number;
  bookmarkCount: number;
  shareCount?: number;
  commentCount?: number;
  repostCount?: number;
  viewCount?: number;
  rating?: number;
  reviewCount?: number;
  tags: string[];
  author: AuthorInfo;
  isLikedByCaller?: boolean;
  isBookmarkedByMe?: boolean;
  isRepostedByCaller?: boolean;
  isFollowingAuthor?: boolean;
  connectionStatus?: ConnectionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LearningComment {
  id: string;
  materialId: string;
  userId: string;
  parentId?: string;
  content: string;
  likesCount: number;
  isLiked: boolean;
  author: AuthorInfo;
  createdAt: string;
  updatedAt: string;
}

export interface ListLearningMaterialsFilter {
  query?: string;
  postType?: string;
  materialCategory?: string;
  subject?: string;
  studyLevel?: string;
  institutionId?: number;
  departmentId?: number;
  userId?: string;
  bookmarkedOnly?: boolean;
  likedOnly?: boolean;
  sortBy?: 'relevance' | 'newest' | 'popular' | 'likes';
  page?: number;
  limit?: number;
}

export interface QuickActionItem {
  id: string;
  title: string;
  icon: string;
  action: 'create' | 'tutor' | 'tech_tutor' | 'saved' | 'downloads' | 'more';
  route?: string;
}

export interface RecommendedCourse {
  id: string;
  title: string;
  levelBadge: string; // e.g. "Beginner", "2nd Year"
  category: string;
  iconName: string;
}

export type CategoryPillFilter = 'All' | 'PDF' | 'Videos' | 'Notes' | 'Books' | 'Past Exams';
