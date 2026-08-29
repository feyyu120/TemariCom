package dto

import (
	"time"

	"github.com/google/uuid"
)

// UserResponse represents safe user data exposed to the client.
type UserResponse struct {
	ID            uuid.UUID `json:"id"`
	Email         string    `json:"email"`
	Username      string    `json:"username"`
	Phone         *string   `json:"phone"`
	EmailVerified bool      `json:"email_verified"`
	//PhoneVerified bool       `json:"phone_verified"`
	AccountStatus string     `json:"account_status"`
	Roles         []string   `json:"roles,omitempty"`
	LastLoginAt   *time.Time `json:"last_login_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
}

// AuthResponse is returned upon successful authentication (login / register).
type AuthResponse struct {
	AccessToken  string       `json:"access_token"`
	RefreshToken string       `json:"refresh_token,omitempty"`
	TokenType    string       `json:"token_type"`
	ExpiresIn    int64        `json:"expires_in"` // Expiration duration in seconds
	User         UserResponse `json:"user"`
}

// TokenResponse is returned after refreshing an access token.
type TokenResponse struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token,omitempty"`
	TokenType    string `json:"token_type"`
	ExpiresIn    int64  `json:"expires_in"`
}

// MessageResponse represents a simple message returned to the client.
type MessageResponse struct {
	Success bool   `json:"success"`
	Message string `json:"message"`
}
