package handler_test

import (
	"bytes"
	"net/http/httptest"
	"testing"

	"TemariCom/internal/learning/dto"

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
			expectStatus: 200, // Should be 200 if nullable or handled properly!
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
