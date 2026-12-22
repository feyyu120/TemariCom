import {
  Announcement,
  HomeFeedData,
  PaginatedCommentsData,
  PostCommentItem,
} from '@/features/home/types';
import { postApiService } from '@/features/post/services/postApiService';
import { PostComment } from '@/features/post/types';

const astuLogo = require('@assets/images/astu-logo.jpg');

export const MOCK_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-1',
    badgeLabel: 'Official',
    organization: 'ASTU official',
    orgInitials: 'ASTU',
    orgLogoUrl: astuLogo,
    orgLogoBg: '#1D2B53',
    title: 'For All Fifth Year Students',
    subtitle:
      'Fifth year students are requested to bring their ID and transcript to Borati Hall...',
    description:
      'Fifth year students are requested to bring their ID and transcript to Borati Hall.',
    date: 'Oct 28, 2025',
    deadline: 'Registration closes in 3 days',
    isOfficial: true,
    actionText: 'View Guidelines',
    actionVariant: 'primary',
  },
];

function mapFeedCommentToPostComment(c: PostComment): PostCommentItem {
  const name = c.author?.fullName || (c.author?.username ? `@${c.author.username}` : 'Student');
  return {
    id: c.id,
    postId: c.postId,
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
  async fetchHomeFeed(): Promise<HomeFeedData> {
    return {
      announcements: MOCK_ANNOUNCEMENTS,
      opportunities: MOCK_ANNOUNCEMENTS,
      posts: [],
      hasMore: false,
      stories: [],
    };
  },

  async fetchComments(postId: string, _cursor?: string, limit: number = 50): Promise<PaginatedCommentsData> {
    const comments = await postApiService.getComments(postId, 1, limit);
    return {
      items: comments.map(mapFeedCommentToPostComment),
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
    const c = await postApiService.createComment(postId, content, authorUser, parentId);
    return mapFeedCommentToPostComment(c);
  },

  async toggleCommentLike(commentId: string): Promise<{ isLiked: boolean; newCountDelta: number }> {
    const res = await postApiService.toggleCommentLike(commentId);
    return {
      isLiked: res.active,
      newCountDelta: res.active ? 1 : -1,
    };
  },
};

export default homeService;
