package server_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"TemariCom/internal/apperr"
	"TemariCom/internal/config"
	"TemariCom/internal/response"
	"TemariCom/internal/server"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
)

func init() {
	gin.SetMode(gin.TestMode)
}

func newTestServer(t *testing.T, cfg *config.Config) *server.Server {
	t.Helper()
	srv := server.New(cfg, nil, nil)
	t.Cleanup(func() {
		_ = srv.Shutdown(context.Background())
	})
	return srv
}

func TestNewServer_RegistersModuleHealthRoutes(t *testing.T) {
	srv := newTestServer(t, &config.Config{
		AppEnv:             "development",
		Port:               "3000",
		CORSAllowedOrigins: []string{"http://localhost:8081"},
	})

	routes := []struct {
		path   string
		module string
	}{
		{"/api/v1/auth/health", "auth"},
		{"/api/v1/notifications/health", "notification"},
		{"/api/v1/profile/health", "profile"},
		{"/api/v1/chat/health", "chat"},
		{"/api/v1/lost-found/health", "lostfound"},
		{"/api/v1/marketplace/health", "marketplace"},
		{"/api/v1/institutions/health", "institution"},
		{"/api/v1/posts/health", "post"},
		{"/api/v1/tutor/health", "tutor"},
		{"/api/v1/feedback/health", "feedback"},
	}

	for _, tc := range routes {
		t.Run(tc.module, func(t *testing.T) {
			w := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, tc.path, nil)
			srv.Engine.ServeHTTP(w, req)

			if w.Code != http.StatusOK {
				t.Fatalf("expected 200 on %s, got %d", tc.path, w.Code)
			}
			var payload map[string]string
			if err := json.Unmarshal(w.Body.Bytes(), &payload); err != nil {
				t.Fatalf("decode response failed: %v", err)
			}
			if payload["module"] != tc.module || payload["status"] != "ok" {
				t.Fatalf("unexpected health payload: %+v", payload)
			}
		})
	}
}

func TestNewServer_ErrorHandlerAndClientIP(t *testing.T) {
	srv := newTestServer(t, &config.Config{
		AppEnv:             "development",
		CORSAllowedOrigins: []string{"http://localhost:8081"},
	})

	srv.Engine.GET("/test-not-found", response.Wrap(func(c *gin.Context) error {
		return apperr.NotFound("Missing item")
	}))
	srv.Engine.GET("/test-internal", response.Wrap(func(c *gin.Context) error {
		return errors.New("sensitive sql stack detail")
	}))
	srv.Engine.GET("/test-ip", func(c *gin.Context) {
		c.String(http.StatusOK, c.ClientIP())
	})
	srv.Engine.POST("/test-json", response.Wrap(func(c *gin.Context) error {
		var dst struct {
			Name string `json:"name"`
		}
		if err := validators.BindJSON(c.Request.Body, &dst, 0); err != nil {
			return apperr.BadRequest("Invalid JSON")
		}
		c.JSON(http.StatusOK, dst)
		return nil
	}))

	t.Run("maps apperr cleanly", func(t *testing.T) {
		w := httptest.NewRecorder()
		srv.Engine.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/test-not-found", nil))
		if w.Code != http.StatusNotFound {
			t.Fatalf("expected 404, got %d", w.Code)
		}
	})

	t.Run("hides internal error message", func(t *testing.T) {
		w := httptest.NewRecorder()
		srv.Engine.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/test-internal", nil))
		if w.Code != http.StatusInternalServerError {
			t.Fatalf("expected 500, got %d", w.Code)
		}
		var body map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if body["error"] != "Internal server error" {
			t.Fatalf("unexpected error payload: %+v", body)
		}
	})

	t.Run("strict JSON decoder rejects duplicate keys", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/test-json", bytes.NewBufferString(`{"name":"a","name":"b"}`))
		req.Header.Set("Content-Type", "application/json")
		srv.Engine.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for duplicate key JSON, got %d", w.Code)
		}
	})

	t.Run("ignores forwarded header and uses direct peer client IP", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/test-ip", nil)
		req.RemoteAddr = "192.0.2.1:1234"
		req.Header.Set("X-Forwarded-For", "203.0.113.50")
		srv.Engine.ServeHTTP(w, req)
		if w.Body.String() != "192.0.2.1" {
			t.Fatalf("expected peer 192.0.2.1 to ignore X-Forwarded-For, got %q", w.Body.String())
		}
	})

	t.Run("websocket endpoints enforce 426 and 401 behind global middleware", func(t *testing.T) {
		for _, path := range []string{"/ws/chat", "/ws/notifications", "/api/v1/chat/ws", "/api/v1/notifications/ws"} {
			w := httptest.NewRecorder()
			srv.Engine.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
			if w.Code != http.StatusUpgradeRequired {
				t.Fatalf("expected 426 on non-upgrade GET %s, got %d", path, w.Code)
			}

			w2 := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, path, nil)
			req.Header.Set("Upgrade", "websocket")
			req.Header.Set("Connection", "Upgrade")
			srv.Engine.ServeHTTP(w2, req)
			if w2.Code != http.StatusUnauthorized {
				t.Fatalf("expected 401 on unauthenticated upgrade GET %s, got %d", path, w2.Code)
			}
		}
	})
}

