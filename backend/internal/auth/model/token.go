package model

import (
	"time"

	"github.com/google/uuid"
)

// RefreshToken represents a long-lived JWT refresh token stored in the database.
type RefreshToken struct {
	ID        uuid.UUID  `json:"id" db:"id"`
	UserID    uuid.UUID  `json:"user_id" db:"user_id"`
	TokenHash string     `json:"-" db:"token_hash"`
	ExpiresAt time.Time  `json:"expires_at" db:"expires_at"`
	RevokedAt *time.Time `json:"revoked_at,omitempty" db:"revoked_at"`
	CreatedAt time.Time  `json:"created_at" db:"created_at"`
	CreatedIP *string    `json:"created_ip,omitempty" db:"created_ip"`
	UserAgent *string    `json:"user_agent,omitempty" db:"user_agent"`
}

// PasswordResetToken represents a one-time token issued for password resets.
type PasswordResetToken struct {
	ID          uuid.UUID  `json:"id" db:"id"`
	UserID      uuid.UUID  `json:"user_id" db:"user_id"`
	TokenHash   string     `json:"-" db:"token_hash"`
	ExpiresAt   time.Time  `json:"expires_at" db:"expires_at"`
	UsedAt      *time.Time `json:"used_at,omitempty" db:"used_at"`
	CreatedAt   time.Time  `json:"created_at" db:"created_at"`
	RequestedIP *string    `json:"requested_ip,omitempty" db:"requested_ip"`
}
