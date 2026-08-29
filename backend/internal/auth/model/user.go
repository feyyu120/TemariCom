package model

import (
	"time"

	"github.com/google/uuid"
)

// AccountStatus represents the status of a user's account.
type AccountStatus string

const (
	AccountStatusPending     AccountStatus = "pending"
	AccountStatusActive      AccountStatus = "active"
	AccountStatusSuspended   AccountStatus = "suspended"
	AccountStatusBanned      AccountStatus = "banned"
	AccountStatusDeactivated AccountStatus = "deactivated"
)

// EmailVerified mirrors the 'yes'/'no' VARCHAR constraint on users.email_verified.
type EmailVerified string

const (
	EmailVerifiedYes EmailVerified = "yes"
	EmailVerifiedNo  EmailVerified = "no"
)

// User represents a user account in the database.
type User struct {
	ID            uuid.UUID     `db:"id"`
	Email         string        `db:"email"`
	Phone         string        `db:"phone"`
	Username      string        `db:"username"`
	PasswordHash  string        `db:"password_hash"` // never expose this in a DTO
	AccountStatus AccountStatus `db:"account_status"`
	EmailVerified EmailVerified `db:"email_verified"`
	LastLoginAt   *time.Time    `db:"last_login_at"` // nullable -> pointer
	LastLoginIP   *string       `db:"last_login_ip"` // nullable INET -> pointer string
	CreatedAt     time.Time     `db:"created_at"`
	UpdatedAt     time.Time     `db:"updated_at"`
}

// Role represents a system role (e.g., admin, student, tutor, delivery_driver).
type Role struct {
	ID          uuid.UUID `json:"id" db:"id"`
	Name        string    `json:"name" db:"name"`
	Description string    `json:"description,omitempty" db:"description"`
	CreatedAt   time.Time `json:"created_at" db:"created_at"`
}

// UserRole represents the many-to-many relationship between users and roles.
type UserRole struct {
	UserID     uuid.UUID  `json:"user_id" db:"user_id"`
	RoleID     uuid.UUID  `json:"role_id" db:"role_id"`
	AssignedAt time.Time  `json:"assigned_at" db:"assigned_at"`
	AssignedBy *uuid.UUID `json:"assigned_by,omitempty" db:"assigned_by"`
}