func TestNewServer_CORSUsesConfigAndDefaultsSafely(t *testing.T) {
	t.Run("configured origin with trailing slash allows only matching browser origin", func(t *testing.T) {
		srv := newTestServer(t, &config.Config{
			AppEnv:             "production",
			CORSAllowedOrigins: []string{"https://www.temaricom.tech/"},
		})

		reqAllowed := httptest.NewRequest(http.MethodOptions, "/api/v1/auth/health", nil)
		reqAllowed.Header.Set("Origin", "https://www.temaricom.tech")
		reqAllowed.Header.Set("Access-Control-Request-Method", "GET")
		wAllowed := httptest.NewRecorder()
		srv.Engine.ServeHTTP(wAllowed, reqAllowed)
		if got := wAllowed.Header().Get("Access-Control-Allow-Origin"); got != "https://www.temaricom.tech" {
			t.Fatalf("expected Access-Control-Allow-Origin https://www.temaricom.tech, got %q", got)
		}

		reqBlocked := httptest.NewRequest(http.MethodGet, "/api/v1/auth/health", nil)
		reqBlocked.Header.Set("Origin", "https://evil.example.com")
		wBlocked := httptest.NewRecorder()
		srv.Engine.ServeHTTP(wBlocked, reqBlocked)
		if got := wBlocked.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Fatalf("expected disallowed origin to have empty Access-Control-Allow-Origin, got %q", got)
		}
	})

	t.Run("empty or production wildcard CORS falls back to https://www.temaricom.tech instead of wildcard", func(t *testing.T) {
		for _, origins := range [][]string{nil, {"*"}} {
			srv := newTestServer(t, &config.Config{
				AppEnv:             "production",
				CORSAllowedOrigins: origins,
			})

			reqBlocked := httptest.NewRequest(http.MethodGet, "/api/v1/auth/health", nil)
			reqBlocked.Header.Set("Origin", "https://evil.example.com")
			wBlocked := httptest.NewRecorder()
			srv.Engine.ServeHTTP(wBlocked, reqBlocked)
			if got := wBlocked.Header().Get("Access-Control-Allow-Origin"); got != "" {
				t.Fatalf("origins=%v: expected untrusted origin blocked, got %q", origins, got)
			}

			reqDefault := httptest.NewRequest(http.MethodGet, "/api/v1/auth/health", nil)
			reqDefault.Header.Set("Origin", "https://www.temaricom.tech")
			wDefault := httptest.NewRecorder()
			srv.Engine.ServeHTTP(wDefault, reqDefault)
			if got := wDefault.Header().Get("Access-Control-Allow-Origin"); got != "https://www.temaricom.tech" {
				t.Fatalf("origins=%v: expected default origin allowed, got %q", origins, got)
			}
		}
	})
}
