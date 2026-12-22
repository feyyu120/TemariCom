import { Platform } from 'react-native';
import * as Device from 'expo-device';
import {
  AndroidImportance,
  type NotificationResponse,
  getDevicePushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { notificationApiService } from './notificationApiService';

export type PushRouteTarget =
  | { pathname: '/(tabs)/chat'; params: { openId: string } }
  | { pathname: '/connections'; params: { tab: 'received' } };

let cachedDevicePushToken: string | null = null;
let handlerConfigured = false;
let channelsConfigured = false;

export function configureForegroundNotificationHandler(): void {
  if (handlerConfigured || Platform.OS === 'web') {
    return;
  }
  handlerConfigured = true;
  try {
    setNotificationHandler({
      handleNotification: async () => ({
        // While the app is open, in-app WebSocket toasts handle live alerts.
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch (err) {
    if (__DEV__) {
      console.warn('[Push] Failed setting notification handler:', err);
    }
  }
}

configureForegroundNotificationHandler();

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsConfigured) {
    return;
  }
  channelsConfigured = true;
  try {
    await setNotificationChannelAsync('chat', {
      name: 'Direct Messages',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
    });
    await setNotificationChannelAsync('connections', {
      name: 'Connection Requests',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
    });
    await setNotificationChannelAsync('default', {
      name: 'General',
      importance: AndroidImportance.DEFAULT,
    });
  } catch (err) {
    channelsConfigured = false;
    if (__DEV__) {
      console.warn('[Push] Failed creating Android notification channels:', err);
    }
  }
}

function getPushPlatform(): 'android' | 'ios' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

function getDeviceIdentifier(): string | null {
  return Device.modelId || Device.modelName || null;
}

export async function syncPushTokenValue(rawToken: string): Promise<string | null> {
  const token = rawToken.trim();
  if (!token || Platform.OS === 'web') {
    return null;
  }
  cachedDevicePushToken = token;
  try {
    await notificationApiService.registerPushToken({
      token,
      platform: getPushPlatform(),
      device_id: getDeviceIdentifier(),
    });
    return token;
  } catch (err) {
    if (__DEV__) {
      console.warn('[Push] Failed registering device push token with backend:', err);
    }
    return null;
  }
}

export async function registerDevicePushToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }
  if (Platform.OS === 'ios' && !Device.isDevice) {
    return null;
  }

  try {
    await ensureAndroidNotificationChannels();

    const existing = await getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== 'granted') {
      const requested = await requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const tokenResult = await getDevicePushTokenAsync();
    const rawToken =
      typeof tokenResult?.data === 'string' ? tokenResult.data.trim() : '';
    if (!rawToken) {
      return null;
    }

    return await syncPushTokenValue(rawToken);
  } catch (err) {
    if (__DEV__) {
      console.warn('[Push] Device push token unavailable:', err);
    }
    return null;
  }
}

export async function unregisterCurrentPushToken(
  overrideSessionToken?: string | null
): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  let token = cachedDevicePushToken;
  if (!token) {
    try {
      const perms = await getPermissionsAsync();
      if (perms.status === 'granted') {
        const res = await getDevicePushTokenAsync();
        if (typeof res?.data === 'string' && res.data.trim()) {
          token = res.data.trim();
        }
      }
    } catch {
      token = null;
    }
  }

  if (!token) {
    return;
  }

  try {
    await notificationApiService.unregisterPushToken(
      token,
      overrideSessionToken ?? undefined
    );
  } catch {
    // Best-effort cleanup on logout/switch; backend also prunes unregistered tokens.
  }
}

export function extractPushRoute(
  response: NotificationResponse | null
): PushRouteTarget | null {
  const rawData = response?.notification?.request?.content?.data;
  if (!rawData || typeof rawData !== 'object') {
    return null;
  }

  const data = rawData as Record<string, unknown>;
  if (data.type === 'direct_chat') {
    const convId =
      typeof data.conversation_id === 'string' ? data.conversation_id.trim() : '';
    if (!convId) {
      return null;
    }
    return {
      pathname: '/(tabs)/chat',
      params: { openId: convId },
    };
  }

  if (data.type === 'connection_request') {
    return {
      pathname: '/connections',
      params: { tab: 'received' },
    };
  }

  return null;
}
