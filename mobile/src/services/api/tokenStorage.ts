import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SESSION_TOKEN_KEY = 'temaricom_session_token';
const USER_DATA_KEY = 'temaricom_user_data';
const ACCOUNTS_KEY = 'temaricom_accounts';
const ACTIVE_ACCOUNT_ID_KEY = 'temaricom_active_account_id';

export interface StoredAccount<T = any> {
  user: T;
  sessionToken: string;
  addedAt: number;
}

function assertStoragePlatform(): void {
  if (Platform.OS === 'web' && !__DEV__) {
    throw new Error(
      '[tokenStorage] Web session persistence is available only in development builds.'
    );
  }
}

// Web localStorage enables signing up and logging in on browser during development to test chat
function getStoredItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (!__DEV__) {
      return Promise.reject(
        new Error('[tokenStorage] Web session persistence is disabled in production builds.')
      );
    }
    if (typeof localStorage === 'undefined') {
      return Promise.resolve(null);
    }
    try {
      return Promise.resolve(localStorage.getItem(key));
    } catch {
      return Promise.resolve(null);
    }
  }

  return SecureStore.getItemAsync(key);
}

function setStoredItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (!__DEV__) {
      return Promise.reject(
        new Error('[tokenStorage] Web session persistence is disabled in production builds.')
      );
    }
    if (typeof localStorage === 'undefined') {
      return Promise.resolve();
    }
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn('[tokenStorage] localStorage set failed:', e);
    }
    return Promise.resolve();
  }

  return SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  });
}

function deleteStoredItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (!__DEV__) {
      return Promise.reject(
        new Error('[tokenStorage] Web session persistence is disabled in production builds.')
      );
    }
    if (typeof localStorage === 'undefined') {
      return Promise.resolve();
    }
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.warn('[tokenStorage] localStorage delete failed:', e);
    }
    return Promise.resolve();
  }

  return SecureStore.deleteItemAsync(key);
}

