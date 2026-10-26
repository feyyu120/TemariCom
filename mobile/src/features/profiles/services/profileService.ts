import { Platform } from 'react-native';
import { ENV } from '@/config/env';
import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import { tokenStorage } from '@/services/api/tokenStorage';
import { ApiResponse } from '@/services/api/types';
import { uploadToPresignedUrl } from '@/services/storage/imageUploadService';
import { FullProfileResponse, PresignAvatarResponse, UpdateProfileInput } from '../types';
import { resolveAvatarUrl } from '../utils/avatarUrl';

export const EMPTY_PROFILE: FullProfileResponse = {
  user: {
    id: '',
    username: null,
    email: null,
    phone: null,
    full_name: null,
    avatar_url: null,
    avatar_key: null,
    bio: null,
    is_verified: false,
  },
  student_profile: null,
  social_counts: {
    followers_count: 0,
    following_count: 0,
  },
  is_following: false,
  is_own_profile: true,
};

function normalizeProfile(profile: any): FullProfileResponse {
  if (profile && profile.user) {
    const rawAvatar = profile.user.avatar_url || profile.user.avatar_key;
    if (rawAvatar) {
      const resolved = resolveAvatarUrl(rawAvatar);
      profile.user.avatar_url = resolved;
      profile.user.avatar_key = resolved;
    }
    return profile as FullProfileResponse;
  }
  return EMPTY_PROFILE;
}

class ProfileService {
  /**
   * Fetches the current authenticated user's aggregated full profile from backend
   */
  async getMyProfile(): Promise<FullProfileResponse> {
    try {
      const response = await apiClient.get<ApiResponse<FullProfileResponse>>(
        ENDPOINTS.PROFILE.ME
      );
      const raw = response.data as any;
      const profile = raw?.data ?? raw;
      return normalizeProfile(profile);
    } catch (error) {
      console.warn('[ProfileService.getMyProfile] Error fetching profile:', error);
      return EMPTY_PROFILE;
    }
  }

  /**
   * Partially updates user profile & student academic info in DB
   */
  async updateProfile(data: UpdateProfileInput): Promise<FullProfileResponse> {
    try {
      const response = await apiClient.patch<ApiResponse<FullProfileResponse>>(
        ENDPOINTS.PROFILE.ME,
        data
      );
      const raw = response.data as any;
      const profile = raw?.data ?? raw;
      if (profile && profile.user) {
        return normalizeProfile(profile);
      }
      throw new Error('No profile data returned from server');
    } catch (error) {
      console.error('[ProfileService.updateProfile] Error:', error);
      throw error;
    }
  }

  /**
   * Fetches profile of any user by ID
   */
  async getUserProfile(userId: string): Promise<FullProfileResponse> {
    try {
      const response = await apiClient.get<ApiResponse<FullProfileResponse>>(
        ENDPOINTS.PROFILE.USER(userId)
      );
      const raw = response.data as any;
      const profile = raw?.data ?? raw;
      return normalizeProfile(profile);
    } catch (error) {
      console.warn('[ProfileService.getUserProfile] Error fetching profile:', error);
      return EMPTY_PROFILE;
    }
  }

  /**
   * Permanently deletes user account and all profile data from PostgreSQL
   */
  async deleteAccount(): Promise<boolean> {
    try {
      const response = await apiClient.delete<any>(ENDPOINTS.PROFILE.ME);
      return response.status >= 200 && response.status < 300;
    } catch (error) {
      console.error('[ProfileService.deleteAccount] Error:', error);
      throw error;
    }
  }

  /**
   * Uploads avatar directly to Cloudflare R2 using presigned PUT URL.
   * Uses React Native's XMLHttpRequest with native file descriptor { uri, type, name },
   * completely avoiding Blob / base64 memory overhead and WinterCG FormData incompatibilities.
   */
  async uploadAvatar(
    localUri: string,
    mimeType?: string,
    extension?: string
  ): Promise<{ key: string; public_url: string }> {
    let cleanContentType = mimeType || 'image/jpeg';
    const lower = localUri.toLowerCase();
    if (lower.endsWith('.png')) cleanContentType = 'image/png';
    else if (lower.endsWith('.webp')) cleanContentType = 'image/webp';
    else if (lower.endsWith('.heic') || lower.endsWith('.heif')) cleanContentType = 'image/heic';
    else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) cleanContentType = 'image/jpeg';

    let ext = extension || 'jpg';
    if (cleanContentType.includes('png')) ext = 'png';
    else if (cleanContentType.includes('webp')) ext = 'webp';
    else if (cleanContentType.includes('heic') || cleanContentType.includes('heif')) ext = 'heic';

    const filename = `avatar_${Date.now()}.${ext}`;

    // 1. Get presigned PUT URL from backend
    const presign = await this.getAvatarPresignedUrl(ext, cleanContentType);

    // 2. Stream binary directly to Cloudflare R2 via React Native native XHR
    await this.uploadAvatarToR2(presign.upload_url, localUri, cleanContentType, filename);

    const publicUrl = presign.public_url || resolveAvatarUrl(presign.key) || '';
    return {
      key: presign.key,
      public_url: publicUrl,
    };
  }

  /**
   * Requests a presigned PUT URL from backend for direct Cloudflare R2 upload
   */
  async getAvatarPresignedUrl(
    extension: string,
    contentType: string
  ): Promise<PresignAvatarResponse> {
    const res = await apiClient.post<ApiResponse<PresignAvatarResponse>>(
      ENDPOINTS.PROFILE.AVATAR_PRESIGN,
      {
        extension,
        content_type: contentType,
      }
    );
    const raw = res.data as any;
    const data = raw?.data ?? raw;
    if (!data?.upload_url || !data?.key) {
      throw new Error('Invalid presigned URL response from server');
    }
    return data as PresignAvatarResponse;
  }

  /**
   * Streams local image file to Cloudflare R2 presigned PUT URL via native XMLHttpRequest bridge (or Fetch on web).
   * Completely bypasses Response.blob() and FormDataPart issues in React Native/Expo.
   */
  async uploadAvatarToR2(
    uploadUrl: string,
    localUri: string,
    contentType: string,
    filename: string
  ): Promise<void> {
    return uploadToPresignedUrl(uploadUrl, localUri, contentType, filename);
  }

  /**
   * Complete avatar upload workflow:
   * 1. Obtains presigned PUT URL & uploads binary directly to Cloudflare R2
   * 2. Saves storage key in PostgreSQL
   * 3. Returns updated FullProfileResponse with resolved CDN public URL
   */
  async uploadAndSaveAvatar(
    localUri: string,
    mimeType?: string
  ): Promise<{ profile: FullProfileResponse; key: string; public_url: string }> {
    const uploaded = await this.uploadAvatar(localUri, mimeType);
    const updated = await this.updateProfile({
      avatar_url: uploaded.key,
      avatar_key: uploaded.key,
    });

    const finalUrl = uploaded.public_url || resolveAvatarUrl(uploaded.key) || '';
    if (updated?.user) {
      updated.user.avatar_url = finalUrl;
      updated.user.avatar_key = finalUrl;
    }

    return {
      profile: updated,
      key: uploaded.key,
      public_url: finalUrl,
    };
  }
}

export const profileService = new ProfileService();
export default profileService;
