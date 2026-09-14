import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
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
      console.warn('[ProfileService.getUserProfile] Error:', error);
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
   * 1. Detects image format & requests presigned PUT URL
   * 2. Uploads binary directly to Cloudflare R2
   * 3. Saves presigned storage key in PostgreSQL
   * 4. Returns updated FullProfileResponse with resolved CDN public URL
   */
  async uploadAndSaveAvatar(
    localUri: string,
    mimeType?: string
  ): Promise<{ profile: FullProfileResponse; key: string; public_url: string }> {
    // 1. Infer MIME type and extension
    let contentType = mimeType || 'image/jpeg';
    const lower = localUri.toLowerCase();
    if (lower.endsWith('.png')) contentType = 'image/png';
    else if (lower.endsWith('.webp')) contentType = 'image/webp';
    else if (lower.endsWith('.heic') || lower.endsWith('.heif')) contentType = 'image/heic';
    else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) contentType = 'image/jpeg';

    let extension = 'jpg';
    if (contentType.includes('png')) extension = 'png';
    else if (contentType.includes('webp')) extension = 'webp';
    else if (contentType.includes('heic') || contentType.includes('heif')) extension = 'heic';

    // 2. Obtain presigned PUT URL
    const presign = await this.getAvatarPresignedUrl(extension, contentType);

    // 3. Upload directly to Cloudflare R2
    await this.uploadAvatarToR2(presign.upload_url, localUri, contentType);

    // 4. Save key in PostgreSQL (backend stores key, returns resolved CDN URL)
    const updated = await this.updateProfile({ avatar_url: presign.key });

    return {
      profile: updated,
      key: presign.key,
      public_url: presign.public_url,
    };
  }
}

export const profileService = new ProfileService();
export default profileService;