export const tokenStorage = {
  /**
   * Retrieve all saved accounts.
   */
  async getAccounts<T = any>(): Promise<StoredAccount<T>[]> {
    assertStoragePlatform();
    try {
      const raw = await getStoredItem(ACCOUNTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn('[tokenStorage] Failed to get accounts:', error);
      return [];
    }
  },

  /**
   * Retrieve active account ID.
   */
  async getActiveAccountId(): Promise<string | null> {
    assertStoragePlatform();
    try {
      return await getStoredItem(ACTIVE_ACCOUNT_ID_KEY);
    } catch (error) {
      console.warn('[tokenStorage] Failed to get active account ID:', error);
      return null;
    }
  },

  /**
   * Save or update an account in the accounts list.
   * If makeActive is true, sets it as the active session.
   */
  async saveAccount<T extends { id: string }>(
    account: StoredAccount<T>,
    makeActive = true
  ): Promise<void> {
    assertStoragePlatform();
    try {
      const currentAccounts = await this.getAccounts<T>();
      const existingIdx = currentAccounts.findIndex(
        (acc) => acc.user.id === account.user.id
      );

      let updatedAccounts: StoredAccount<T>[];
      if (existingIdx !== -1) {
        updatedAccounts = [...currentAccounts];
        updatedAccounts[existingIdx] = account;
      } else {
        updatedAccounts = [...currentAccounts, account];
      }

      await setStoredItem(ACCOUNTS_KEY, JSON.stringify(updatedAccounts));

      if (makeActive) {
        await setStoredItem(ACTIVE_ACCOUNT_ID_KEY, account.user.id);
        await this.setSessionToken(account.sessionToken);
        await this.setUserData(account.user);
      }
    } catch (error) {
      console.warn('[tokenStorage] Failed to save account:', error);
      throw error;
    }
  },

  /**
   * Switch the active account to the specified user ID.
   */
  async switchActiveAccount<T extends { id: string }>(
    userId: string
  ): Promise<StoredAccount<T> | null> {
    assertStoragePlatform();
    try {
      const accounts = await this.getAccounts<T>();
      const target = accounts.find((acc) => acc.user.id === userId);
      if (!target) return null;

      await setStoredItem(ACTIVE_ACCOUNT_ID_KEY, userId);
      await this.setSessionToken(target.sessionToken);
      await this.setUserData(target.user);
      return target;
    } catch (error) {
      console.warn('[tokenStorage] Failed to switch active account:', error);
      return null;
    }
  },

  /**
   * Remove a specific account from stored accounts.
   * If the removed account was active, activates another account if available.
   */
  async removeAccount<T extends { id: string }>(
    userId: string
  ): Promise<{ remaining: StoredAccount<T>[]; newActive: StoredAccount<T> | null }> {
    assertStoragePlatform();
    try {
      const accounts = await this.getAccounts<T>();
      const filtered = accounts.filter((acc) => acc.user.id !== userId);
      await setStoredItem(ACCOUNTS_KEY, JSON.stringify(filtered));

      const activeId = await this.getActiveAccountId();
      if (activeId === userId) {
        if (filtered.length > 0) {
          const nextAccount = filtered[0];
          await this.switchActiveAccount(nextAccount.user.id);
          return { remaining: filtered, newActive: nextAccount };
        } else {
          await this.clearAll();
          return { remaining: [], newActive: null };
        }
      }

      return {
        remaining: filtered,
        newActive: filtered.find((a) => a.user.id === activeId) || null,
      };
    } catch (error) {
      console.warn('[tokenStorage] Failed to remove account:', error);
      return { remaining: [], newActive: null };
    }
  },

  /**
   * Save the session token using SecureStore on native or localStorage on web.
   */
  async setSessionToken(token: string): Promise<void> {
    assertStoragePlatform();
    try {
      await setStoredItem(SESSION_TOKEN_KEY, token);
    } catch (error) {
      console.warn('[tokenStorage] Failed to save session token:', error);
      throw error;
    }
  },

  /**
   * Retrieve the session token from platform storage.
   */
  async getSessionToken(): Promise<string | null> {
    assertStoragePlatform();
    try {
      return await getStoredItem(SESSION_TOKEN_KEY);
    } catch (error) {
      console.warn('[tokenStorage] Failed to get session token:', error);
      return null;
    }
  },

  /**
   * Remove the session token from platform storage.
   */
  async removeSessionToken(): Promise<void> {
    assertStoragePlatform();
    try {
      await deleteStoredItem(SESSION_TOKEN_KEY);
    } catch (error) {
      console.warn('[tokenStorage] Failed to remove session token:', error);
    }
  },

  /**
   * Save serialized user data in platform storage.
   */
  async setUserData(userData: object): Promise<void> {
    assertStoragePlatform();
    try {
      const json = JSON.stringify(userData);
      await setStoredItem(USER_DATA_KEY, json);
    } catch (error) {
      console.warn('[tokenStorage] Failed to save user data:', error);
      throw error;
    }
  },

  /**
   * Retrieve serialized user data from platform storage.
   */
  async getUserData<T = any>(): Promise<T | null> {
    assertStoragePlatform();
    try {
      const raw = await getStoredItem(USER_DATA_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (error) {
      console.warn('[tokenStorage] Failed to get user data:', error);
      return null;
    }
  },

  /**
   * Clear all auth data from platform storage.
   */
  async clearAll(): Promise<void> {
    await this.removeSessionToken();
    assertStoragePlatform();
    try {
      await deleteStoredItem(USER_DATA_KEY);
      await deleteStoredItem(ACCOUNTS_KEY);
      await deleteStoredItem(ACTIVE_ACCOUNT_ID_KEY);
    } catch (error) {
      console.warn('[tokenStorage] Failed to clear user data:', error);
    }
  },
};

export default tokenStorage;
