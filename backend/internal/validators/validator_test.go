package validators_test

import (
	"errors"
	"strings"
	"testing"

	"TemariCom/internal/validators"
)

type samplePayload struct {
	IDToken string         `json:"id_token"`
	Nested  map[string]any `json:"nested,omitempty"`
}

func TestDecodeStrictJSON(t *testing.T) {
	t.Run("valid JSON succeeds", func(t *testing.T) {
		var dst samplePayload
		err := validators.DecodeStrictJSON([]byte(`{"id_token":"abc.def.ghi"}`), &dst, 1024, 32)
		if err != nil {
			t.Fatalf("expected nil error, got %v", err)
		}
		if dst.IDToken != "abc.def.ghi" {
			t.Fatalf("unexpected decoded id_token: %q", dst.IDToken)
		}
	})

	t.Run("rejects unknown fields", func(t *testing.T) {
		var dst samplePayload
		err := validators.DecodeStrictJSON([]byte(`{"id_token":"abc","admin":true}`), &dst, 1024, 32)
		if err == nil {
			t.Fatal("expected error for unknown field")
		}
	})

	t.Run("rejects duplicate keys at top-level and nested", func(t *testing.T) {
		var dst samplePayload
		err := validators.DecodeStrictJSON([]byte(`{"id_token":"a","id_token":"b"}`), &dst, 1024, 32)
		if !errors.Is(err, validators.ErrDuplicateJSONKey) {
			t.Fatalf("expected ErrDuplicateJSONKey, got %v", err)
		}

		err = validators.DecodeStrictJSON([]byte(`{"id_token":"a","nested":{"x":1,"x":2}}`), &dst, 1024, 32)
		if !errors.Is(err, validators.ErrDuplicateJSONKey) {
			t.Fatalf("expected ErrDuplicateJSONKey for nested object, got %v", err)
		}
	})

	t.Run("rejects invalid UTF-8 and unpaired surrogate escapes", func(t *testing.T) {
		var dst samplePayload
		invalidBytes := []byte("{\"id_token\":\"\xff\xfe\"}")
		err := validators.DecodeStrictJSON(invalidBytes, &dst, 1024, 32)
		if !errors.Is(err, validators.ErrInvalidUTF8) {
			t.Fatalf("expected ErrInvalidUTF8, got %v", err)
		}

		err = validators.DecodeStrictJSON([]byte(`{"id_token":"\ud800"}`), &dst, 1024, 32)
		if !errors.Is(err, validators.ErrInvalidUTF8) {
			t.Fatalf("expected ErrInvalidUTF8 for unpaired surrogate, got %v", err)
		}
	})

	t.Run("rejects deep nesting", func(t *testing.T) {
		var dst samplePayload
		deep := `{"nested":` + strings.Repeat(`{"a":`, 35) + `1` + strings.Repeat(`}`, 35) + `}`
		err := validators.DecodeStrictJSON([]byte(deep), &dst, 4096, 32)
		if !errors.Is(err, validators.ErrJSONTooDeep) {
			t.Fatalf("expected ErrJSONTooDeep, got %v", err)
		}
	})

	t.Run("rejects oversized payload", func(t *testing.T) {
		var dst samplePayload
		big := `{"id_token":"` + strings.Repeat("a", 200) + `"}`
		err := validators.DecodeStrictJSON([]byte(big), &dst, 64, 32)
		if !errors.Is(err, validators.ErrPayloadTooLarge) {
			t.Fatalf("expected ErrPayloadTooLarge, got %v", err)
		}
	})

	t.Run("rejects trailing tokens and null root", func(t *testing.T) {
		var dst samplePayload
		if err := validators.DecodeStrictJSON([]byte(`{"id_token":"a"}{}`), &dst, 1024, 32); err == nil {
			t.Fatal("expected error for trailing JSON value")
		}
		if err := validators.DecodeStrictJSON([]byte(`null`), &dst, 1024, 32); err == nil {
			t.Fatal("expected error for top-level null")
		}
	})
}
