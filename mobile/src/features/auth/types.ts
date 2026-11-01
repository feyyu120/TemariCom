/**
 * Authentication Module Types & DTOs
 * Perfectly mirrors TemariCom Go Backend DTOs
 */

export interface User {
  id: string;
  google_id?: string | null;
  email?: string | null;
  phone?: string | null;
  username?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  is_verified?: boolean;
  account_status: string;
  roles: string[];
  last_login_at?: string | null;
  last_login_ip?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  device_name?: string | null;
  device_type?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  last_used_at: string;
  created_at: string;
  is_current?: boolean;
}

export interface GoogleAuthRequest {
  code?: string;
  code_verifier?: string;
  redirect_uri?: string;
  id_token?: string;
}

export interface AuthSessionResponse {
  session_token: string;
  requires_two_step?: boolean;
  user: User;
  session?: Session;
}

export interface MessageResponse {
  success: boolean;
  message: string;
}

export interface StoredAccount {
  user: User;
  sessionToken: string;
  addedAt: number;
}
