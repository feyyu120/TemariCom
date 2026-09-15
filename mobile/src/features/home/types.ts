/**
 * Home Feature Types & DTOs
 * Structured for production backend API integration.
 */

export interface QuickAccessStory {
  id: string;
  title: string;
  icon: string;
  isCreate?: boolean;
  hasUnread?: boolean;
  gradientColors?: [string, string];
  route?: string;
}

export type OpportunityType = 'official' | 'scholarship' | 'internship' | 'sponsored';

export interface Opportunity {
  id: string;
  type: OpportunityType;
  badgeLabel: string;
  badgeIcon?: string;
  badgeColor?: string;
  organization: string;
  orgInitials?: string;
  orgLogoBg?: string;
  title: string;
  subtitle?: string;
  description: string;
  deadline?: string;
  footerText?: string;
  actionText: string;
  actionVariant?: 'primary' | 'secondary';
  actionUrl?: string;
}

export interface PostAuthor {
  id: string;
  name: string;
  avatarUrl?: string;
  initials: string;
  avatarBg?: string;
  isVerified: boolean;
  campus: string;
  department: string;
}

export interface CodeSnippet {
  language: string;
  code: string;
}

export interface PostImage {
  id: string;
  url: string;
  aspectRatio?: number;
}

export interface FeedPost {
  id: string;
  author: PostAuthor;
  timestamp: string;
  content: string;
  codeSnippet?: CodeSnippet;
  images?: PostImage[];
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  sharesCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  isReposted?: boolean;
}

export interface HomeFeedData {
  stories: QuickAccessStory[];
  opportunities: Opportunity[];
  posts: FeedPost[];
}