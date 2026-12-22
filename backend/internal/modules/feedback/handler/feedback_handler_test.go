package handler_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"TemariCom/internal/middleware"
	authDto "TemariCom/internal/modules/auth/dto"
	authModel "TemariCom/internal/modules/auth/model"
	"TemariCom/internal/modules/feedback/handler"
	"TemariCom/internal/modules/feedback/model"
	"TemariCom/internal/modules/feedback/service"
	"TemariCom/internal/response"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func init() {
	gin.SetMode(gin.TestMode)
}

type mockAuthService struct {
	validToken string
	validUser  *authDto.UserResponse
}

func (m *mockAuthService) ContinueWithGoogle(ctx context.Context, req authDto.GoogleAuthRequest, ip, userAgent string) (*authDto.AuthSessionResponse, error) {
	return nil, nil
}

func (m *mockAuthService) ValidateSession(ctx context.Context, sessionToken string) (*authDto.UserResponse, error) {
	if sessionToken != "" && sessionToken == m.validToken {
		return m.validUser, nil
	}
	return nil, errors.New("invalid session")
}

func (m *mockAuthService) Logout(ctx context.Context, sessionToken string) error {
	return nil
}

func (m *mockAuthService) GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]authModel.Session, error) {
	return nil, nil
}

type memFeedbackRepo struct {
	items []*model.Feedback
}

func (r *memFeedbackRepo) Create(ctx context.Context, userID *uuid.UUID, text string) (*model.Feedback, error) {
	item := &model.Feedback{
		ID:        uuid.New(),
		UserID:    userID,
		Text:      text,
		CreatedAt: time.Now().UTC(),
	}
	r.items = append(r.items, item)
	return item, nil
}

func newFeedbackTestEngine(authSvc *mockAuthService, withRateLimit bool) (*gin.Engine, *memFeedbackRepo) {
	repo := &memFeedbackRepo{}
	svc := service.NewFeedbackService(repo)
	h := handler.NewFeedbackHandler(svc, authSvc)

	engine := gin.New()
	engine.Use(middleware.ErrorHandler())

	api := engine.Group("/api/v1")
	if withRateLimit {
		api.POST("/feedback", middleware.FeedbackRateLimiter(), response.Wrap(h.SubmitFeedback))
	} else {
		api.POST("/feedback", response.Wrap(h.SubmitFeedback))
	}

	return engine, repo
}

func TestSubmitFeedback_AnonymousAndAuthenticated(t *testing.T) {
	uid := uuid.New()
	email := "student@aau.edu.et"
	authSvc := &mockAuthService{
		validToken: "valid-token",
		validUser:  &authDto.UserResponse{ID: uid, Email: &email},
	}

	engine, repo := newFeedbackTestEngine(authSvc, false)

	t.Run("accepts anonymous feedback with single text field", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/feedback", bytes.NewBufferString(`{"text":"  Love the UI!  "}`))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, req)

		if w.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
		}

		var body struct {
			Success bool `json:"success"`
			Data    struct {
				ID     string  `json:"id"`
				UserID *string `json:"user_id"`
				Text   string  `json:"text"`
			} `json:"data"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if !body.Success || body.Data.ID == "" || body.Data.UserID != nil || body.Data.Text != "Love the UI!" {
			t.Fatalf("unexpected response payload: %+v", body)
		}
	})

	t.Run("associates valid authenticated user", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/feedback", bytes.NewBufferString(`{"text":"Search filters work well."}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer valid-token")
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, req)

		if w.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
		}
		if len(repo.items) != 2 || repo.items[1].UserID == nil || *repo.items[1].UserID != uid {
			t.Fatalf("expected stored user ID %s, got %+v", uid, repo.items)
		}
	})
}

func TestSubmitFeedback_SecurityAndValidation(t *testing.T) {
	authSvc := &mockAuthService{
		validToken: "valid-token",
		validUser:  &authDto.UserResponse{ID: uuid.New()},
	}
	engine, repo := newFeedbackTestEngine(authSvc, false)

	tests := []struct {
		name       string
		authHeader string
		body       string
		wantCode   int
	}{
		{"invalid bearer token", "Bearer expired-or-bad", `{"text":"Hello feedback"}`, http.StatusUnauthorized},
		{"malformed auth header", "Token valid-token", `{"text":"Hello feedback"}`, http.StatusUnauthorized},
		{"unknown extra field rejected", "", `{"text":"Hello feedback","user_id":"spoof"}`, http.StatusBadRequest},
		{"duplicate json keys rejected", "", `{"text":"one","text":"two"}`, http.StatusBadRequest},
		{"missing text field", "", `{}`, http.StatusBadRequest},
		{"whitespace-only text", "", `{"text":"   "}`, http.StatusBadRequest},
		{"too short text", "", `{"text":"ab"}`, http.StatusBadRequest},
		{"too long text", "", `{"text":"` + strings.Repeat("x", 2001) + `"}`, http.StatusBadRequest},
		{"payload over 8KB rejected", "", `{"text":"` + strings.Repeat("x", 9000) + `"}`, http.StatusRequestEntityTooLarge},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/v1/feedback", bytes.NewBufferString(tc.body))
			req.Header.Set("Content-Type", "application/json")
			if tc.authHeader != "" {
				req.Header.Set("Authorization", tc.authHeader)
			}
			w := httptest.NewRecorder()
			engine.ServeHTTP(w, req)

			if w.Code != tc.wantCode {
				t.Fatalf("expected status %d, got %d: %s", tc.wantCode, w.Code, w.Body.String())
			}
		})
	}

	if len(repo.items) != 0 {
		t.Fatalf("expected 0 stored items on invalid requests, got %d", len(repo.items))
	}
}

func TestSubmitFeedback_RateLimiting(t *testing.T) {
	engine, _ := newFeedbackTestEngine(&mockAuthService{}, true)

	for i := 1; i <= 5; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/feedback", bytes.NewBufferString(`{"text":"Feedback entry"}`))
		req.Header.Set("Content-Type", "application/json")
		req.RemoteAddr = "198.51.100.10:4321"
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, req)

		if w.Code != http.StatusCreated {
			t.Fatalf("request %d expected 201, got %d: %s", i, w.Code, w.Body.String())
		}
	}

	req := httptest.NewRequest(http.MethodPost, "/api/v1/feedback", bytes.NewBufferString(`{"text":"Sixth request"}`))
	req.Header.Set("Content-Type", "application/json")
	req.RemoteAddr = "198.51.100.10:4321"
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, req)

	if w.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 on 6th request, got %d: %s", w.Code, w.Body.String())
	}
}
