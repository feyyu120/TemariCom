package dto

import (
	"net/netip"
	"time"

	"github.com/google/uuid"
)

// UserResponse represents safe user details exposed to clients.
type UserResponse struct {
	ID            uuid.UUID   `json:"id"`
	Email         *string     `json:"email,omitempty"`
	Phone         *string     `json:"phone,omitempty"`
	Username      *string     `json:"username,omitempty"`
	FullName      *string     `json:"full_name,omitempty"`
	AvatarURL     *string     `json:"avatar_url,omitempty"`
	Bio           *string     `json:"bio,omitempty"`
	IsVerified    bool        `json:"is_verified"`
	AccountStatus string      `json:"account_status"`
	Roles         []string    `json:"roles"`
	LastLoginAt   *time.Time  `json:"last_login_at,omitempty"`
	LastLoginIP   *netip.Addr `json:"last_login_ip,omitempty"`
	CreatedAt     time.Time   `json:"created_at"`
	UpdatedAt     time.Time   `json:"updated_at"`
}

// SessionResponse represents metadata about an active session/device.
type SessionResponse struct {
	ID         uuid.UUID   `json:"id"`
	DeviceName *string     `json:"device_name,omitempty"`
	DeviceType *string     `json:"device_type,omitempty"`
	IPAddress  *netip.Addr `json:"ip_address,omitempty"`
	UserAgent  *string     `json:"user_agent,omitempty"`
	LastUsedAt time.Time   `json:"last_used_at"`
	CreatedAt  time.Time   `json:"created_at"`
	IsCurrent  bool        `json:"is_current,omitempty"`
}

// AuthSessionResponse is returned upon successful authentication with an opaque session token.
type AuthSessionResponse struct {
	SessionToken string          `json:"session_token,omitempty"`
	User         UserResponse    `json:"user"`
	Session      SessionResponse `json:"session,omitempty"`
}
