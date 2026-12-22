import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import { normalizeConnectionStatus } from '@/features/profiles/services/profileService';
import { uploadToPresignedUrl } from '@/services/storage/imageUploadService';
import {
  ListPostsFilter,
  Post,
  PostComment,
} from '@/features/post/types';

/**
 * Transforms backend snake_case response into frontend Post model.
 */
function mapBackendPost(item: any): Post {
  const mediaKey = item.media_key || item.mediaKey;
  const mediaUrl = item.media_url || item.mediaUrl || '';
  const thumbnailUrl = item.thumbnail_url || item.thumbnailUrl;
  const externalUrl = item.external_url || item.externalUrl;
  const rawPostType = item.post_type || item.postType || 'other';
  const rawCategory = item.category || 'other';
  const hasMediaSource = Boolean(
    mediaUrl?.trim() || mediaKey?.trim() || thumbnailUrl?.trim() || externalUrl?.trim()
  );

  return {
    id: String(item.id),
    userId: String(item.user_id || item.userId || ''),
    postType: hasMediaSource ? rawPostType : 'other',
    title: item.title || '',
    description: item.description || '',
    subject: item.subject || '',
    category: !hasMediaSource && rawCategory === 'other' ? 'lecture_note' : rawCategory,
    studyLevel: item.study_level || item.studyLevel,
    institutionId: item.institution_id || item.institutionId,
    institutionName: item.institution_name || item.institutionName,
    departmentId: item.department_id || item.departmentId,
    departmentName: item.department_name || item.departmentName,
    mediaKey,
    mediaUrl,
    mediaName: item.media_name || item.mediaName,
    mediaType: item.media_type || item.mediaType,
    mediaSize: item.media_size || item.mediaSize,
    thumbnailKey: item.thumbnail_key || item.thumbnailKey,
    thumbnailUrl,
    pageCount: item.page_count ?? item.pageCount,
    durationSeconds: item.duration_seconds ?? item.durationSeconds,
    externalUrl,
    isPublic: item.is_public ?? item.isPublic ?? true,
    isVerified: item.is_verified ?? item.isVerified ?? false,
    status: item.status || 'published',
    likeCount: Number(item.like_count ?? item.likeCount ?? 0),
    bookmarkCount: Number(item.bookmark_count ?? item.bookmarkCount ?? 0),
    shareCount: Number(item.share_count ?? item.shareCount ?? 0),
    commentCount: Number(item.comment_count ?? item.commentCount ?? 0),
    rating: item.rating !== undefined && item.rating !== null ? Number(item.rating) : undefined,
    reviewCount: Number(item.review_count ?? item.reviewCount ?? 0),
    tags: Array.isArray(item.tags) ? item.tags : [],
    author: {
      id: String(item.author?.id || item.user_id || ''),
      fullName: item.author?.full_name || item.author?.fullName || '',
      username: item.author?.username || '',
      avatarUrl: item.author?.avatar_url || item.author?.avatarUrl,
      departmentName: item.author?.department_name || item.author?.departmentName,
      institutionName: item.author?.institution_name || item.author?.institutionName,
    },
    isLikedByCaller: Boolean(item.is_liked_by_caller ?? item.isLikedByCaller),
    isBookmarkedByMe: Boolean(item.is_bookmarked_by_me ?? item.isBookmarkedByMe),
    isFollowingAuthor: Boolean(item.is_following_author ?? item.isFollowingAuthor),
    connectionStatus: normalizeConnectionStatus(item.connection_status ?? item.connectionStatus),
    createdAt: item.created_at || item.createdAt || new Date().toISOString(),
    updatedAt: item.updated_at || item.updatedAt || new Date().toISOString(),
  };
}

function mapBackendComment(item: any): PostComment {
  return {
    id: String(item.id),
    postId: String(item.post_id || item.postId || ''),
    userId: String(item.user_id || item.userId || ''),
    parentId: item.parent_id || item.parentId,
    content: item.content || '',
    likesCount: Number(item.likes_count ?? item.likesCount ?? 0),
    isLiked: Boolean(item.is_liked ?? item.isLiked),
    author: {
      id: String(item.author?.id || item.user_id || ''),
      fullName: item.author?.full_name || item.author?.fullName || 'Anonymous',
      username: item.author?.username || 'user',
      avatarUrl: item.author?.avatar_url || item.author?.avatarUrl,
      departmentName: item.author?.department_name || item.author?.departmentName,
      institutionName: item.author?.institution_name || item.author?.institutionName,
    },
    createdAt: item.created_at || item.createdAt || new Date().toISOString(),
    updatedAt: item.updated_at || item.updatedAt || new Date().toISOString(),
  };
}

