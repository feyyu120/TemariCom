package response_test

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"TemariCom/internal/apperr"
	"TemariCom/internal/response"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
)

func TestResponseEnvelopes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()

	r.GET("/ok", func(c *gin.Context) {
		response.OK(c, gin.H{"id": 1}, "Fetched")
	})
	r.POST("/created", func(c *gin.Context) {
		response.Created(c, gin.H{"id": 2})
	})
	r.GET("/not-found", response.Wrap(func(c *gin.Context) error {
		return apperr.NotFound("Post not found")
	}))
	r.GET("/validation", response.Wrap(func(c *gin.Context) error {
		return validators.ValidationErrors{
			{Field: "title", Tag: "required", Message: "title is required"},
		}
	}))
	r.GET("/internal-secret", response.Wrap(func(c *gin.Context) error {
		return apperr.Internal(errors.New("select * from users where secret=123"), "")
	}))
	r.GET("/raw-error", response.Wrap(func(c *gin.Context) error {
		return errors.New("pq: password authentication failed")
	}))

	perform := func(method, path string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, nil)
		r.ServeHTTP(w, req)
		return w
	}

	t.Run("success envelope preserves fields", func(t *testing.T) {
		resp := perform(http.MethodGet, "/ok")
		if resp.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", resp.Code)
		}
		var body map[string]any
		if err := json.Unmarshal(resp.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if body["success"] != true || body["message"] != "Fetched" || body["data"] == nil {
			t.Fatalf("unexpected success body: %+v", body)
		}
	})

	t.Run("created envelope sets 201", func(t *testing.T) {
		resp := perform(http.MethodPost, "/created")
		if resp.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d", resp.Code)
		}
	})

	t.Run("apperr not found maps to 404", func(t *testing.T) {
		resp := perform(http.MethodGet, "/not-found")
		if resp.Code != http.StatusNotFound {
			t.Fatalf("expected 404, got %d", resp.Code)
		}
		var body map[string]any
		if err := json.Unmarshal(resp.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if body["success"] != false || body["error"] != "Post not found" {
			t.Fatalf("unexpected error body: %+v", body)
		}
	})

	t.Run("validation errors serialize field details", func(t *testing.T) {
		resp := perform(http.MethodGet, "/validation")
		if resp.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", resp.Code)
		}
		var body map[string]any
		if err := json.Unmarshal(resp.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if body["success"] != false || body["error"] != "Validation failed" || body["validation_errors"] == nil {
			t.Fatalf("unexpected validation body: %+v", body)
		}
	})

	t.Run("internal errors never leak raw causes", func(t *testing.T) {
		for _, path := range []string{"/internal-secret", "/raw-error"} {
			resp := perform(http.MethodGet, path)
			if resp.Code != http.StatusInternalServerError {
				t.Fatalf("[%s] expected 500, got %d", path, resp.Code)
			}
			var body map[string]any
			if err := json.Unmarshal(resp.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if body["error"] != "Internal server error" {
				t.Fatalf("[%s] leaked internal detail: %+v", path, body)
			}
		}
	})
}
