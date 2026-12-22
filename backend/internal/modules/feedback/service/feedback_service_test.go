package service_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"TemariCom/internal/apperr"
	"TemariCom/internal/modules/feedback/dto"
	"TemariCom/internal/modules/feedback/model"
	"TemariCom/internal/modules/feedback/service"

	"github.com/google/uuid"
)

type stubFeedbackRepo struct {
	lastUserID *uuid.UUID
	lastText   string
	err        error
}

func (r *stubFeedbackRepo) Create(ctx context.Context, userID *uuid.UUID, text string) (*model.Feedback, error) {
	if r.err != nil {
		return nil, r.err
	}
	r.lastUserID = userID
	r.lastText = text
	return &model.Feedback{
		ID:        uuid.New(),
		UserID:    userID,
		Text:      text,
		CreatedAt: time.Now().UTC(),
	}, nil
}

func TestSubmitFeedback_ValidAndNormalized(t *testing.T) {
	repo := &stubFeedbackRepo{}
	svc := service.NewFeedbackService(repo)
	uid := uuid.New()

	res, err := svc.SubmitFeedback(context.Background(), &uid, dto.SubmitFeedbackRequest{
		Text: "  Great campus app!\r\nPlease add dark-mode schedule widgets.  ",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res == nil || res.ID == uuid.Nil {
		t.Fatalf("expected created feedback with ID, got %+v", res)
	}
	if res.UserID == nil || *res.UserID != uid {
		t.Fatalf("expected user_id %s, got %v", uid, res.UserID)
	}
	wantText := "Great campus app!\nPlease add dark-mode schedule widgets."
	if repo.lastText != wantText || res.Text != wantText {
		t.Fatalf("expected normalized text %q, got repo=%q res=%q", wantText, repo.lastText, res.Text)
	}
}

func TestSubmitFeedback_RuneBoundaryChecks(t *testing.T) {
	repo := &stubFeedbackRepo{}
	svc := service.NewFeedbackService(repo)

	// Exactly 3 Unicode runes should pass even though byte length > 3
	res, err := svc.SubmitFeedback(context.Background(), nil, dto.SubmitFeedbackRequest{Text: "ሀለሐ"})
	if err != nil {
		t.Fatalf("expected 3 Unicode runes to pass, got %v", err)
	}
	if res.UserID != nil {
		t.Fatalf("expected anonymous feedback UserID to be nil")
	}

	// Exactly 2000 runes should pass
	exactMax := strings.Repeat("አ", 2000)
	if _, err := svc.SubmitFeedback(context.Background(), nil, dto.SubmitFeedbackRequest{Text: exactMax}); err != nil {
		t.Fatalf("expected 2000 runes to pass, got %v", err)
	}

	cases := []struct {
		name string
		text string
	}{
		{"empty", ""},
		{"whitespace only", "   \n\t  "},
		{"too short", "ok"},
		{"too long", strings.Repeat("a", 2001)},
		{"nul byte", "bad\x00text"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := svc.SubmitFeedback(context.Background(), nil, dto.SubmitFeedbackRequest{Text: tc.text})
			appErr, ok := apperr.As(err)
			if !ok || appErr.Status != 400 {
				t.Fatalf("expected 400 AppError for %s, got %v", tc.name, err)
			}
		})
	}
}

func TestSubmitFeedback_MasksDatabaseErrors(t *testing.T) {
	repo := &stubFeedbackRepo{err: errors.New("pq: relation app_feedback does not exist")}
	svc := service.NewFeedbackService(repo)

	_, err := svc.SubmitFeedback(context.Background(), nil, dto.SubmitFeedbackRequest{Text: "Helpful app!"})
	appErr, ok := apperr.As(err)
	if !ok || appErr.Status != 500 {
		t.Fatalf("expected 500 AppError, got %v", err)
	}
	if strings.Contains(appErr.Message, "pq:") || strings.Contains(appErr.Message, "app_feedback") {
		t.Fatalf("client message leaked SQL details: %q", appErr.Message)
	}
}
