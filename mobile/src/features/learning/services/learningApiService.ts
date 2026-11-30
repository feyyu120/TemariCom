import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import { normalizeConnectionStatus } from '@/features/profiles/services/profileService';
import { uploadToPresignedUrl } from '@/services/storage/imageUploadService';
import {
  LearningMaterial,
  LearningComment,
  ListLearningMaterialsFilter,
} from '../types';
import { MOCK_LEARNING_MATERIALS } from '../data/mockLearningData';

/**
 * Transforms backend snake_case response into frontend LearningMaterial model.
 */
function mapBackendMaterial(item: any): LearningMaterial {
  const mediaKey = item.media_key || item.mediaKey;
  const mediaUrl = item.media_url || item.mediaUrl || '';
  const thumbnailUrl = item.thumbnail_url || item.thumbnailUrl;
  const externalUrl = item.external_url || item.externalUrl;
  const rawPostType = item.post_type || item.postType || 'other';
  const rawCategory = item.material_category || item.materialCategory || 'other';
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
    materialCategory: !hasMediaSource && rawCategory === 'other' ? 'lecture_note' : rawCategory,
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
    rating: item.rating ? Number(item.rating) : 4.8,
    reviewCount: item.review_count ?? item.reviewCount ?? 12,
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

function mapBackendComment(item: any): LearningComment {
  return {
    id: String(item.id),
    materialId: String(item.material_id || item.materialId || ''),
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

// In-memory state for mock likes and bookmarks (ensures interactive feel offline)
const localLikes = new Set<string>();
const localBookmarks = new Set<string>();
const localFollows = new Set<string>();
const localComments: Record<string, LearningComment[]> = {};

export const learningApiService = {
  /**
   * Retrieves materials with support for search, category filter, sorting and pagination.
   * Gracefully falls back to rich mock data if backend is offline or empty.
   */
  async getMaterials(filter: ListLearningMaterialsFilter = {}): Promise<LearningMaterial[]> {
    try {
      const params: Record<string, any> = {};
      if (filter.query) params.query = filter.query;
      if (filter.postType) params.post_type = filter.postType;
      if (filter.materialCategory) params.material_category = filter.materialCategory;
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

      const response = await apiClient.get<any>(ENDPOINTS.LEARNING.MATERIALS, { params });
      const rawData = response?.data?.data !== undefined ? response.data.data : response?.data;

      if (Array.isArray(rawData)) {
        return rawData.map(mapBackendMaterial);
      }
    } catch {
      // Gracefully fall back to local mock data
    }

    // Client-side filtering over mock data
    let result = [...MOCK_LEARNING_MATERIALS];

    // Apply local likes / bookmarks state
    result = result.map((item) => ({
      ...item,
      isLikedByCaller: localLikes.has(item.id) || item.isLikedByCaller,
      likeCount: item.likeCount + (localLikes.has(item.id) ? 1 : 0),
      isBookmarkedByMe: localBookmarks.has(item.id) || item.isBookmarkedByMe,
      bookmarkCount: item.bookmarkCount + (localBookmarks.has(item.id) ? 1 : 0),
      isFollowingAuthor: localFollows.has(item.author.id) || item.isFollowingAuthor,
    }));

    if (filter.query && filter.query.trim()) {
      const q = filter.query.toLowerCase().trim();
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.description && m.description.toLowerCase().includes(q)) ||
          (m.subject && m.subject.toLowerCase().includes(q)) ||
          m.tags.some((t) => t.toLowerCase().includes(q)) ||
          m.author.fullName.toLowerCase().includes(q)
      );
    }

    if (filter.postType && filter.postType !== 'all') {
      result = result.filter((m) => m.postType === filter.postType);
    }

    if (filter.materialCategory && filter.materialCategory !== 'all') {
      result = result.filter((m) => m.materialCategory === filter.materialCategory);
    }

    if (filter.bookmarkedOnly) {
      result = result.filter((m) => m.isBookmarkedByMe);
    }

    if (filter.userId) {
      result = result.filter((m) => m.userId === filter.userId);
    }

    if (filter.likedOnly) {
      result = result.filter((m) => m.isLikedByCaller);
    }

    if (filter.sortBy === 'popular' || filter.sortBy === 'likes') {
      result.sort((a, b) => b.likeCount - a.likeCount);
    } else if (filter.sortBy === 'newest') {
      result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    return result;
  },

  /**
   * Fetches single material by ID.
   */
  async getMaterialById(id: string): Promise<LearningMaterial | null> {
    try {
      const response = await apiClient.get<any>(ENDPOINTS.LEARNING.MATERIAL_BY_ID(id));
      const raw = response?.data?.data || response?.data;
      if (raw) {
        return mapBackendMaterial(raw);
      }
    } catch {
      // Fallback
    }

    const mock = MOCK_LEARNING_MATERIALS.find((m) => m.id === id);
    if (!mock) return null;

    return {
      ...mock,
      isLikedByCaller: localLikes.has(mock.id) || mock.isLikedByCaller,
      isBookmarkedByMe: localBookmarks.has(mock.id) || mock.isBookmarkedByMe,
      isFollowingAuthor: localFollows.has(mock.author.id) || mock.isFollowingAuthor,
    };
  },

  /**
   * Toggles like state on a material.
   */
  async toggleLike(id: string): Promise<{ active: boolean; totalCount: number }> {
    try {
      const response = await apiClient.post<any>(ENDPOINTS.LEARNING.LIKE(id));
      const data = response?.data?.data || response?.data;
      if (data && typeof data.active === 'boolean') {
        return {
          active: data.active,
          totalCount: Number(data.total_count ?? data.totalCount ?? 0),
        };
      }
    } catch {
      // Offline fallback
    }

    const isCurrentlyLiked = localLikes.has(id);
    if (isCurrentlyLiked) {
      localLikes.delete(id);
    } else {
      localLikes.add(id);
    }

    const item = MOCK_LEARNING_MATERIALS.find((m) => m.id === id);
    const baseCount = item ? item.likeCount : 10;
    return {
      active: !isCurrentlyLiked,
      totalCount: !isCurrentlyLiked ? baseCount + 1 : baseCount,
    };
  },

  /**
   * Toggles bookmark state on a material.
   */
  async toggleBookmark(id: string): Promise<{ active: boolean; totalCount: number }> {
    try {
      const response = await apiClient.post<any>(ENDPOINTS.LEARNING.BOOKMARK(id));
      const data = response?.data?.data || response?.data;
      if (data && typeof data.active === 'boolean') {
        return {
          active: data.active,
          totalCount: Number(data.total_count ?? data.totalCount ?? 0),
        };
      }
    } catch {
      // Offline fallback
    }

    const isCurrentlyBookmarked = localBookmarks.has(id);
    if (isCurrentlyBookmarked) {
      localBookmarks.delete(id);
    } else {
      localBookmarks.add(id);
    }

    const item = MOCK_LEARNING_MATERIALS.find((m) => m.id === id);
    const baseCount = item ? item.bookmarkCount : 5;
    return {
      active: !isCurrentlyBookmarked,
      totalCount: !isCurrentlyBookmarked ? baseCount + 1 : baseCount,
    };
  },

  /**
   * Toggles follow / unfollow on a user.
   */
  async toggleFollowUser(userId: string): Promise<{ following: boolean; followersCount?: number }> {
    try {
      const response = await apiClient.post<any>(ENDPOINTS.PROFILE.FOLLOW(userId));
      const data = response?.data?.data || response?.data;
      if (data && typeof data.following === 'boolean') {
        if (data.following) {
          localFollows.add(userId);
        } else {
          localFollows.delete(userId);
        }
        return {
          following: data.following,
          followersCount: data.followers_count ?? data.followersCount,
        };
      }
    } catch {
      // Offline fallback
    }

    const isFollowing = localFollows.has(userId);
    if (isFollowing) {
      localFollows.delete(userId);
    } else {
      localFollows.add(userId);
    }
    return { following: !isFollowing };
  },

  /**
   * Fetches comments for a learning material.
   */
  async getComments(materialId: string, page = 1, limit = 50): Promise<LearningComment[]> {
    try {
      const response = await apiClient.get<any>(ENDPOINTS.LEARNING.COMMENTS(materialId), {
        params: { page, limit },
      });
      const raw = response?.data?.data !== undefined ? response.data.data : response?.data;
      if (Array.isArray(raw)) {
        return raw.map(mapBackendComment);
      }
    } catch (err) {
      console.warn('[learningApiService.getComments] Failed to fetch comments:', err);
    }

    return localComments[materialId] || [];
  },

  /**
   * Adds a new comment to a learning material.
   */
  async createComment(
    materialId: string,
    content: string,
    authorUser?: { id: string; fullName: string; username: string; avatarUrl?: string },
    parentId?: string
  ): Promise<LearningComment> {
    const isValidUuid = (val?: string | null): boolean =>
      typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);

    const payload: Record<string, any> = { content: content.trim() };
    if (isValidUuid(parentId)) {
      payload.parent_id = parentId;
    }

    try {
      const response = await apiClient.post<any>(ENDPOINTS.LEARNING.COMMENTS(materialId), payload);
      const raw = response?.data?.data !== undefined ? response.data.data : response?.data;
      if (raw) {
        return mapBackendComment(raw);
      }
    } catch (err) {
      console.warn('[learningApiService.createComment] API call failed:', err);
      throw err;
    }

    throw new Error('Failed to create comment: invalid server response');
  },

  /**
   * Toggles like state on a comment.
   */
  async toggleCommentLike(commentId: string): Promise<{ active: boolean; totalCount: number }> {
    try {
      const response = await apiClient.post<any>(ENDPOINTS.LEARNING.COMMENT_LIKE(commentId));
      const data = response?.data?.data || response?.data;
      if (data && typeof data.active === 'boolean') {
        return {
          active: data.active,
          totalCount: Number(data.total_count ?? data.totalCount ?? 0),
        };
      }
    } catch {
      // Offline fallback
    }

    return { active: true, totalCount: 1 };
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
    // 1. Sanitize file name & MIME type
    let cleanName = (fileName || '').trim();
    let cleanMime = (mimeType || '').toLowerCase().trim();

    if (cleanMime.includes(';')) {
      cleanMime = cleanMime.split(';')[0].trim();
    }

    const lowerUri = (fileUri || '').toLowerCase();
    const lowerName = cleanName.toLowerCase();

    // Infer MIME if generic
    if (!cleanMime || cleanMime === 'image/*' || cleanMime === 'application/octet-stream') {
      if (lowerUri.endsWith('.png') || lowerName.endsWith('.png')) cleanMime = 'image/png';
      else if (lowerUri.endsWith('.webp') || lowerName.endsWith('.webp')) cleanMime = 'image/webp';
      else if (lowerUri.endsWith('.heic') || lowerName.endsWith('.heic') || lowerUri.endsWith('.heif') || lowerName.endsWith('.heif')) cleanMime = 'image/heic';
      else if (lowerUri.endsWith('.pdf') || lowerName.endsWith('.pdf')) cleanMime = 'application/pdf';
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

    // 2. Try presigned URL upload to Cloudflare R2
    try {
      const payload: Record<string, any> = {
        file_name: cleanName,
        content_type: cleanMime,
      };
      if (typeof fileSize === 'number' && fileSize > 0) {
        payload.file_size = fileSize;
      }

      const presignRes = await apiClient.post<any>(ENDPOINTS.LEARNING.UPLOAD_URL, payload);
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
      console.warn('[learningApiService.uploadFile] Presigned upload failed, trying direct upload:', err);
    }

    // 3. Fallback to direct multipart upload
    try {
      const formData = new FormData();
      formData.append('file', {
        uri: fileUri,
        type: cleanMime,
        name: cleanName,
      } as any);

      const directRes = await apiClient.post<any>(ENDPOINTS.LEARNING.UPLOAD, formData);
      const directData = directRes?.data?.data || directRes?.data;
      if (directData?.media_key) {
        return {
          mediaKey: directData.media_key,
          publicUrl: directData.public_url || '',
          fileName: cleanName,
        };
      }
    } catch (err) {
      console.warn('[learningApiService.uploadFile] Direct upload failed:', err);
    }

    const mockKey = `learning/offline/${Date.now()}_${cleanName}`;
    return {
      mediaKey: mockKey,
      publicUrl: fileUri,
      fileName: cleanName,
    };
  },

  /**
   * Creates a new learning material post.
   */
  async createMaterial(payload: any): Promise<LearningMaterial> {
    try {
      const response = await apiClient.post<any>(ENDPOINTS.LEARNING.MATERIALS, payload);
      const raw = response?.data?.data || response?.data;
      if (raw) {
        return mapBackendMaterial(raw);
      }
    } catch {
      // Offline fallback
    }

    const fallbackMediaUrl = payload.media_url || payload.mediaUrl || '';
    const hasFallbackMedia = Boolean(
      fallbackMediaUrl || payload.media_key || payload.external_url || payload.externalUrl
    );
    const newMaterial: LearningMaterial = {
      id: 'local_' + Date.now(),
      userId: 'current_user',
      postType: hasFallbackMedia ? payload.post_type || payload.postType || 'other' : 'other',
      title: payload.title,
      description: payload.description,
      subject: payload.subject,
      materialCategory: payload.material_category || payload.materialCategory || 'lecture_note',
      studyLevel: payload.study_level || payload.studyLevel,
      institutionName: 'ASTU',
      departmentName: 'Computer Science',
      mediaUrl: fallbackMediaUrl,
      mediaName: payload.media_name || payload.mediaName,
      isPublic: true,
      isVerified: false,
      status: 'published',
      likeCount: 0,
      bookmarkCount: 0,
      shareCount: 0,
      commentCount: 0,
      rating: 5.0,
      reviewCount: 0,
      tags: payload.tags || [],
      author: {
        id: 'me',
        fullName: '',
        username: 'you',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    MOCK_LEARNING_MATERIALS.unshift(newMaterial);
    return newMaterial;
  },
};
