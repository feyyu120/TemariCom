import { apiClient } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';
import {
  MarkReadResponse,
  NotificationItem,
  NotificationListResponse,
  UnreadCountResponse,
} from '../types';

export function normalizeNotificationItem(raw: any): NotificationItem {
  const actor = raw?.actor
    ? {
        id: String(raw.actor.id || raw.actor_id || ''),
        username: raw.actor.username ?? null,
        full_name: raw.actor.full_name ?? null,
        avatar_key: raw.actor.avatar_key ?? null,
        avatar_url: raw.actor.avatar_url
          ? resolveAvatarUrl(raw.actor.avatar_url)
          : raw.actor.avatar_key
          ? resolveAvatarUrl(raw.actor.avatar_key)
          : null,
      }
    : null;

  return {
    id: String(raw?.id || ''),
    user_id: String(raw?.user_id || ''),
    actor_id: raw?.actor_id ?? null,
    actor,
    type: String(raw?.type || 'system'),
    reference_id: raw?.reference_id ?? null,
    title: String(raw?.title || ''),
    body: String(raw?.body || ''),
    metadata:
      raw?.metadata && typeof raw.metadata === 'object' ? raw.metadata : undefined,
    is_read: Boolean(raw?.is_read),
    read_at: raw?.read_at ?? null,
    created_at: String(raw?.created_at || new Date().toISOString()),
  };
}

export const notificationApiService = {
  async listNotifications(
    params: { limit?: number; cursor?: string; unreadOnly?: boolean } = {}
  ): Promise<NotificationListResponse> {
    const query: Record<string, any> = {
      limit: params.limit ?? 25,
    };
    if (params.cursor) query.cursor = params.cursor;
    if (params.unreadOnly) query.unread_only = true;

    const res = await apiClient.get<any>(ENDPOINTS.NOTIFICATIONS.LIST, {
      params: query,
    });
    const raw = (res.data as any)?.data ?? res.data;
    const items = Array.isArray(raw?.notifications)
      ? raw.notifications.map(normalizeNotificationItem)
      : [];

    return {
      notifications: items,
      unread_count: Math.max(0, Number(raw?.unread_count ?? 0) || 0),
      has_more: Boolean(raw?.has_more),
      next_cursor: raw?.next_cursor ?? null,
    };
  },

  async getUnreadCount(): Promise<UnreadCountResponse> {
    const res = await apiClient.get<any>(ENDPOINTS.NOTIFICATIONS.UNREAD_COUNT);
    const raw = (res.data as any)?.data ?? res.data;
    return {
      unread_count: Math.max(0, Number(raw?.unread_count ?? 0) || 0),
    };
  },

  async markAsRead(notificationId: string): Promise<MarkReadResponse> {
    const res = await apiClient.post<any>(
      ENDPOINTS.NOTIFICATIONS.MARK_READ(notificationId)
    );
    const raw = (res.data as any)?.data ?? res.data;
    return {
      success: Boolean(raw?.success ?? true),
      unread_count: Math.max(0, Number(raw?.unread_count ?? 0) || 0),
    };
  },

  async markAllAsRead(): Promise<MarkReadResponse> {
    const res = await apiClient.post<any>(ENDPOINTS.NOTIFICATIONS.READ_ALL);
    const raw = (res.data as any)?.data ?? res.data;
    return {
      success: Boolean(raw?.success ?? true),
      unread_count: Math.max(0, Number(raw?.unread_count ?? 0) || 0),
    };
  },

  async registerPushToken(payload: {
    token: string;
    platform: 'android' | 'ios';
    device_id?: string | null;
  }): Promise<void> {
    await apiClient.post(ENDPOINTS.NOTIFICATIONS.PUSH_TOKENS, payload);
  },

  async unregisterPushToken(
    token: string,
    overrideSessionToken?: string
  ): Promise<void> {
    await apiClient.del(ENDPOINTS.NOTIFICATIONS.PUSH_TOKENS, {
      body: JSON.stringify({ token }),
      skipUnauthorizedHandler: true,
      headers: overrideSessionToken
        ? { Authorization: `Bearer ${overrideSessionToken}` }
        : undefined,
    });
  },
};

export default notificationApiService;
