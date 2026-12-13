package handler_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"TemariCom/internal/middleware"
	"TemariCom/internal/modules/auth/dto"
	"TemariCom/internal/modules/auth/handler"
	"TemariCom/internal/modules/auth/model"
	"TemariCom/internal/modules/auth/repository"
	"TemariCom/internal/modules/auth/service"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type stubAuthService struct {
	googleFn   func(ctx context.Context, req dto.GoogleAuthRequest, ip, userAgent string) (*dto.AuthSessionResponse, error)
	validateFn func(ctx context.Context, sessionToken string) (*dto.UserResponse, error)
	logoutFn   func(ctx context.Context, sessionToken string) error
}

func (s *stubAuthService) ContinueWithGoogle(ctx context.Context, req dto.GoogleAuthRequest, ip, userAgent string) (*dto.AuthSessionResponse, error) {
	if s.googleFn != nil {
		return s.googleFn(ctx, req, ip, userAgent)
	}
	return &dto.AuthSessionResponse{
		SessionToken: "tok",
		User:         dto.UserResponse{ID: uuid.New(), AccountStatus: "active"},
	}, nil
}

func (s *stubAuthService) ValidateSession(ctx context.Context, sessionToken string) (*dto.UserResponse, error) {
	if s.validateFn != nil {
		return s.validateFn(ctx, sessionToken)
	}
	return &dto.UserResponse{ID: uuid.New(), AccountStatus: "active"}, nil
}

func (s *stubAuthService) Logout(ctx context.Context, sessionToken string) error {
	if s.logoutFn != nil {
		return s.logoutFn(ctx, sessionToken)
	}
	return nil
}

func (s *stubAuthService) GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]model.Session, error) {
	return nil, nil
}

func setupAuthTestApp(svc service.AuthService, withRateLimit bool) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := handler.NewAuthHandler(svc)
	g := r.Group("/api/v1/auth")
	if withRateLimit {
		g.POST("/google", middleware.AuthRateLimiter(), h.GoogleAuth)
		g.GET("/me", middleware.SessionEndpointRateLimiter(), h.Me)
		g.POST("/logout", middleware.SessionEndpointRateLimiter(), h.Logout)
	} else {
		g.POST("/google", h.GoogleAuth)
		g.GET("/me", h.Me)
		g.POST("/logout", h.Logout)
	}
	return r
}

func performAuthTestRequest(r http.Handler, req *http.Request) *httptest.ResponseRecorder {
	if req.RemoteAddr == "" {
		req.RemoteAddr = "192.0.2.1:1234"
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestGoogleAuthStrictInputAndStatusMapping(t *testing.T) {
	t.Run("strict JSON rejection", func(t *testing.T) {
		app := setupAuthTestApp(&stubAuthService{}, false)

		cases := []struct {
			name       string
			body       []byte
			wantStatus int
		}{
			{"unknown field", []byte(`{"id_token":"a.b.c","extra":1}`), http.StatusBadRequest},
			{"duplicate key", []byte(`{"id_token":"a.b.c","id_token":"d.e.f"}`), http.StatusBadRequest},
			{"invalid utf-8", []byte("{\"id_token\":\"\xff\"}"), http.StatusBadRequest},
			{"oversized payload", []byte(`{"id_token":"` + strings.Repeat("a", 17*1024) + `"}`), http.StatusRequestEntityTooLarge},
			{"empty object fails validation", []byte(`{}`), http.StatusBadRequest},
			{"code without code_verifier fails validation", []byte(`{"code":"abc"}`), http.StatusBadRequest},
			{"code_verifier without code fails validation", []byte(`{"code_verifier":"` + strings.Repeat("a", 43) + `"}`), http.StatusBadRequest},
			{"short code_verifier fails validation", []byte(`{"code":"abc","code_verifier":"short"}`), http.StatusBadRequest},
		}

		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", bytes.NewReader(tc.body))
				req.Header.Set("Content-Type", "application/json")
				resp := performAuthTestRequest(app, req)
				if resp.Code != tc.wantStatus {
					t.Fatalf("expected status %d, got %d", tc.wantStatus, resp.Code)
				}
			})
		}
	})

	t.Run("maps account status and google mismatch errors", func(t *testing.T) {
		errCases := []struct {
			svcErr     error
			wantStatus int
		}{
			{service.ErrInvalidGoogleToken, http.StatusUnauthorized},
			{service.ErrGoogleEmailUnverified, http.StatusForbidden},
			{service.ErrAccountSuspended, http.StatusForbidden},
			{service.ErrAccountBanned, http.StatusForbidden},
			{service.ErrAccountDeactivated, http.StatusForbidden},
			{service.ErrGoogleAccountMismatch, http.StatusConflict},
			{service.ErrGoogleClientNotConfigured, http.StatusServiceUnavailable},
		}

		for _, tc := range errCases {
			app := setupAuthTestApp(&stubAuthService{
				googleFn: func(ctx context.Context, req dto.GoogleAuthRequest, ip, userAgent string) (*dto.AuthSessionResponse, error) {
					return nil, tc.svcErr
				},
			}, false)
			req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", strings.NewReader(`{"id_token":"a.b.c"}`))
			req.Header.Set("Content-Type", "application/json")
			resp := performAuthTestRequest(app, req)
			if resp.Code != tc.wantStatus {
				t.Fatalf("err=%v expected %d, got %d", tc.svcErr, tc.wantStatus, resp.Code)
			}
		}
	})

	t.Run("valid PKCE payload succeeds", func(t *testing.T) {
		app := setupAuthTestApp(&stubAuthService{}, false)
		payload := map[string]string{
			"code":          "4/0testcode",
			"code_verifier": strings.Repeat("a", 43),
			"redirect_uri":  "temaricom://auth",
		}
		b, _ := json.Marshal(payload)
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", bytes.NewReader(b))
		req.Header.Set("Content-Type", "application/json")
		resp := performAuthTestRequest(app, req)
		if resp.Code != http.StatusOK {
			t.Fatalf("expected 200 OK, got %d", resp.Code)
		}
	})
}

