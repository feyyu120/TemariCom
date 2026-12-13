package dto

import (
	"encoding/base64"
	"errors"
	"fmt"
	"strings"
	"time"

	"TemariCom/internal/modules/notification/model"

	"github.com/google/uuid"
)

// WebSocket event types for the notification channel.
const (
	// Server -> Client events
	EventNotificationNew  = "notification:new"
	EventNotificationSync = "notification:sync"
	EventPong             = "pong"
	EventError            = "error"

	// Client -> Server events
	EventPing        = "ping"
	EventMarkRead    = "notification:read"
	EventMarkAllRead = "notification:read_all"
)

var ErrInvalidCursor = errors.New("invalid pagination cursor")

// WSEvent is the standard WebSocket message envelope matching chat semantics.
type WSEvent struct {
	Type    string `json:"type"`
	Payload any    `json:"payload,omitempty"`
}

// IncomingWSEvent decodes inbound client WebSocket frames.
type IncomingWSEvent struct {
	Type    string         `json:"type"`
	Payload map[string]any `json:"payload,omitempty"`
}

// NotificationNewPayload is emitted when a new notification is persisted for a user.
type NotificationNewPayload struct {
	Notification model.Notification `json:"notification"`
	UnreadCount  int64              `json:"unread_count"`
}

// NotificationSyncPayload reconciles client unread badge counts after reads, cancellations, declines, or WS reconnects.
type NotificationSyncPayload struct {
	UnreadCount           int64      `json:"unread_count"`
	Reason                string     `json:"reason,omitempty"`
	RemovedNotificationID *uuid.UUID `json:"removed_notification_id,omitempty"`
}

// NotificationListResponse is returned by GET /api/v1/notifications.
type NotificationListResponse struct {
	Notifications []model.Notification `json:"notifications"`
	UnreadCount   int64                `json:"unread_count"`
	HasMore       bool                 `json:"has_more"`
	NextCursor    *string              `json:"next_cursor,omitempty"`
}

// UnreadCountResponse is returned by GET /api/v1/notifications/unread-count.
type UnreadCountResponse struct {
	UnreadCount int64 `json:"unread_count"`
}

// MarkReadResponse is returned by read/read-all endpoints.
type MarkReadResponse struct {
	Success     bool  `json:"success"`
	UnreadCount int64 `json:"unread_count"`
}

// EncodeCursor encodes a (created_at, id) pair for stable keyset pagination.
func EncodeCursor(createdAt time.Time, id uuid.UUID) string {
	raw := fmt.Sprintf("%s|%s", createdAt.UTC().Format(time.RFC3339Nano), id.String())
	return base64.RawURLEncoding.EncodeToString([]byte(raw))
}

// DecodeCursor decodes a cursor string back into (created_at, id).
func DecodeCursor(cursor string) (time.Time, uuid.UUID, error) {
	decoded, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(cursor))
	if err != nil {
		return time.Time{}, uuid.Nil, ErrInvalidCursor
	}
	parts := strings.SplitN(string(decoded), "|", 2)
	if len(parts) != 2 {
		return time.Time{}, uuid.Nil, ErrInvalidCursor
	}
	ts, err := time.Parse(time.RFC3339Nano, parts[0])
	if err != nil {
		return time.Time{}, uuid.Nil, ErrInvalidCursor
	}
	id, err := uuid.Parse(parts[1])
	if err != nil {
		return time.Time{}, uuid.Nil, ErrInvalidCursor
	}
	return ts, id, nil
}
