import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { setUnauthorizedHandler, tokenStorage } from '@/services/api';
import { authService } from '../services/authService';
import {
  AuthPurpose,
  AuthSessionResponse,
  SendOTPResponse,
  User,
  VerifyOTPRequest,
} from '../types';

export interface AuthContextValue {
  user: User | null;
  sessionToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  lastOtpDetails: SendOTPResponse | null;
  requestRegister: (email?: string, phone?: string) => Promise<SendOTPResponse>;
  requestLogin: (identifier: string) => Promise<SendOTPResponse>;
  verifyOTP: (
    identifier: string,
    code: string,
    purpose: AuthPurpose,
    meta?: { email?: string; phone?: string }
  ) => Promise<AuthSessionResponse>;
  signOut: () => Promise<any>;
  restoreSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [lastOtpDetails, setLastOtpDetails] = useState<SendOTPResponse | null>(null);

  /**
   * Restores and validates existing session from secure device storage on app launch
   */
  const restoreSession = useCallback(async () => {
    try {
      setIsLoading(true);
      const token = await tokenStorage.getSessionToken();
      const cachedUser = await tokenStorage.getUserData<User>();

      if (token && cachedUser) {
        // Optimistically set to prevent visual flicker
        setSessionToken(token);
        setUser(cachedUser);

        // Validate session against server (detects revoked/expired sessions)
        try {
          const freshUser = await authService.getMe();
          setUser(freshUser);
          await tokenStorage.setUserData(freshUser);
        } catch (validationError: any) {
          // If server returned 401 (session revoked or expired), immediately purge local credentials
          if (validationError?.status === 401) {
            console.warn('[AuthProvider] Cached session has expired or was revoked. Purging auth state.');
            await tokenStorage.clearAll();
            setSessionToken(null);
            setUser(null);
          } else {
            // Transient network error or offline mode: preserve local cached session for offline access
            console.info('[AuthProvider] Network offline or unreachable; preserving cached session.');
          }
        }
      } else {
        setSessionToken(null);
        setUser(null);
      }
    } catch (error) {
      console.warn('[AuthProvider] Failed to restore session:', error);
      setSessionToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Global 401 handler: If any API request receives 401 Unauthorized, automatically clear auth state
    setUnauthorizedHandler(async () => {
      console.warn('[Auth] Received 401 Unauthorized from API. Purging session.');
      await tokenStorage.clearAll();
      setSessionToken(null);
      setUser(null);
    });

    restoreSession();

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [restoreSession]);

  /**
   * Request registration OTP
   */
  const requestRegister = async (email?: string, phone?: string): Promise<SendOTPResponse> => {
    const res = await authService.register({ email, phone });
    setLastOtpDetails(res);
    return res;
  };

  /**
   * Request login OTP (checks active sessions for in-app approval vs email)
   */
  const requestLogin = async (identifier: string): Promise<SendOTPResponse> => {
    const res = await authService.login(identifier);
    setLastOtpDetails(res);
    return res;
  };

  /**
   * Verify 6-digit OTP code and establish authenticated session
   */
  const verifyOTP = async (
    identifier: string,
    code: string,
    purpose: AuthPurpose,
    meta?: { email?: string; phone?: string }
  ): Promise<AuthSessionResponse> => {
    const req: VerifyOTPRequest = {
      identifier,
      code,
      purpose,
      email: meta?.email,
      phone: meta?.phone,
    };
    const res = await authService.verifyOTP(req);

    if (res.session_token) {
      setSessionToken(res.session_token);
      setUser(res.user);
    }

    return res;
  };

  /**
   * Sign out and clear stored tokens
   */
  const signOut = async () => {
    const result = await authService.logout();
    setSessionToken(null);
    setUser(null);
    setLastOtpDetails(null);
    if (!result.serverRevoked && __DEV__) {
      console.warn('[AuthContext] Local session cleared, but remote revocation failed:', result.error);
    }
    return result;
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      sessionToken,
      isAuthenticated: !!sessionToken && !!user,
      isLoading,
      lastOtpDetails,
      requestRegister,
      requestLogin,
      verifyOTP,
      signOut,
      restoreSession,
    }),
    [user, sessionToken, isLoading, lastOtpDetails, restoreSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Hook to access Auth state & methods anywhere in the app
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

