import { Platform } from 'react-native';
import { ENV } from '@/config/env';
import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import { tokenStorage } from '@/services/api/tokenStorage';
import { ApiResponse } from '@/services/api/types';
import { FullProfileResponse, PresignAvatarResponse, UpdateProfileInput } from '../types';

export const EMPTY_PROFILE: FullProfileResponse = {
  user: {
    id: '',
    username: null,
    email: null,
    phone: null,
    full_name: null,
    avatar_url: null,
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
      if (profile && profile.user) {
        return profile as FullProfileResponse;
      }
      return EMPTY_PROFILE;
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
        return profile as FullProfileResponse;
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
      if (profile && profile.user) {
        return profile as FullProfileResponse;
      }
      return EMPTY_PROFILE;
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
   * Uploads avatar directly from React Native using multipart/form-data.
   * This is the native, reliable React Native pattern that avoids S3/R2 direct PUT 403 header mismatches.
   * Automatically falls back to presigned PUT if multipart fails.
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

    const cleanUri = Platform.OS === 'ios' ? localUri.replace('file://', '') : localUri;
    const filename = `avatar_${Date.now()}.${ext}`;

    // 1. Try direct multipart upload (most reliable for React Native)
    try {
      const token = await tokenStorage.getSessionToken();
      const formData = new FormData();
      formData.append('avatar', {
        uri: cleanUri,
        name: filename,
        type: cleanContentType,
      } as any);

      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const cleanBaseUrl = ENV.API_BASE_URL.replace(/\/+$/, '');
      const res = await fetch(`${cleanBaseUrl}${ENDPOINTS.PROFILE.AVATAR_UPLOAD}`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          return {
            key: json.data.key,
            public_url: json.data.public_url || json.data.url,
          };
        }
      }
    } catch (multipartErr) {
      console.warn('[ProfileService.uploadAvatar] Multipart upload failed, trying presigned fallback:', multipartErr);
    }

    // 2. Fallback to presigned URL
    const presign = await this.getAvatarPresignedUrl(ext, cleanContentType);
    await this.uploadAvatarToR2(presign.upload_url, localUri, cleanContentType);
    return {
      key: presign.key,
      public_url: presign.public_url,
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
   * Uploads binary image data directly to Cloudflare R2 via presigned PUT URL
   */
  async uploadAvatarToR2(
    uploadUrl: string,
    localUri: string,
    contentType: string
  ): Promise<void> {
    const fileRes = await fetch(localUri);
    const blob = await fileRes.blob();

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      body: blob,
    });

    if (!uploadRes.ok) {
      throw new Error(`Failed to upload avatar to storage (${uploadRes.status})`);
    }
  }

  /**
   * Complete avatar upload workflow:
   * 1. Detects image format & uploads via direct multipart (or presigned fallback)
   * 2. Saves storage key in PostgreSQL
   * 3. Returns updated FullProfileResponse with resolved CDN public URL
   */
  async uploadAndSaveAvatar(
    localUri: string,
    mimeType?: string
  ): Promise<{ profile: FullProfileResponse; key: string; public_url: string }> {
    const uploaded = await this.uploadAvatar(localUri, mimeType);
    const updated = await this.updateProfile({ avatar_url: uploaded.key });

    return {
      profile: updated,
      key: uploaded.key,
      public_url: uploaded.public_url,
    };
  }
}

export const profileService = new ProfileService();
export default profileService;
