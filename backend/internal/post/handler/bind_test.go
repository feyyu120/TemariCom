package handler_test

import (
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"testing"

	"TemariCom/internal/post"
	"TemariCom/internal/post/dto"

	"github.com/gofiber/fiber/v3"
)

func TestGenerateUploadURL_JSONBinding(t *testing.T) {
	app := fiber.New()

	app.Post("/test-upload-url", func(c fiber.Ctx) error {
		var req dto.GenerateUploadURLRequest
		if err := c.Bind().Body(&req); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"success": false,
				"error":   "Invalid request body",
				"detail":  err.Error(),
			})
		}
		return c.Status(fiber.StatusOK).JSON(fiber.Map{"success": true, "req": req})
	})

	testBodies := []struct {
		name         string
		jsonBody     string
		expectStatus int
	}{
		{
			name:         "Valid file_name and content_type without file_size",
			jsonBody:     `{"file_name":"test.jpg","content_type":"image/jpeg"}`,
			expectStatus: 200,
		},
		{
			name:         "Null file_size sent from JS null",
			jsonBody:     `{"file_name":"test.jpg","content_type":"image/jpeg","file_size":null}`,
			expectStatus: 200,
		},
	}

	for _, tc := range testBodies {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest("POST", "/test-upload-url", bytes.NewBufferString(tc.jsonBody))
			req.Header.Set("Content-Type", "application/json")
			resp, err := app.Test(req)
			if err != nil {
				t.Fatalf("request failed: %v", err)
			}
			if resp.StatusCode != tc.expectStatus {
				buf := new(bytes.Buffer)
				buf.ReadFrom(resp.Body)
				t.Errorf("[%s] expected status %d, got %d. Body: %s", tc.name, tc.expectStatus, resp.StatusCode, buf.String())
			}
		})
	}
}

func TestPostRoutes_HealthAndAuthGuards(t *testing.T) {
	app := fiber.New()
	api := app.Group("/api/v1")
	post.RegisterRoutes(api, nil, nil, nil)

	// Static /posts/health must resolve directly and not collide with /posts/:id.
	healthReq := httptest.NewRequest("GET", "/api/v1/posts/health", nil)
	healthResp, err := app.Test(healthReq)
	if err != nil {
		t.Fatalf("health request failed: %v", err)
	}
	if healthResp.StatusCode != 200 {
		t.Fatalf("expected /api/v1/posts/health 200, got %d", healthResp.StatusCode)
	}
	var payload map[string]string
	if err := json.NewDecoder(healthResp.Body).Decode(&payload); err != nil {
		t.Fatalf("decode health payload: %v", err)
	}
	if payload["module"] != "post" || payload["status"] != "ok" {
		t.Fatalf("unexpected health payload: %+v", payload)
	}

	// Protected POST /api/v1/posts must reject missing session tokens cleanly.
	createReq := httptest.NewRequest("POST", "/api/v1/posts", bytes.NewBufferString(`{"title":"hello","post_type":"other","category":"lecture_note"}`))
	createReq.Header.Set("Content-Type", "application/json")
	createResp, err := app.Test(createReq)
	if err != nil {
		t.Fatalf("create request failed: %v", err)
	}
	if createResp.StatusCode != 401 {
		t.Fatalf("expected 401 without session token, got %d", createResp.StatusCode)
	}
}
