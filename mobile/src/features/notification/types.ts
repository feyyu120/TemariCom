export type NotificationType =
  | 'connection_request'
  | 'connection_accepted'
  | 'system';

export interface NotificationActor {
  id: string;
  username?: string | null;
  full_name?: string | null;
  avatar_key?: string | null;
  avatar_url?: string | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  actor_id?: string | null;
  actor?: NotificationActor | null;
  type: NotificationType | string;
  reference_id?: string | null;
  title: string;
  body: string;
  metadata?: Record<string, any>;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: NotificationItem[];
  unread_count: number;
  has_more: boolean;
  next_cursor?: string | null;
}

export interface UnreadCountResponse {
  unread_count: number;
}

export interface MarkReadResponse {
  success: boolean;
  unread_count: number;
}

export interface NotificationNewPayload {
  notification: NotificationItem;
  unread_count: number;
}

export interface NotificationSyncPayload {
  unread_count: number;
  reason?: string;
  removed_notification_id?: string | null;
}

export interface NotificationWSEvent<T = any> {
  type:
    | 'notification:new'
    | 'notification:sync'
    | 'notification:read'
    | 'notification:read_all'
    | 'ping'
    | 'pong'
    | 'error'
    | string;
  payload?: T;
}
