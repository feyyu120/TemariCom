import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { setUnauthorizedHandler, tokenStorage } from '@/services/api';
import { queryClient } from '@/services/query/queryClient';
import { profileQueryKeys, profileService } from '@/features/profiles';
import { chatQueryKeys, chatSyncService } from '@/features/chat';
import { authService } from '../services/authService';
import {
  AuthSessionResponse,
  GoogleAuthRequest,
  StoredAccount,
  User,
} from '../types';

export interface AuthContextValue {
  user: User | null;
  sessionToken: string | null;
  accounts: StoredAccount[];
  activeAccountId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  canAddAccount: boolean;
  loginWithGoogle: (params: string | GoogleAuthRequest) => Promise<AuthSessionResponse>;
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
        const currentActive =
          storedAccounts.find((acc) => acc.user.id === activeId) ||
          storedAccounts[0];

        setActiveAccountId(currentActive.user.id);
        setSessionToken(currentActive.sessionToken);
        setUser(currentActive.user);

        await tokenStorage.setSessionToken(currentActive.sessionToken);
        await tokenStorage.setUserData(currentActive.user);
      } else {
        setActiveAccountId(null);
        setSessionToken(null);
        setUser(null);
      }
    } catch (err) {
      console.error('[restoreSession] Failed to restore sessions from SecureStore:', err);
      setActiveAccountId(null);
      setSessionToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  /**
   * Handle unrecoverable 401 Unauthorized responses from API client
   */
  const handleUnauthorized = useCallback(async () => {
    if (!activeAccountId) return;
    console.warn('[AuthContext] 401 received. Active session expired or revoked.');
    const { remaining, newActive } = await tokenStorage.removeAccount<User>(activeAccountId);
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
  }, [activeAccountId]);

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
    return () => setUnauthorizedHandler(null);
  }, [handleUnauthorized]);

  /**
   * Log in or register with Google OpenID Connect ID token
   */
  const loginWithGoogle = async (params: string | GoogleAuthRequest): Promise<AuthSessionResponse> => {
    const res = await authService.loginWithGoogle(params);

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

      // Invalidate previous user's specific profile and chat queries
      queryClient.removeQueries({ queryKey: profileQueryKeys.all });
      queryClient.removeQueries({ queryKey: chatQueryKeys.all });

      // Fetch profile/me for switched account and update query cache
      try {
        const profile = await profileService.getMyProfile();
        if (profile) {
          queryClient.setQueryData(profileQueryKeys.me(), profile);
          if (profile.user) {
            setUser((prev) => (prev ? { ...prev, ...profile.user } : null));
          }
        }
      } catch (err) {
        if (__DEV__) console.warn('[AuthContext] Failed to fetch profile on switch:', err);
      }

      // Pre-warm conversations for the newly switched user
      queryClient.prefetchQuery({
        queryKey: chatQueryKeys.conversations(),
        queryFn: () => chatSyncService.syncConversations(),
        staleTime: 5 * 60 * 1000,
      });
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
    const currentToken = sessionToken;
    const currentUserId = user?.id;

    if (currentToken) {
      try {
        await authService.logout(currentToken);
      } catch (err) {
        console.warn('[signOut] Server revocation warning:', err);
      }
    }

    if (currentUserId) {
      await removeAccount(currentUserId);
    } else {
      if (Platform.OS !== 'web') {
      await GoogleSignin.signOut().catch(() => {});
    }
    await tokenStorage.clearAll();
      setAccounts([]);
      setActiveAccountId(null);
      setUser(null);
      setSessionToken(null);
    }
  };

  /**
   * Sign out and clear all accounts
   */
  const signOutAll = async () => {
    for (const acc of accounts) {
      try {
        await authService.logout(acc.sessionToken);
      } catch (e) {
        // Continue clearing others
      }
    }
    if (Platform.OS !== 'web') {
      await GoogleSignin.signOut().catch(() => {});
    }
    await tokenStorage.clearAll();
    setAccounts([]);
    setActiveAccountId(null);
    setUser(null);
    setSessionToken(null);
  };

  /**
   * Update current user in context and SecureStore
   */
  const updateUser = async (updatedFields: Partial<User>) => {
    if (!user) return;
    const updatedUser = { ...user, ...updatedFields };
    setUser(updatedUser);
    await tokenStorage.setUserData(updatedUser);

    setAccounts((prev) =>
      prev.map((acc) =>
        acc.user.id === user.id ? { ...acc, user: updatedUser } : acc
      )
    );
  };

  const isAuthenticated = useMemo(() => {
    return Boolean(sessionToken && user);
  }, [sessionToken, user]);

  const canAddAccount = useMemo(() => {
    return accounts.length < 5;
  }, [accounts.length]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      sessionToken,
      accounts,
      activeAccountId,
      isAuthenticated,
      isLoading,
      canAddAccount,
      loginWithGoogle,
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
      isAuthenticated,
      isLoading,
      canAddAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
