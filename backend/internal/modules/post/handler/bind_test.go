package handler_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"TemariCom/internal/modules/post"
	"TemariCom/internal/modules/post/dto"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
)

func TestGenerateUploadURL_JSONBinding(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()

	r.POST("/test-upload-url", func(c *gin.Context) {
		var req dto.GenerateUploadURLRequest
		if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   "Invalid request body",
				"detail":  err.Error(),
			})
			return
		}
		c.JSON(http.StatusOK, gin.H{"success": true, "req": req})
	})

	testBodies := []struct {
		name         string
		jsonBody     string
		expectStatus int
	}{
		{
			name:         "Valid file_name and content_type without file_size",
			jsonBody:     `{"file_name":"test.jpg","content_type":"image/jpeg"}`,
			expectStatus: http.StatusOK,
		},
		{
			name:         "Null file_size sent from JS null",
			jsonBody:     `{"file_name":"test.jpg","content_type":"image/jpeg","file_size":null}`,
			expectStatus: http.StatusOK,
		},
	}

	for _, tc := range testBodies {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/test-upload-url", bytes.NewBufferString(tc.jsonBody))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.expectStatus {
				t.Errorf("[%s] expected status %d, got %d. Body: %s", tc.name, tc.expectStatus, w.Code, w.Body.String())
			}
		})
	}
}

func TestPostRoutes_HealthAndAuthGuards(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	api := r.Group("/api/v1")
	post.RegisterRoutes(api, nil, nil, nil)

	// Static /posts/health must resolve directly and not collide with /posts/:id.
	healthReq := httptest.NewRequest(http.MethodGet, "/api/v1/posts/health", nil)
	healthResp := httptest.NewRecorder()
	r.ServeHTTP(healthResp, healthReq)
	if healthResp.Code != http.StatusOK {
		t.Fatalf("expected /api/v1/posts/health 200, got %d", healthResp.Code)
	}
	var payload map[string]string
	if err := json.NewDecoder(healthResp.Body).Decode(&payload); err != nil {
		t.Fatalf("decode health payload: %v", err)
	}
	if payload["module"] != "post" || payload["status"] != "ok" {
		t.Fatalf("unexpected health payload: %+v", payload)
	}

	// Protected POST /api/v1/posts must reject missing session tokens cleanly.
	createReq := httptest.NewRequest(http.MethodPost, "/api/v1/posts", bytes.NewBufferString(`{"title":"hello","post_type":"other","category":"lecture_note"}`))
	createReq.Header.Set("Content-Type", "application/json")
	createResp := httptest.NewRecorder()
	r.ServeHTTP(createResp, createReq)
	if createResp.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without session token, got %d", createResp.Code)
	}
}
