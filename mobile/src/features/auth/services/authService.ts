import { apiClient } from '@/services/api';
import { ENDPOINTS } from '@/services/api/endpoints';
import {
  AuthSessionResponse,
  GoogleAuthRequest,
  User,
} from '@/features/auth/types';

export interface LogoutResult {
  serverRevoked: boolean;
  error?: string;
}

export const authService = {
  /**
   * Submit Google OAuth authorization code (PKCE) or verified ID token to log in or register
   * POST /api/v1/auth/google
   */
  async loginWithGoogle(params: string | GoogleAuthRequest): Promise<AuthSessionResponse> {
    const payload: GoogleAuthRequest =
      typeof params === 'string'
        ? { id_token: params.trim() }
        : params;

    const response = await apiClient.post<AuthSessionResponse>(ENDPOINTS.AUTH.GOOGLE, payload, {
      requiresAuth: false,
    });

    const data = response.data;
    if (!data || !data.session_token || !data.user) {
      throw new Error('Malformed authentication response from server.');
    }

    return data;
  },

  /**
   * Validate currently active session token (or an explicit token override)
   * GET /api/v1/auth/me
   */
  async getMe(options?: {
    token?: string;
    skipUnauthorizedHandler?: boolean;
    timeoutMs?: number;
  }): Promise<User> {
    const response = await apiClient.get<User>(ENDPOINTS.AUTH.ME, {
      requiresAuth: true,
      headers: options?.token ? { Authorization: `Bearer ${options.token}` } : undefined,
      skipUnauthorizedHandler: options?.skipUnauthorizedHandler,
      timeoutMs: options?.timeoutMs,
    });
    return response.data;
  },

  /**
   * Health check for authentication service
   * GET /api/v1/auth/health
   */
  async checkHealth(): Promise<{ module: string; status: string }> {
    const response = await apiClient.get<{ module: string; status: string }>(ENDPOINTS.AUTH.HEALTH, {
      requiresAuth: false,
    });
    return response.data;
  },

  /**
   * Revoke session on the server
   * POST /api/v1/auth/logout
   */
  async logout(sessionToken?: string): Promise<LogoutResult> {
    try {
      if (sessionToken) {
        await apiClient.post(
          ENDPOINTS.AUTH.LOGOUT,
          { session_token: sessionToken },
          { requiresAuth: false }
        );
      } else {
        await apiClient.post(ENDPOINTS.AUTH.LOGOUT, undefined, {
          requiresAuth: true,
        });
      }
      return { serverRevoked: true };
    } catch (err: any) {
      return {
        serverRevoked: false,
        error: err?.message || 'Server logout revocation failed',
      };
    }
  },
};
