import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SESSION_TOKEN_KEY = 'temaricom_session_token';
const USER_DATA_KEY = 'temaricom_user_data';

function assertNativePlatform(): void {
  if (Platform.OS === 'web') {
    throw new Error(
      '[tokenStorage] Insecure web storage disabled. TemariCom strictly supports native iOS and Android secure storage.'
    );
  }
}

export const tokenStorage = {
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
    } catch (error) {
      console.warn('[tokenStorage] Failed to clear user data from SecureStore:', error);
    }
  },
};

export default tokenStorage;
