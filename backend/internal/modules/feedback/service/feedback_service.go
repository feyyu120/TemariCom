package service

import (
	"context"
	"strings"
	"unicode/utf8"

	"TemariCom/internal/apperr"
	"TemariCom/internal/modules/feedback/dto"
	"TemariCom/internal/modules/feedback/repository"

	"github.com/google/uuid"
)

const (
	MinFeedbackRunes = 3
	MaxFeedbackRunes = 2000
)

// FeedbackService implements validation and creation logic for app feedback.
type FeedbackService interface {
	SubmitFeedback(ctx context.Context, userID *uuid.UUID, req dto.SubmitFeedbackRequest) (*dto.FeedbackResponse, error)
}

type feedbackService struct {
	repo repository.FeedbackRepository
}

// NewFeedbackService constructs a FeedbackService.
func NewFeedbackService(repo repository.FeedbackRepository) FeedbackService {
	return &feedbackService{repo: repo}
}

// SubmitFeedback normalizes, validates, and stores a user feedback message.
func (s *feedbackService) SubmitFeedback(
	ctx context.Context,
	userID *uuid.UUID,
	req dto.SubmitFeedbackRequest,
) (*dto.FeedbackResponse, error) {
	req.Normalize()

	if strings.ContainsRune(req.Text, '\x00') {
		return nil, apperr.BadRequest("Feedback cannot contain NUL characters")
	}

	runeCount := utf8.RuneCountInString(req.Text)
	if runeCount == 0 {
		return nil, apperr.BadRequest("Feedback text is required")
	}
	if runeCount < MinFeedbackRunes {
		return nil, apperr.BadRequest("Feedback must be at least 3 characters long")
	}
	if runeCount > MaxFeedbackRunes {
		return nil, apperr.BadRequest("Feedback must be at most 2000 characters long")
	}

	created, err := s.repo.Create(ctx, userID, req.Text)
	if err != nil {
		return nil, apperr.FormatInternal("FeedbackService.SubmitFeedback", err, "Failed to submit feedback")
	}

	return dto.ToFeedbackResponse(created), nil
}
