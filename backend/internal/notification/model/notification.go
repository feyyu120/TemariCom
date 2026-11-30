package model

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

const (
	NotificationTypeConnectionRequest  = "connection_request"
	NotificationTypeConnectionAccepted = "connection_accepted"
	NotificationTypeSystem             = "system"
)

// ActorInfo summarizes the user who triggered a notification.
type ActorInfo struct {
	ID        uuid.UUID `json:"id"`
	Username  *string   `json:"username,omitempty"`
	FullName  *string   `json:"full_name,omitempty"`
	AvatarKey *string   `json:"avatar_key,omitempty"`
	AvatarURL *string   `json:"avatar_url,omitempty"`
}

// Notification represents a persisted user notification row.
type Notification struct {
	ID          uuid.UUID       `json:"id"`
	UserID      uuid.UUID       `json:"user_id"`
	ActorID     *uuid.UUID      `json:"actor_id,omitempty"`
	Actor       *ActorInfo      `json:"actor,omitempty"`
	Type        string          `json:"type"`
	ReferenceID *uuid.UUID      `json:"reference_id,omitempty"`
	Title       string          `json:"title"`
	Body        string          `json:"body"`
	Metadata    json.RawMessage `json:"metadata,omitempty"`
	IsRead      bool            `json:"is_read"`
	ReadAt      *time.Time      `json:"read_at,omitempty"`
	CreatedAt   time.Time       `json:"created_at"`
}

// CreateNotificationParams holds fields needed to persist a notification inside or outside a transaction.
type CreateNotificationParams struct {
	UserID      uuid.UUID
	ActorID     *uuid.UUID
	Type        string
	ReferenceID *uuid.UUID
	Title       string
	Body        string
	Metadata    json.RawMessage
}
