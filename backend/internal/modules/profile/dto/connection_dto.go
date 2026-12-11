package dto

import (
	"time"

	"github.com/google/uuid"
)

// ConnectionActionResponse is returned after mutating a connection or invitation.
type ConnectionActionResponse struct {
	TargetUserID       uuid.UUID `json:"target_user_id"`
	Status             string    `json:"status"`
	ConnectionID       *string   `json:"connection_id,omitempty"`
	ConnectionsCount   int64     `json:"connections_count"`
	MyConnectionsCount int64     `json:"my_connections_count"`
}

// ConnectionStatusResponse is returned by GET /api/v1/profile/:id/connection-status.
type ConnectionStatusResponse struct {
	TargetUserID     uuid.UUID `json:"target_user_id"`
	Status           string    `json:"status"`
	ConnectionsCount int64     `json:"connections_count"`
	IsConnected      bool      `json:"is_connected"`
}

// ConnectionUserItem represents a connected user or pending invitation counterpart in lists.
type ConnectionUserItem struct {
	ConnectionID    uuid.UUID  `json:"connection_id"`
	UserID          uuid.UUID  `json:"user_id"`
	Username        *string    `json:"username,omitempty"`
	FullName        *string    `json:"full_name,omitempty"`
	AvatarKey       *string    `json:"avatar_key,omitempty"`
	AvatarURL       *string    `json:"avatar_url,omitempty"`
	Bio             *string    `json:"bio,omitempty"`
	IsVerified      bool       `json:"is_verified"`
	InstitutionName *string    `json:"institution_name,omitempty"`
	DepartmentName  *string    `json:"department_name,omitempty"`
	StudyLevel      *string    `json:"study_level,omitempty"`
	AcademicYear    *int       `json:"academic_year,omitempty"`
	Status          string     `json:"status"`
	Direction       string     `json:"direction,omitempty"` // "incoming" | "outgoing" | "connected"
	CreatedAt       time.Time  `json:"created_at"`
	AcceptedAt      *time.Time `json:"accepted_at,omitempty"`
}

// ConnectionsListResponse wraps paginated mutual connections or pending invitations.
type ConnectionsListResponse struct {
	Items      []ConnectionUserItem `json:"items"`
	TotalCount int64                `json:"total_count"`
	Page       int                  `json:"page"`
	Limit      int                  `json:"limit"`
	HasMore    bool                 `json:"has_more"`
}