export const postApiService = {
  /**
   * Retrieves posts from backend with search, category filter, sorting and pagination.
   */
  async getPosts(filter: ListPostsFilter = {}): Promise<Post[]> {
    const params: Record<string, string | number | boolean> = {};
    if (filter.query) params.query = filter.query;
    if (filter.postType) params.post_type = filter.postType;
    if (filter.category) params.category = filter.category;
    if (filter.subject) params.subject = filter.subject;
    if (filter.studyLevel) params.study_level = filter.studyLevel;
    if (filter.institutionId) params.institution_id = filter.institutionId;
    if (filter.departmentId) params.department_id = filter.departmentId;
    if (filter.userId) params.user_id = filter.userId;
    if (filter.bookmarkedOnly) params.bookmarked_only = true;
    if (filter.likedOnly) params.liked_only = true;
    if (filter.sortBy) params.sort_by = filter.sortBy;
    if (filter.page) params.page = filter.page;
    if (filter.limit) params.limit = filter.limit;

    const response = await apiClient.get<any>(ENDPOINTS.POSTS.LIST, { params });
    const rawData = response?.data?.data !== undefined ? response.data.data : response?.data;

    if (Array.isArray(rawData)) {
      return rawData.map(mapBackendPost);
    }
    if (rawData === null || rawData === undefined) {
      return [];
    }
    return [];
  },

  /**
   * Fetches single post by ID.
   */
  async getPostById(id: string): Promise<Post | null> {
    const response = await apiClient.get<any>(ENDPOINTS.POSTS.BY_ID(id));
    const raw = response?.data?.data !== undefined ? response.data.data : response?.data;
    if (!raw) {
      return null;
    }
    return mapBackendPost(raw);
  },

  /**
   * Toggles like state on a post.
   */
  async toggleLike(id: string): Promise<{ active: boolean; totalCount: number }> {
    const response = await apiClient.post<any>(ENDPOINTS.POSTS.LIKE(id));
    const data = response?.data?.data || response?.data;
    if (data && typeof data.active === 'boolean') {
      return {
        active: data.active,
        totalCount: Number(data.total_count ?? data.totalCount ?? 0),
      };
    }
    throw new Error('Failed to update post like state');
  },

  /**
   * Toggles bookmark state on a post.
   */
  async toggleBookmark(id: string): Promise<{ active: boolean; totalCount: number }> {
    const response = await apiClient.post<any>(ENDPOINTS.POSTS.BOOKMARK(id));
    const data = response?.data?.data || response?.data;
    if (data && typeof data.active === 'boolean') {
      return {
        active: data.active,
        totalCount: Number(data.total_count ?? data.totalCount ?? 0),
      };
    }
    throw new Error('Failed to update post bookmark state');
  },

  /**
   * Toggles follow / unfollow on a user.
   */
  async toggleFollowUser(userId: string): Promise<{ following: boolean; followersCount?: number }> {
    const response = await apiClient.post<any>(ENDPOINTS.PROFILE.FOLLOW(userId));
    const data = response?.data?.data || response?.data;
    if (data && typeof data.following === 'boolean') {
      return {
        following: data.following,
        followersCount: data.followers_count ?? data.followersCount,
      };
    }
    throw new Error('Failed to update follow status');
  },

  /**
   * Fetches comments for a post.
   */
  async getComments(postId: string, page = 1, limit = 50): Promise<PostComment[]> {
    const response = await apiClient.get<any>(ENDPOINTS.POSTS.COMMENTS(postId), {
      params: { page, limit },
    });
    const raw = response?.data?.data !== undefined ? response.data.data : response?.data;
    if (Array.isArray(raw)) {
      return raw.map(mapBackendComment);
    }
    return [];
  },

  /**
   * Adds a new comment to a post.
   */
  async createComment(
    postId: string,
    content: string,
    _authorUser?: { id: string; fullName: string; username: string; avatarUrl?: string },
    parentId?: string
  ): Promise<PostComment> {
    const isValidUuid = (val?: string | null): boolean =>
      typeof val === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);

    const payload: Record<string, any> = { content: content.trim() };
    if (isValidUuid(parentId)) {
      payload.parent_id = parentId;
    }

    const response = await apiClient.post<any>(ENDPOINTS.POSTS.COMMENTS(postId), payload);
    const raw = response?.data?.data !== undefined ? response.data.data : response?.data;
    if (raw) {
      return mapBackendComment(raw);
    }
    throw new Error('Failed to create comment: invalid server response');
  },

  /**
   * Toggles like state on a comment.
   */
  async toggleCommentLike(commentId: string): Promise<{ active: boolean; totalCount: number }> {
    const response = await apiClient.post<any>(ENDPOINTS.POSTS.COMMENT_LIKE(commentId));
    const data = response?.data?.data || response?.data;
    if (data && typeof data.active === 'boolean') {
      return {
        active: data.active,
        totalCount: Number(data.total_count ?? data.totalCount ?? 0),
      };
    }
    throw new Error('Failed to update comment like state');
  },

  /**
   * Uploads a document/media file to Cloudflare R2 using presigned URL or direct upload.
   */
  async uploadFile(
    fileUri: string,
    fileName: string,
    mimeType: string,
    fileSize?: number
  ): Promise<{ mediaKey: string; publicUrl: string; fileName: string }> {
    let cleanName = (fileName || '').trim();
    let cleanMime = (mimeType || '').toLowerCase().trim();

    if (cleanMime.includes(';')) {
      cleanMime = cleanMime.split(';')[0].trim();
    }

    const lowerUri = (fileUri || '').toLowerCase();
    const lowerName = cleanName.toLowerCase();

    if (!cleanMime || cleanMime === 'image/*' || cleanMime === 'application/octet-stream') {
      if (lowerUri.endsWith('.png') || lowerName.endsWith('.png')) cleanMime = 'image/png';
      else if (lowerUri.endsWith('.webp') || lowerName.endsWith('.webp')) cleanMime = 'image/webp';
      else if (
        lowerUri.endsWith('.heic') ||
        lowerName.endsWith('.heic') ||
        lowerUri.endsWith('.heif') ||
        lowerName.endsWith('.heif')
      ) {
        cleanMime = 'image/heic';
      } else if (lowerUri.endsWith('.pdf') || lowerName.endsWith('.pdf')) cleanMime = 'application/pdf';
      else if (lowerUri.endsWith('.mp4') || lowerName.endsWith('.mp4')) cleanMime = 'video/mp4';
      else cleanMime = 'image/jpeg';
    }

    if (!cleanName) {
      const ext = cleanMime.includes('png')
        ? 'png'
        : cleanMime.includes('pdf')
        ? 'pdf'
        : cleanMime.includes('heic') || cleanMime.includes('heif')
        ? 'heic'
        : cleanMime.includes('mp4')
        ? 'mp4'
        : 'jpg';
      cleanName = `upload_${Date.now()}.${ext}`;
    }

    // 1. Try presigned URL upload to Cloudflare R2
    try {
      const payload: Record<string, any> = {
        file_name: cleanName,
        content_type: cleanMime,
      };
      if (typeof fileSize === 'number' && fileSize > 0) {
        payload.file_size = fileSize;
      }

      const presignRes = await apiClient.post<any>(ENDPOINTS.POSTS.UPLOAD_URL, payload);
      const presignData = presignRes?.data?.data || presignRes?.data;
      if (presignData?.upload_url && presignData?.media_key) {
        await uploadToPresignedUrl(presignData.upload_url, fileUri, cleanMime, cleanName);
        return {
          mediaKey: presignData.media_key,
          publicUrl: presignData.public_url || '',
          fileName: cleanName,
        };
      }
    } catch (err) {
      if (__DEV__) {
        console.warn('[postApiService.uploadFile] Presigned upload failed, trying direct upload:', err);
      }
    }

    // 2. Fallback to direct multipart upload
    const formData = new FormData();
    formData.append('file', {
      uri: fileUri,
      type: cleanMime,
      name: cleanName,
    } as any);

    const directRes = await apiClient.post<any>(ENDPOINTS.POSTS.UPLOAD, formData);
    const directData = directRes?.data?.data || directRes?.data;
    if (directData?.media_key) {
      return {
        mediaKey: directData.media_key,
        publicUrl: directData.public_url || '',
        fileName: cleanName,
      };
    }

    throw new Error('Failed to upload media file. Please try again.');
  },

  /**
   * Creates a new post on the backend.
   */
  async createPost(payload: any): Promise<Post> {
    const response = await apiClient.post<any>(ENDPOINTS.POSTS.LIST, payload);
    const raw = response?.data?.data !== undefined ? response.data.data : response?.data;
    if (raw) {
      return mapBackendPost(raw);
    }
    throw new Error('Failed to publish post: invalid server response');
  },
};
