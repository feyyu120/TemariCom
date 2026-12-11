package apperr_test

import (
	"errors"
	"net/http"
	"testing"

	"TemariCom/internal/apperr"
)

func TestAppErrorConstructorsAndUnwrap(t *testing.T) {
	rootCause := errors.New("pq: connection refused")
	err := apperr.Internal(rootCause, "Failed to save record")

	if err.Status != http.StatusInternalServerError {
		t.Fatalf("expected status 500, got %d", err.Status)
	}
	if err.Code != apperr.CodeInternal {
		t.Fatalf("expected code %q, got %q", apperr.CodeInternal, err.Code)
	}
	if err.Error() != "Failed to save record" {
		t.Fatalf("expected client message to be preserved, got %q", err.Error())
	}
	if !errors.Is(err, rootCause) {
		t.Fatal("expected wrapped root error to match errors.Is")
	}

	extracted, ok := apperr.As(apperr.FormatInternal("createPost", err, "Could not create post"))
	if !ok || extracted.Status != http.StatusInternalServerError {
		t.Fatalf("expected extracted *AppError with 500, got ok=%v err=%+v", ok, extracted)
	}
}

func TestAppErrorHelpersAndStatus(t *testing.T) {
	cases := []struct {
		name       string
		err        *apperr.AppError
		wantStatus int
		wantCode   apperr.Code
	}{
		{"bad request", apperr.BadRequest("bad input"), http.StatusBadRequest, apperr.CodeBadRequest},
		{"validation", apperr.Validation([]string{"field"}), http.StatusBadRequest, apperr.CodeValidationFailed},
		{"unauthorized", apperr.Unauthorized("sign in"), http.StatusUnauthorized, apperr.CodeUnauthorized},
		{"forbidden", apperr.Forbidden("denied"), http.StatusForbidden, apperr.CodeForbidden},
		{"not found", apperr.NotFound("missing"), http.StatusNotFound, apperr.CodeNotFound},
		{"conflict", apperr.Conflict("duplicate"), http.StatusConflict, apperr.CodeConflict},
		{"too large", apperr.PayloadTooLarge("too big"), http.StatusRequestEntityTooLarge, apperr.CodePayloadTooLarge},
		{"rate limit", apperr.TooManyRequests("slow down"), http.StatusTooManyRequests, apperr.CodeTooManyRequests},
		{"unavailable", apperr.ServiceUnavailable("offline"), http.StatusServiceUnavailable, apperr.CodeServiceUnavailable},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if tc.err.Status != tc.wantStatus || apperr.HTTPStatus(tc.err) != tc.wantStatus {
				t.Fatalf("expected status %d, got %d", tc.wantStatus, tc.err.Status)
			}
			if tc.err.Code != tc.wantCode {
				t.Fatalf("expected code %q, got %q", tc.wantCode, tc.err.Code)
			}
		})
	}

	if got := apperr.HTTPStatus(errors.New("plain")); got != http.StatusInternalServerError {
		t.Fatalf("expected default HTTPStatus 500 for non-AppError, got %d", got)
	}
}
