package model

import (
	"time"

	"github.com/google/uuid"
)

// Feedback represents an app feedback submission persisted in PostgreSQL.
type Feedback struct {
	ID        uuid.UUID
	UserID    *uuid.UUID
	Text      string
	CreatedAt time.Time
}