func TestMeAndRateLimiting(t *testing.T) {
	t.Run("Me maps expired and blocked account errors", func(t *testing.T) {
		cases := []struct {
			err        error
			wantStatus int
		}{
			{repository.ErrSessionNotFound, http.StatusUnauthorized},
			{repository.ErrUserNotFound, http.StatusUnauthorized},
			{service.ErrAccountSuspended, http.StatusForbidden},
			{service.ErrAccountBanned, http.StatusForbidden},
			{service.ErrAccountDeactivated, http.StatusForbidden},
		}
		for _, tc := range cases {
			app := setupAuthTestApp(&stubAuthService{
				validateFn: func(ctx context.Context, token string) (*dto.UserResponse, error) {
					return nil, tc.err
				},
			}, false)
			req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/me", nil)
			req.Header.Set("Authorization", "Bearer validtoken")
			resp := performAuthTestRequest(app, req)
			if resp.Code != tc.wantStatus {
				t.Fatalf("err=%v expected %d, got %d", tc.err, tc.wantStatus, resp.Code)
			}
		}
	})

	t.Run("rate limits POST /google at 5/min without blocking /me", func(t *testing.T) {
		app := setupAuthTestApp(&stubAuthService{}, true)

		// /me should allow >5 requests without hitting the login limiter
		for i := 0; i < 8; i++ {
			req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/me", nil)
			req.Header.Set("Authorization", "Bearer tok")
			resp := performAuthTestRequest(app, req)
			if resp.Code != http.StatusOK {
				t.Fatalf("expected /me call %d to return 200, got %d", i+1, resp.Code)
			}
		}

		// /google enforces 5/min limit
		for i := 0; i < 5; i++ {
			req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", strings.NewReader(`{"id_token":"a.b.c"}`))
			req.Header.Set("Content-Type", "application/json")
			resp := performAuthTestRequest(app, req)
			if resp.Code != http.StatusOK {
				t.Fatalf("expected /google call %d to return 200, got %d", i+1, resp.Code)
			}
		}

		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", strings.NewReader(`{"id_token":"a.b.c"}`))
		req.Header.Set("Content-Type", "application/json")
		resp := performAuthTestRequest(app, req)
		if resp.Code != http.StatusTooManyRequests {
			t.Fatalf("expected 429 on 6th /google request, got %d", resp.Code)
		}
	})
}

func TestLogoutStrictJSONAndBearer(t *testing.T) {
	app := setupAuthTestApp(&stubAuthService{}, false)

	// Rejects unknown field in body
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/logout", strings.NewReader(`{"session_token":"abc","unknown":true}`))
	req.Header.Set("Content-Type", "application/json")
	resp := performAuthTestRequest(app, req)
	if resp.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for unknown field on logout, got %d", resp.Code)
	}

	// Succeeds with Bearer token
	req2 := httptest.NewRequest(http.MethodPost, "/api/v1/auth/logout", nil)
	req2.Header.Set("Authorization", "Bearer abc")
	resp2 := performAuthTestRequest(app, req2)
	if resp2.Code != http.StatusOK {
		t.Fatalf("expected 200 on Bearer logout, got %d", resp2.Code)
	}
}
