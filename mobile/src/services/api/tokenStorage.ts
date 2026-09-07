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

function assertNativePlatform(): void {
  if (Platform.OS === 'web') {
    throw new Error(
      '[tokenStorage] Insecure web storage disabled. TemariCom strictly supports native iOS and Android secure storage.'
    );
  }
}

export const tokenStorage = {
  /**
   * Retrieve all saved accounts.
   */
  async getAccounts<T = any>(): Promise<StoredAccount<T>[]> {
    assertNativePlatform();
    try {
      const raw = await SecureStore.getItemAsync(ACCOUNTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn('[tokenStorage] Failed to get accounts from SecureStore:', error);
      return [];
    }
  },

  /**
   * Retrieve active account ID.
   */
  async getActiveAccountId(): Promise<string | null> {
    assertNativePlatform();
    try {
      return await SecureStore.getItemAsync(ACTIVE_ACCOUNT_ID_KEY);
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
    assertNativePlatform();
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

      await SecureStore.setItemAsync(
        ACCOUNTS_KEY,
        JSON.stringify(updatedAccounts)
      );

      if (makeActive) {
        await SecureStore.setItemAsync(
          ACTIVE_ACCOUNT_ID_KEY,
          account.user.id
        );
        await this.setSessionToken(account.sessionToken);
        await this.setUserData(account.user);
      }
    } catch (error) {
      console.warn('[tokenStorage] Failed to save account in SecureStore:', error);
    }
  },

  /**
   * Switch the active account to the specified user ID.
   */
  async switchActiveAccount<T extends { id: string }>(
    userId: string
  ): Promise<StoredAccount<T> | null> {
    assertNativePlatform();
    try {
      const accounts = await this.getAccounts<T>();
      const target = accounts.find((acc) => acc.user.id === userId);
      if (!target) return null;

      await SecureStore.setItemAsync(ACTIVE_ACCOUNT_ID_KEY, userId);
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
    assertNativePlatform();
    try {
      const accounts = await this.getAccounts<T>();
      const filtered = accounts.filter((acc) => acc.user.id !== userId);
      await SecureStore.setItemAsync(ACCOUNTS_KEY, JSON.stringify(filtered));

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
   * Save session token using hardware-backed native secure storage (Keychain / Keystore).
   */
  async setSessionToken(token: string): Promise<void> {
    assertNativePlatform();
    try {
      await SecureStore.setItemAsync(SESSION_TOKEN_KEY, token, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
      });
    } catch (error) {
      console.warn('[tokenStorage] Failed to save session token in SecureStore:', error);
    }
  },

  /**
   * Retrieve session token from hardware-backed native secure storage.
   */
  async getSessionToken(): Promise<string | null> {
    assertNativePlatform();
    try {
      return await SecureStore.getItemAsync(SESSION_TOKEN_KEY);
    } catch (error) {
      console.warn('[tokenStorage] Failed to get session token from SecureStore:', error);
      return null;
    }
  },

  /**
   * Remove session token from hardware-backed native secure storage.
   */
  async removeSessionToken(): Promise<void> {
    assertNativePlatform();
    try {
      await SecureStore.deleteItemAsync(SESSION_TOKEN_KEY);
    } catch (error) {
      console.warn('[tokenStorage] Failed to remove session token from SecureStore:', error);
    }
  },

  /**
   * Save serialized user data in hardware-backed native secure storage.
   */
  async setUserData(userData: object): Promise<void> {
    assertNativePlatform();
    try {
      const json = JSON.stringify(userData);
      await SecureStore.setItemAsync(USER_DATA_KEY, json);
    } catch (error) {
      console.warn('[tokenStorage] Failed to save user data in SecureStore:', error);
    }
  },

  /**
   * Retrieve serialized user data from hardware-backed native secure storage.
   */
  async getUserData<T = any>(): Promise<T | null> {
    assertNativePlatform();
    try {
      const raw = await SecureStore.getItemAsync(USER_DATA_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (error) {
      console.warn('[tokenStorage] Failed to get user data from SecureStore:', error);
      return null;
    }
  },

  /**
   * Clear all auth data from hardware-backed native secure storage.
   */
  async clearAll(): Promise<void> {
    await this.removeSessionToken();
    assertNativePlatform();
    try {
      await SecureStore.deleteItemAsync(USER_DATA_KEY);
      await SecureStore.deleteItemAsync(ACCOUNTS_KEY);
      await SecureStore.deleteItemAsync(ACTIVE_ACCOUNT_ID_KEY);
    } catch (error) {
      console.warn('[tokenStorage] Failed to clear user data from SecureStore:', error);
    }
  },
};

export default tokenStorage;
