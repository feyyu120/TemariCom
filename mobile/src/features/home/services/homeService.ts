import {
  Announcement,
  FeedPost,
  HomeFeedData,
  PaginatedCommentsData,
  PostCommentItem,
} from '../types';
import { learningApiService } from '@/features/learning/services/learningApiService';
import { LearningComment } from '@/features/learning/types';

export const MOCK_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-1',
    badgeLabel: 'Official',
    organization: 'Ministry of Education',
    orgInitials: 'MoE',
    orgLogoUrl:
      'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=100&auto=format&fit=crop&q=80',
    orgLogoBg: '#1D2B53',
    title: 'National University Exit Exam Schedule 2025',
    subtitle:
      'Official guidelines and schedule for the upcoming national university exit examination...',
    description:
      'Official guidelines and schedule for the upcoming national university exit examination for graduating students across all Ethiopian universities.',
    date: 'Oct 28, 2025',
    deadline: 'Registration closes in 3 days',
    isOfficial: true,
    actionText: 'View Guidelines',
    actionVariant: 'primary',
  },
  {
    id: 'ann-2',
    badgeLabel: 'Scholarship',
    organization: 'Ethio Telecom STEM Grants',
    orgInitials: 'ET',
    orgLogoUrl:
      'https://images.unsplash.com/photo-1573164713988-8665fc963095?w=100&auto=format&fit=crop&q=80',
    orgLogoBg: '#059669',
    title: 'Ethio Telecom STEM Scholarship 2025',
    subtitle:
      'Annual technology and engineering educational grant for outstanding university students across Ethiopia...',
    description:
      'Annual technology and engineering educational grant for outstanding university students across Ethiopia...',
    date: 'May 31, 2025',
    deadline: 'Deadline: May 31, 2025',
    isOfficial: true,
    actionText: 'View Details',
    actionVariant: 'secondary',
  },
];

export const MOCK_POSTS: FeedPost[] = [
  {
    id: 'post-1',
    author: {
      id: 'author-tikivah',
      name: 'TikivahUniversity',
      username: 'TikivahUniversity',
      avatarUrl:
        'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?w=150&auto=format&fit=crop&q=80',
      initials: 'TU',
      avatarBg: '#0F172A',
      isVerified: true,
      isFollowing: false,
      campus: 'AAU Main Campus',
      institution: 'Addis Ababa University',
    },
    timestamp: '2h ago',
    content:
      'Registration for the 2025 semester is officially open! Make sure to verify your course slips before the end of this week. #CampusUpdate #AAU #Registration',
    images: [
      {
        id: 'img-1a',
        url: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=800&auto=format&fit=crop&q=80',
      },
      {
        id: 'img-1b',
        url: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=800&auto=format&fit=crop&q=80',
      },
    ],
    likesCount: 1420,
    commentsCount: 38,
    repostsCount: 120,
    viewsCount: '4.8K',
    sharesCount: 19,
    isLiked: false,
    isBookmarked: false,
    isReposted: false,
  },
];

export const MOCK_COMMENTS: Record<string, PostCommentItem[]> = {};

const localCommentStore: Record<string, PostCommentItem[]> = {};

function mapLearningCommentToPostComment(c: LearningComment): PostCommentItem {
  const name = c.author?.fullName || (c.author?.username ? `@${c.author.username}` : 'Student');
  return {
    id: c.id,
    postId: c.materialId,
    userId: c.userId,
    parentId: c.parentId || null,
    content: c.content,
    likesCount: c.likesCount || 0,
    isLiked: Boolean(c.isLiked),
    createdAt: c.createdAt ? new Date(c.createdAt).toLocaleDateString() : 'Just now',
    author: {
      id: c.author?.id || c.userId,
      name,
      username: c.author?.username || '',
      avatarUrl: c.author?.avatarUrl,
      initials: name.replace(/^@/, '').charAt(0).toUpperCase() || 'U',
      isVerified: false,
    },
  };
}

export const homeService = {
  async fetchHomeFeed(cursor?: string, limit: number = 15, query?: string): Promise<HomeFeedData> {
    return {
      announcements: MOCK_ANNOUNCEMENTS,
      opportunities: MOCK_ANNOUNCEMENTS,
      posts: MOCK_POSTS,
      hasMore: false,
      stories: [],
    };
  },

  async toggleLikePost(postId: string, currentLiked: boolean): Promise<{ isLiked: boolean; newCountDelta: number }> {
    return {
      isLiked: !currentLiked,
      newCountDelta: currentLiked ? -1 : 1,
    };
  },

  async toggleBookmarkPost(postId: string, currentBookmarked: boolean): Promise<{ isBookmarked: boolean }> {
    return { isBookmarked: !currentBookmarked };
  },

  async toggleRepostPost(postId: string, currentReposted: boolean): Promise<{ isReposted: boolean; newCountDelta: number }> {
    return {
      isReposted: !currentReposted,
      newCountDelta: currentReposted ? -1 : 1,
    };
  },

  async recordView(postId: string): Promise<void> {},

  async sharePost(postId: string): Promise<{ success: boolean }> {
    return { success: true };
  },

  async fetchComments(postId: string, cursor?: string, limit: number = 50): Promise<PaginatedCommentsData> {
    try {
      const comments = await learningApiService.getComments(postId, 1, limit);
      if (Array.isArray(comments)) {
        return {
          items: comments.map(mapLearningCommentToPostComment),
          nextCursor: '',
          hasMore: false,
        };
      }
    } catch (e) {
      console.warn('[homeService.fetchComments] Fallback:', e);
    }

    const list = localCommentStore[postId] || [];
    return {
      items: list,
      nextCursor: '',
      hasMore: false,
    };
  },

  async createComment(
    postId: string,
    content: string,
    parentId?: string,
    authorUser?: { id: string; fullName: string; username: string; avatarUrl?: string }
  ): Promise<PostCommentItem> {
    const c = await learningApiService.createComment(postId, content, authorUser, parentId);
    return mapLearningCommentToPostComment(c);
  },

  async toggleCommentLike(commentId: string, currentLiked: boolean): Promise<{ isLiked: boolean; newCountDelta: number }> {
    try {
      const res = await learningApiService.toggleCommentLike(commentId);
      return {
        isLiked: res.active,
        newCountDelta: res.active ? 1 : -1,
      };
    } catch {
      return {
        isLiked: !currentLiked,
        newCountDelta: currentLiked ? -1 : 1,
      };
    }
  },

  async deleteComment(commentId: string): Promise<boolean> {
    return true;
  },

  async createPost(content: string, imageUri?: string | null): Promise<FeedPost> {
    const fallbackPost: FeedPost = {
      id: `local-post-${Date.now()}`,
      author: {
        id: 'me',
        name: 'You',
        username: 'you',
        initials: 'ME',
        isVerified: false,
      },
      timestamp: 'Just now',
      content: content.trim(),
      images: imageUri ? [{ id: 'local-img', url: imageUri }] : undefined,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      viewsCount: 0,
      sharesCount: 0,
      isLiked: false,
      isBookmarked: false,
      isReposted: false,
    };
    return fallbackPost;
  },
};

export default homeService;
