/**
 * Home Feature Types & DTOs
 * Structured for production backend API integration with TikTok-style comments & media attachments.
 */
import type { ImageSourcePropType } from 'react-native';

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

export interface Announcement {
  id: string;
  type?: OpportunityType | string;
  category?: string;
  badgeLabel: string;
  badgeIcon?: string;
  badgeColor?: string;
  organization: string;
  orgInitials?: string;
  orgLogoBg?: string;
  orgLogoUrl?: string | ImageSourcePropType;
  isOfficial?: boolean;
  title: string;
  subtitle?: string;
  description?: string;
  date?: string;
  deadline?: string;
  footerText?: string;
  actionText: string;
  actionVariant?: 'primary' | 'secondary';
  actionUrl?: string;
}

// Backward compatibility alias for components referencing Opportunity
export type Opportunity = Announcement;

export interface PostAuthor {
  id: string;
  name: string;
  username?: string;
  avatarUrl?: string;
  initials: string;
  avatarBg?: string;
  isVerified: boolean;
  isFollowing?: boolean;
  campus?: string;
  department?: string;
  institution?: string;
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

export type PostMediaType = 'photo' | 'video' | 'pdf' | 'file';

export interface PostMediaItem {
  id: string;
  mediaType: PostMediaType;
  mediaKey: string;
  mediaUrl: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  thumbnailUrl?: string;
  aspectRatio?: number;
}

export interface FeedPost {
  id: string;
  author: PostAuthor;
  timestamp: string;
  content: string;
  codeSnippet?: CodeSnippet;
  images?: PostImage[];
  media?: PostMediaItem[];
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  viewsCount?: string | number;
  sharesCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  isReposted?: boolean;
}

export interface HomeFeedData {
  announcements: Announcement[];
  posts: FeedPost[];
  nextCursor?: string;
  hasMore?: boolean;
  opportunities?: Opportunity[];
  stories?: QuickAccessStory[];
}

export interface PostCommentItem {
  id: string;
  postId: string;
  userId: string;
  parentId?: string | null;
  content: string;
  likesCount: number;
  isLiked: boolean;
  createdAt: string;
  author: PostAuthor;
  replyCount?: number;
}

export interface PaginatedCommentsData {
  items: PostCommentItem[];
  nextCursor: string;
  hasMore: boolean;
}
