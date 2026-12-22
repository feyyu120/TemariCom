package model

import (
	"time"

	"github.com/google/uuid"
)

const (
	PushPlatformAndroid = "android"
	PushPlatformIOS     = "ios"
)

// PushToken represents a persisted mobile device push registration token.
type PushToken struct {
	ID         uuid.UUID `json:"id"`
	UserID     uuid.UUID `json:"user_id"`
	Token      string    `json:"token"`
	Platform   string    `json:"platform"`
	DeviceID   *string   `json:"device_id,omitempty"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
	LastSeenAt time.Time `json:"last_seen_at"`
}

// UpsertPushTokenParams holds fields required to register or refresh a device push token.
type UpsertPushTokenParams struct {
	UserID   uuid.UUID
	Token    string
	Platform string
	DeviceID *string
}
