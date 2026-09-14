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
  StoredAccount,
  User,
  VerifyOTPRequest,
} from '../types';

export interface AuthContextValue {
  user: User | null;
  sessionToken: string | null;
  accounts: StoredAccount[];
  activeAccountId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  canAddAccount: boolean;
  lastOtpDetails: SendOTPResponse | null;
  requestRegister: (email: string) => Promise<SendOTPResponse>;
  requestLogin: (identifier: string) => Promise<SendOTPResponse>;
  verifyOTP: (
    identifier: string,
    code: string,
    purpose: AuthPurpose,
    meta?: { email?: string; phone?: string }
  ) => Promise<AuthSessionResponse>;
  switchAccount: (userId: string) => Promise<void>;
  removeAccount: (userId: string) => Promise<void>;
  signOut: () => Promise<any>;
  signOutAll: () => Promise<void>;
  restoreSession: () => Promise<void>;
  updateUser: (updatedUser: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [lastOtpDetails, setLastOtpDetails] = useState<SendOTPResponse | null>(null);

  /**
   * Restores and validates existing session(s) from secure device storage on app launch
   */
  const restoreSession = useCallback(async () => {
    try {
      setIsLoading(true);
      let storedAccounts = await tokenStorage.getAccounts<User>();
      let activeId = await tokenStorage.getActiveAccountId();

      // Legacy migration: If accounts array is empty, check legacy single token/user storage
      if (storedAccounts.length === 0) {
        const legacyToken = await tokenStorage.getSessionToken();
        const legacyUser = await tokenStorage.getUserData<User>();
        if (legacyToken && legacyUser && legacyUser.id) {
          const migratedAccount: StoredAccount = {
            user: legacyUser,
            sessionToken: legacyToken,
            addedAt: Date.now(),
          };
          await tokenStorage.saveAccount(migratedAccount, true);
          storedAccounts = [migratedAccount];
          activeId = legacyUser.id;
        }
      }

      setAccounts(storedAccounts);

      if (storedAccounts.length > 0) {
        // Find active account or default to first account
        const currentActive =
          storedAccounts.find((acc) => acc.user.id === activeId) ||
          storedAccounts[0];

        setActiveAccountId(currentActive.user.id);
        setSessionToken(currentActive.sessionToken);
        setUser(currentActive.user);

        // Ensure active account tokens are synchronized in storage
        await tokenStorage.setSessionToken(currentActive.sessionToken);
        await tokenStorage.setUserData(currentActive.user);
      } else {
        setActiveAccountId(null);
        setSessionToken(null);
        setUser(null);
        setAccounts([]);
      }
    } catch (error) {
      console.warn('[AuthProvider] Failed to restore session:', error);
      setActiveAccountId(null);
      setSessionToken(null);
      setUser(null);
      setAccounts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Global 401 handler: If any API request receives 401 Unauthorized, automatically handle session
    setUnauthorizedHandler(async () => {
      console.warn('[Auth] Received 401 Unauthorized from API. Purging active session.');
      if (user?.id) {
        const { remaining, newActive } = await tokenStorage.removeAccount<User>(user.id);
        setAccounts(remaining);
        if (newActive) {
          setActiveAccountId(newActive.user.id);
          setUser(newActive.user);
          setSessionToken(newActive.sessionToken);
        } else {
          setActiveAccountId(null);
          setUser(null);
          setSessionToken(null);
        }
      } else {
        await tokenStorage.clearAll();
        setActiveAccountId(null);
        setSessionToken(null);
        setUser(null);
        setAccounts([]);
      }
    });

    restoreSession();

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [restoreSession, user?.id]);

  /**
   * Request registration OTP
   */
  const requestRegister = async (email: string): Promise<SendOTPResponse> => {
    const res = await authService.register({ email });
    setLastOtpDetails(res);
    return res;
  };

  /**
   * Request login OTP
   */
  const requestLogin = async (identifier: string): Promise<SendOTPResponse> => {
    const res = await authService.login(identifier);
    setLastOtpDetails(res);
    return res;
  };

  /**
   * Verify 6-digit OTP code and establish/add authenticated session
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

    if (res.session_token && res.user) {
      const newAccount: StoredAccount = {
        user: res.user,
        sessionToken: res.session_token,
        addedAt: Date.now(),
      };

      await tokenStorage.saveAccount(newAccount, true);
      const updatedAccounts = await tokenStorage.getAccounts<User>();

      setAccounts(updatedAccounts);
      setActiveAccountId(res.user.id);
      setSessionToken(res.session_token);
      setUser(res.user);
    }

    return res;
  };

  /**
   * Switch the active account to another connected account
   */
  const switchAccount = async (userId: string) => {
    if (userId === activeAccountId) return;

    const switched = await tokenStorage.switchActiveAccount<User>(userId);
    if (switched) {
      setActiveAccountId(switched.user.id);
      setUser(switched.user);
      setSessionToken(switched.sessionToken);
    }
  };

  /**
   * Remove a specific account from storage
   */
  const removeAccount = async (userId: string) => {
    const { remaining, newActive } = await tokenStorage.removeAccount<User>(userId);
    setAccounts(remaining);
    if (newActive) {
      setActiveAccountId(newActive.user.id);
      setUser(newActive.user);
      setSessionToken(newActive.sessionToken);
    } else {
      setActiveAccountId(null);
      setUser(null);
      setSessionToken(null);
    }
  };

  /**
   * Sign out current active account
   */
  const signOut = async () => {
    const currentUserId = user?.id;
    const currentToken = sessionToken;

    // 1. Revoke active session on server
    if (currentToken) {
      try {
        await authService.logout(currentToken);
      } catch (err) {
        console.warn('[signOut] Server revocation warning:', err);
      }
    }

    // 2. Remove active account from SecureStore multi-account list
    if (currentUserId) {
      const { remaining, newActive } = await tokenStorage.removeAccount<User>(currentUserId);
      setAccounts(remaining);

      if (newActive) {
        // Switch context to remaining account!
        setActiveAccountId(newActive.user.id);
        setUser(newActive.user);
        setSessionToken(newActive.sessionToken);
      } else {
        // No accounts remaining: full clean-up to guest state
        await tokenStorage.clearAll();
        setActiveAccountId(null);
        setUser(null);
        setSessionToken(null);
        setAccounts([]);
      }
    } else {
      await tokenStorage.clearAll();
      setActiveAccountId(null);
      setUser(null);
      setSessionToken(null);
      setAccounts([]);
    }

    setLastOtpDetails(null);
  };

  /**
   * Sign out of all stored accounts completely
   */
  const signOutAll = async () => {
    // Revoke each account on server
    for (const acc of accounts) {
      if (acc.sessionToken) {
        try {
          await authService.logout(acc.sessionToken);
        } catch (_) {}
      }
    }
    await tokenStorage.clearAll();
    setActiveAccountId(null);
    setUser(null);
    setSessionToken(null);
    setAccounts([]);
    setLastOtpDetails(null);
  };

  /**
   * Update active user profile fields and synchronize across stored accounts
   */
  const updateUser = useCallback(async (updatedFields: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return null;
      const merged: User = { ...prev, ...updatedFields };
      tokenStorage.setUserData(merged).catch((e) =>
        console.warn('[AuthProvider] Failed to sync updated user to storage:', e)
      );
      tokenStorage.getAccounts<User>().then((accList) => {
        const found = accList.find((acc) => acc.user.id === merged.id);
        if (found) {
          const updatedAccount: StoredAccount = { ...found, user: merged };
          tokenStorage.saveAccount(updatedAccount, true).then(() => {
            tokenStorage.getAccounts<User>().then(setAccounts).catch(() => {});
          }).catch(() => {});
        }
      });
      return merged;
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      sessionToken,
      accounts,
      activeAccountId,
      isAuthenticated: !!sessionToken && !!user,
      isLoading,
      canAddAccount: accounts.length < 2,
      lastOtpDetails,
      requestRegister,
      requestLogin,
      verifyOTP,
      switchAccount,
      removeAccount,
      signOut,
      signOutAll,
      restoreSession,
      updateUser,
    }),
    [
      user,
      sessionToken,
      accounts,
      activeAccountId,
      isLoading,
      lastOtpDetails,
      restoreSession,
      updateUser,
    ]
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

