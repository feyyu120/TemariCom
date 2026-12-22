package dto

import (
	"strings"
	"time"

	"TemariCom/internal/modules/feedback/model"

	"github.com/google/uuid"
)

// SubmitFeedbackRequest accepts a single feedback text field about the app.
type SubmitFeedbackRequest struct {
	Text string `json:"text" validate:"required,min=3,max=2000"`
}

// Normalize canonicalizes line endings and trims surrounding whitespace.
func (r *SubmitFeedbackRequest) Normalize() {
	if r == nil {
		return
	}
	normalized := strings.ReplaceAll(r.Text, "\r\n", "\n")
	normalized = strings.ReplaceAll(normalized, "\r", "\n")
	r.Text = strings.TrimSpace(normalized)
}

// FeedbackResponse is the API representation of a stored feedback item.
type FeedbackResponse struct {
	ID        uuid.UUID  `json:"id"`
	UserID    *uuid.UUID `json:"user_id,omitempty"`
	Text      string     `json:"text"`
	CreatedAt time.Time  `json:"created_at"`
}

// ToFeedbackResponse converts a domain Feedback model into its API DTO.
func ToFeedbackResponse(f *model.Feedback) *FeedbackResponse {
	if f == nil {
		return nil
	}
	return &FeedbackResponse{
		ID:        f.ID,
		UserID:    f.UserID,
		Text:      f.Text,
		CreatedAt: f.CreatedAt,
	}
}
