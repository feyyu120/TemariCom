import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { setUnauthorizedHandler, tokenStorage } from '@/services/api';
import { queryClient } from '@/services/query/queryClient';
import { profileQueryKeys, profileService } from '@/features/profiles';
import { chatQueryKeys, chatSyncService } from '@/features/chat';
import { chatWebSocketService } from '@/features/chat/services/chatWebSocketService';
import { tutorQueryKeys } from '@/features/tutor/hooks/useTutor';
import { lostFoundQueryKeys } from '@/features/lostfound/hooks/useLostFoundQuery';
import { postQueryKeys } from '@/features/post/hooks/usePosts';
import { unregisterCurrentPushToken } from '@/features/notification/services/pushNotificationService';
import { authService } from '@/features/auth/services/authService';
import {
  AuthSessionResponse,
  GoogleAuthRequest,
  StoredAccount,
  User,
} from '@/features/auth/types';

const MAX_ACCOUNTS = 5;
const SESSION_VALIDATION_TIMEOUT_MS = 8_000;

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
  signOut: () => Promise<void>;
  signOutAll: () => Promise<void>;
  restoreSession: () => Promise<void>;
  updateUser: (updatedUser: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export interface AuthProviderProps {
  children: React.ReactNode;
}

function isUserScopedPostQuery(queryKey: readonly unknown[]): boolean {
  const third = queryKey[2];
  if (third === 'saved' || third === 'my_posts') {
    return true;
  }
  if (third && typeof third === 'object') {
    const filter = third as {
      userId?: string;
      bookmarkedOnly?: boolean;
      likedOnly?: boolean;
    };
    return (
      (Boolean(filter.userId) && filter.userId !== 'all') ||
      Boolean(filter.bookmarkedOnly) ||
      Boolean(filter.likedOnly)
    );
  }
  return false;
}

function clearUserScopedCaches(): void {
  chatWebSocketService.disconnect();
  queryClient.removeQueries({ queryKey: profileQueryKeys.all });
  queryClient.removeQueries({ queryKey: chatQueryKeys.all });
  queryClient.removeQueries({ queryKey: tutorQueryKeys.myProfile() });
  queryClient.removeQueries({ queryKey: ['tutor', 'my-requests'] });
  queryClient.removeQueries({ queryKey: lostFoundQueryKeys.saved() });
  queryClient.removeQueries({
    queryKey: postQueryKeys.lists(),
    predicate: (query) => isUserScopedPostQuery(query.queryKey),
  });
}

function invalidatePublicPostFeed(): void {
  queryClient.invalidateQueries({
    queryKey: postQueryKeys.lists(),
    predicate: (query) => !isUserScopedPostQuery(query.queryKey),
  });
}

async function signOutGoogleSdk(): Promise<void> {
  if (Platform.OS !== 'web') {
    await GoogleSignin.signOut().catch(() => {});
  }
}

function isInvalidAccountStatus(status?: string | null): boolean {
  if (!status) return false;
  const normalized = status.trim().toLowerCase();
  return normalized === 'suspended' || normalized === 'banned' || normalized === 'deleted';
}

async function resolveRestoredSessionState(
  shouldAbort: () => boolean
): Promise<{
  accounts: StoredAccount[];
  activeAccount: StoredAccount | null;
  shouldClearCaches: boolean;
} | null> {
  try {
    if (Platform.OS === 'web' && !__DEV__) {
      return { accounts: [], activeAccount: null, shouldClearCaches: false };
    }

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

    if (shouldAbort()) return null;

    if (storedAccounts.length === 0) {
      return { accounts: [], activeAccount: null, shouldClearCaches: false };
    }

    const initialActive =
      storedAccounts.find((acc) => acc.user.id === activeId) || storedAccounts[0];
    const candidates = [
      initialActive,
      ...storedAccounts.filter((acc) => acc.user.id !== initialActive.user.id),
    ];

    let resolvedAccount: StoredAccount | null = null;
    let removedAny = false;

    for (const candidate of candidates) {
      if (shouldAbort()) return null;
      try {
        const freshUser = await authService.getMe({
          token: candidate.sessionToken,
          skipUnauthorizedHandler: true,
          timeoutMs: SESSION_VALIDATION_TIMEOUT_MS,
        });

        if (shouldAbort()) return null;

        if (!freshUser || !freshUser.id || isInvalidAccountStatus(freshUser.account_status)) {
          await tokenStorage.removeAccount<User>(candidate.user.id);
          removedAny = true;
          continue;
        }

        const mergedUser: User = { ...candidate.user, ...freshUser };
        const reconciledAccount: StoredAccount = {
          ...candidate,
          user: mergedUser,
        };
        await tokenStorage.saveAccount<User>(reconciledAccount, true);
        resolvedAccount = reconciledAccount;
        break;
      } catch (err: any) {
        if (shouldAbort()) return null;

        const status = typeof err?.status === 'number' ? err.status : 0;
        if (status === 401 || status === 403) {
          await tokenStorage.removeAccount<User>(candidate.user.id);
          removedAny = true;
          continue;
        }

        // Network error, timeout, or transient 5xx: preserve cached session offline
        await tokenStorage.switchActiveAccount<User>(candidate.user.id);
        resolvedAccount = candidate;
        break;
      }
    }

    if (shouldAbort()) return null;

    const latestAccounts = await tokenStorage.getAccounts<User>();
    if (shouldAbort()) return null;

    if (resolvedAccount) {
      return {
        accounts: latestAccounts,
        activeAccount: resolvedAccount,
        shouldClearCaches: removedAny,
      };
    }

    await signOutGoogleSdk();
    return {
      accounts: [],
      activeAccount: null,
      shouldClearCaches: true,
    };
  } catch (err) {
    if (__DEV__) {
      console.error('[restoreSession] Failed to restore sessions from SecureStore:', err);
    }
    if (shouldAbort()) return null;
    return { accounts: [], activeAccount: null, shouldClearCaches: false };
  }
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const userRef = useRef<User | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const accountsRef = useRef<StoredAccount[]>([]);
  const activeAccountIdRef = useRef<string | null>(null);
  const authEpochRef = useRef<number>(0);
  const handlingUnauthorizedTokensRef = useRef<Set<string>>(new Set());

  const applySessionState = useCallback(
    (
      nextAccounts: StoredAccount[],
      activeAccount: StoredAccount | null
    ) => {
      const nextActiveId = activeAccount?.user.id ?? null;
      const nextToken = activeAccount?.sessionToken ?? null;
      const nextUser = activeAccount?.user ?? null;

      // Keep chatSyncService scoped BEFORE React re-renders queries for the new user
      if (chatSyncService.getCurrentUserId() !== (nextActiveId ?? '')) {
        chatSyncService.setCurrentUserId(nextActiveId ?? '');
      }

      accountsRef.current = nextAccounts;
      activeAccountIdRef.current = nextActiveId;
      sessionTokenRef.current = nextToken;
      userRef.current = nextUser;

      setAccounts(nextAccounts);
      setActiveAccountId(nextActiveId);
      setSessionToken(nextToken);
      setUser(nextUser);
    },
    []
  );

  /**
   * Restores and validates existing session(s) from secure device storage
   */
  const restoreSession = useCallback(async () => {
    const startEpoch = authEpochRef.current;
    setIsLoading(true);
    try {
      const result = await resolveRestoredSessionState(
        () => authEpochRef.current !== startEpoch
      );
      if (authEpochRef.current !== startEpoch) return;
      if (result) {
        if (result.shouldClearCaches) {
          clearUserScopedCaches();
        }
        applySessionState(result.accounts, result.activeAccount);
      }
    } finally {
      if (authEpochRef.current === startEpoch) {
        setIsLoading(false);
      }
    }
  }, [applySessionState]);

  useEffect(() => {
    let cancelled = false;
    const startEpoch = authEpochRef.current;

    void resolveRestoredSessionState(
      () => cancelled || authEpochRef.current !== startEpoch
    ).then((result) => {
      if (cancelled || authEpochRef.current !== startEpoch) return;
      if (result) {
        if (result.shouldClearCaches) {
          clearUserScopedCaches();
        }
        applySessionState(result.accounts, result.activeAccount);
      }
      setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [applySessionState]);

  /**
   * Handle unrecoverable 401 Unauthorized responses from API client.
   * Matches the failing Bearer token to its owning account so a stale request from a
   * previous account never logs out the newly switched active account.
   */
  const handleUnauthorized = useCallback(
    async (failedToken?: string | null) => {
      if (!failedToken) return;
      if (handlingUnauthorizedTokensRef.current.has(failedToken)) return;

      const targetAccount = accountsRef.current.find(
        (acc) => acc.sessionToken === failedToken
      );
      if (!targetAccount) {
        return;
      }

      handlingUnauthorizedTokensRef.current.add(failedToken);
      authEpochRef.current += 1;

      try {
        if (__DEV__) {
          console.warn('[AuthContext] 401 received. Removing unauthorized session.');
        }

        const wasActive = targetAccount.user.id === activeAccountIdRef.current;
        const { remaining, newActive } = await tokenStorage.removeAccount<User>(
          targetAccount.user.id
        );

        if (wasActive) {
          clearUserScopedCaches();
          if (newActive) {
            applySessionState(remaining, newActive);
            invalidatePublicPostFeed();
          } else {
            await signOutGoogleSdk();
            applySessionState([], null);
            invalidatePublicPostFeed();
          }
        } else {
          accountsRef.current = remaining;
          setAccounts(remaining);
        }
      } finally {
        handlingUnauthorizedTokensRef.current.delete(failedToken);
      }
    },
    [applySessionState]
  );

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
    return () => setUnauthorizedHandler(null);
  }, [handleUnauthorized]);

  /**
   * Log in or register with Google OpenID Connect ID token
   */
  const loginWithGoogle = useCallback(
    async (params: string | GoogleAuthRequest): Promise<AuthSessionResponse> => {
      authEpochRef.current += 1;
      const existingAccounts = await tokenStorage.getAccounts<User>();
      const res = await authService.loginWithGoogle(params);

      if (res.session_token && res.user) {
        const isExistingAccount = existingAccounts.some(
          (acc) => acc.user.id === res.user.id
        );
        if (!isExistingAccount && existingAccounts.length >= MAX_ACCOUNTS) {
          await authService.logout(res.session_token).catch(() => {});
          throw new Error(
            `Maximum limit of ${MAX_ACCOUNTS} connected accounts reached. Please remove an existing account before adding another.`
          );
        }

        const isSwitchingUser =
          activeAccountIdRef.current !== null && activeAccountIdRef.current !== res.user.id;
        const wasLoggedOut = activeAccountIdRef.current === null;

        const newAccount: StoredAccount = {
          user: res.user,
          sessionToken: res.session_token,
          addedAt: Date.now(),
        };

        await tokenStorage.saveAccount(newAccount, true);
        const updatedAccounts = await tokenStorage.getAccounts<User>();

        if (isSwitchingUser) {
          clearUserScopedCaches();
        }

        applySessionState(updatedAccounts, newAccount);
        if (isSwitchingUser || wasLoggedOut) {
          invalidatePublicPostFeed();
        }
      }

      return res;
    },
    [applySessionState]
  );

  /**
   * Switch the active account to another connected account
   */
  const switchAccount = useCallback(
    async (userId: string) => {
      if (userId === activeAccountIdRef.current) return;
      const previousSessionToken = sessionTokenRef.current;
      authEpochRef.current += 1;

      if (previousSessionToken) {
        void unregisterCurrentPushToken(previousSessionToken);
      }

      const switched = await tokenStorage.switchActiveAccount<User>(userId);
      if (!switched) return;

      // Clear previous user's caches before activating the next user
      clearUserScopedCaches();

      const latestAccounts = await tokenStorage.getAccounts<User>();
      applySessionState(latestAccounts, switched);
      invalidatePublicPostFeed();

      // Deduplicated /profile/me fetch (shared with useAppCacheWarmer & useMyProfile)
      try {
        const profile = await queryClient.fetchQuery({
          queryKey: profileQueryKeys.me(),
          queryFn: () => profileService.getMyProfile(),
          staleTime: 10 * 60 * 1000,
        });
        if (
          activeAccountIdRef.current === switched.user.id &&
          profile?.user?.id === switched.user.id
        ) {
          const mergedUser: User = { ...switched.user, ...profile.user };
          const updatedAccount: StoredAccount = {
            ...switched,
            user: mergedUser,
          };
          const nextAccounts = accountsRef.current.map((acc) =>
            acc.user.id === switched.user.id ? updatedAccount : acc
          );
          applySessionState(nextAccounts, updatedAccount);
          await tokenStorage.saveAccount<User>(updatedAccount, true);
        }
      } catch (err) {
        if (__DEV__) console.warn('[AuthContext] Failed to fetch profile on switch:', err);
      }
    },
    [applySessionState]
  );

  const removeAccountInternal = useCallback(
    async (userId: string, unregisterPush: boolean) => {
      authEpochRef.current += 1;
      const wasActive = userId === activeAccountIdRef.current;
      const previousToken = wasActive ? sessionTokenRef.current : null;

      if (unregisterPush && previousToken) {
        await unregisterCurrentPushToken(previousToken);
      }

      const { remaining, newActive } = await tokenStorage.removeAccount<User>(userId);

      if (wasActive) {
        clearUserScopedCaches();
        if (newActive) {
          applySessionState(remaining, newActive);
          invalidatePublicPostFeed();
        } else {
          await signOutGoogleSdk();
          applySessionState([], null);
          invalidatePublicPostFeed();
        }
      } else {
        accountsRef.current = remaining;
        setAccounts(remaining);
      }
    },
    [applySessionState]
  );

  /**
   * Remove a specific account from storage
   */
  const removeAccount = useCallback(
    async (userId: string) => {
      await removeAccountInternal(userId, true);
    },
    [removeAccountInternal]
  );

  /**
   * Sign out current active account
   */
  const signOut = useCallback(async () => {
    authEpochRef.current += 1;
    const currentToken = sessionTokenRef.current;
    const currentUserId = userRef.current?.id;

    if (currentToken) {
      await unregisterCurrentPushToken(currentToken);
      try {
        await authService.logout(currentToken);
      } catch (err) {
        if (__DEV__) {
          console.warn('[signOut] Server revocation warning:', err);
        }
      }
    }

    if (currentUserId) {
      await removeAccountInternal(currentUserId, false);
    } else {
      clearUserScopedCaches();
      await signOutGoogleSdk();
      await tokenStorage.clearAll();
      applySessionState([], null);
      invalidatePublicPostFeed();
    }
  }, [applySessionState, removeAccountInternal]);

  /**
   * Sign out and clear all accounts
   */
  const signOutAll = useCallback(async () => {
    authEpochRef.current += 1;
    const activeToken = sessionTokenRef.current;
    if (activeToken) {
      await unregisterCurrentPushToken(activeToken);
    }
    const currentAccounts = [...accountsRef.current];
    for (const acc of currentAccounts) {
      try {
        await authService.logout(acc.sessionToken);
      } catch {
        // Continue clearing others
      }
    }
    clearUserScopedCaches();
    await signOutGoogleSdk();
    await tokenStorage.clearAll();
    applySessionState([], null);
    invalidatePublicPostFeed();
  }, [applySessionState]);

  /**
   * Update current user in context and persist to both USER_DATA_KEY and ACCOUNTS_KEY
   */
  const updateUser = useCallback(
    async (updatedFields: Partial<User>) => {
      const currentUser = userRef.current;
      if (!currentUser) return;
      if ('id' in updatedFields && (!updatedFields.id || updatedFields.id !== currentUser.id)) {
        return;
      }

      const updatedUser: User = { ...currentUser, ...updatedFields, id: currentUser.id };
      const existingAccount = accountsRef.current.find(
        (acc) => acc.user.id === currentUser.id
      );
      const activeToken = existingAccount?.sessionToken || sessionTokenRef.current;

      const updatedAccount: StoredAccount = {
        user: updatedUser,
        sessionToken: activeToken || '',
        addedAt: existingAccount?.addedAt ?? Date.now(),
      };

      const nextAccounts = existingAccount
        ? accountsRef.current.map((acc) =>
            acc.user.id === currentUser.id ? updatedAccount : acc
          )
        : accountsRef.current;

      userRef.current = updatedUser;
      accountsRef.current = nextAccounts;
      setUser(updatedUser);
      setAccounts(nextAccounts);

      if (activeToken) {
        await tokenStorage.saveAccount<User>(updatedAccount, true);
      } else {
        await tokenStorage.setUserData(updatedUser);
      }
    },
    []
  );

  const isAuthenticated = useMemo(() => {
    return Boolean(sessionToken && user);
  }, [sessionToken, user]);

  const canAddAccount = useMemo(() => {
    return accounts.length < MAX_ACCOUNTS;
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
      loginWithGoogle,
      switchAccount,
      removeAccount,
      signOut,
      signOutAll,
      restoreSession,
      updateUser,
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
