package validators

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"reflect"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/go-playground/validator/v10"
)

const (
	DefaultMaxJSONDepth = 32
)

var (
	ErrPayloadTooLarge  = errors.New("request payload exceeds maximum allowed size")
	ErrInvalidUTF8      = errors.New("request body contains invalid UTF-8")
	ErrDuplicateJSONKey = errors.New("request JSON contains duplicate object keys")
	ErrJSONTooDeep      = errors.New("request JSON exceeds maximum nesting depth")
	ErrMalformedJSON    = errors.New("malformed or invalid JSON request body")
)

var validate *validator.Validate

var (
	phoneRegex        = regexp.MustCompile(`^\+?[0-9\s\-()]{7,20}$`)
	usernameRegex     = regexp.MustCompile(`^[a-zA-Z0-9_-]+$`)
	pkceVerifierRegex = regexp.MustCompile(`^[A-Za-z0-9\-._~]+$`)
)

func init() {
	validate = validator.New()

	// Use JSON tag names in error messages instead of struct field names
	validate.RegisterTagNameFunc(func(fld reflect.StructField) string {
		name := strings.SplitN(fld.Tag.Get("json"), ",", 2)[0]
		if name == "-" {
			return ""
		}
		return name
	})

	// Custom validator for international phone numbers
	_ = validate.RegisterValidation("phone", func(fl validator.FieldLevel) bool {
		return phoneRegex.MatchString(fl.Field().String())
	})

	// Custom validator for username characters (alphanumeric, underscores, hyphens)
	_ = validate.RegisterValidation("username", func(fl validator.FieldLevel) bool {
		return usernameRegex.MatchString(fl.Field().String())
	})

	// Custom validator for RFC 7636 PKCE code_verifier unreserved characters
	_ = validate.RegisterValidation("pkce_verifier", func(fl validator.FieldLevel) bool {
		return pkceVerifierRegex.MatchString(fl.Field().String())
	})

	// Custom validator for OAuth redirect URIs (supports HTTPS, localhost HTTP, and native mobile deep links)
	_ = validate.RegisterValidation("redirect_uri", func(fl validator.FieldLevel) bool {
		raw := strings.TrimSpace(fl.Field().String())
		if raw == "" || strings.ContainsAny(raw, " \t\r\n") {
			return false
		}
		u, err := url.Parse(raw)
		if err != nil || u.Scheme == "" || u.User != nil {
			return false
		}
		if strings.EqualFold(u.Scheme, "http") || strings.EqualFold(u.Scheme, "https") {
			return u.Host != ""
		}
		return true
	})
}

// FieldError represents a specific field-level validation failure.
type FieldError struct {
	Field   string `json:"field"`
	Tag     string `json:"tag"`
	Message string `json:"message"`
}

// ValidationErrors is a slice of FieldErrors implementing the error interface.
type ValidationErrors []FieldError

func (v ValidationErrors) Error() string {
	var msgs []string
	for _, err := range v {
		msgs = append(msgs, err.Message)
	}
	return strings.Join(msgs, "; ")
}

// ValidateStruct validates any struct and returns a list of human-friendly FieldError objects.
func ValidateStruct(s any) ValidationErrors {
	err := validate.Struct(s)
	if err == nil {
		return nil
	}

	var errors ValidationErrors
	if valErrors, ok := err.(validator.ValidationErrors); ok {
		for _, e := range valErrors {
			errors = append(errors, FieldError{
				Field:   e.Field(),
				Tag:     e.Tag(),
				Message: formatErrorMessage(e),
			})
		}
	} else {
		errors = append(errors, FieldError{
			Field:   "general",
			Tag:     "invalid",
			Message: err.Error(),
		})
	}

	return errors
}

// DecodeStrictJSON enforces payload bounds, valid UTF-8, nesting depth, unique object keys,
// single root object (no trailing tokens or top-level null), and DisallowUnknownFields.
func DecodeStrictJSON(data []byte, dst any, maxBytes int, maxDepth int) error {
	if maxBytes > 0 && len(data) > maxBytes {
		return ErrPayloadTooLarge
	}
	return decodeJSON(data, dst, maxDepth, true, true)
}

// BindJSON reads a bounded JSON payload from r and decodes it with strict UTF-8,
// nesting depth, unique key, and single-root-value validation while ignoring optional extra fields.
func BindJSON(r io.Reader, dst any, maxBytes int64) error {
	if maxBytes <= 0 {
		maxBytes = 55 * 1024 * 1024
	}
	data, err := ReadBoundedBody(r, maxBytes)
	if err != nil {
		return err
	}
	return decodeJSON(data, dst, 64, false, false)
}

// ReadBoundedBody reads at most maxBytes from r, returning ErrPayloadTooLarge if exceeded.
func ReadBoundedBody(r io.Reader, maxBytes int64) ([]byte, error) {
	if r == nil {
		return nil, nil
	}
	if maxBytes <= 0 {
		return io.ReadAll(r)
	}
	data, err := io.ReadAll(io.LimitReader(r, maxBytes+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > maxBytes {
		return nil, ErrPayloadTooLarge
	}
	return data, nil
}

type jsonFrame struct {
	isObj     bool
	expectKey bool
	keys      map[string]struct{}
}

func decodeJSON(data []byte, dst any, maxDepth int, disallowUnknown bool, requireObjectRoot bool) error {
	if maxDepth <= 0 {
		maxDepth = DefaultMaxJSONDepth
	}

	if !utf8.Valid(data) {
		return ErrInvalidUTF8
	}

	trimmed := bytes.TrimSpace(data)
	if len(trimmed) == 0 {
		return ErrMalformedJSON
	}

	if hasUnpairedSurrogateEscape(trimmed) {
		return ErrInvalidUTF8
	}

	if err := validateJSONTokens(trimmed, maxDepth, requireObjectRoot); err != nil {
		return err
	}

	dec := json.NewDecoder(bytes.NewReader(trimmed))
	if disallowUnknown {
		dec.DisallowUnknownFields()
	}

	if err := dec.Decode(dst); err != nil {
		return fmt.Errorf("%w: %v", ErrMalformedJSON, err)
	}

	if _, err := dec.Token(); err != io.EOF {
		return ErrMalformedJSON
	}

	return nil
}

func validateJSONTokens(data []byte, maxDepth int, requireObjectRoot bool) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.UseNumber()

	var stack []jsonFrame
	rootSeen := false

	for {
		tok, err := dec.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return fmt.Errorf("%w: %v", ErrMalformedJSON, err)
		}

		if len(stack) == 0 {
			if rootSeen {
				return ErrMalformedJSON
			}
			rootSeen = true

			delim, ok := tok.(json.Delim)
			if requireObjectRoot && (!ok || delim != '{') {
				return ErrMalformedJSON
			}
			if ok {
				if delim == '{' {
					stack = append(stack, jsonFrame{isObj: true, expectKey: true, keys: make(map[string]struct{})})
				} else if delim == '[' {
					stack = append(stack, jsonFrame{isObj: false})
				} else {
					return ErrMalformedJSON
				}
				if len(stack) > maxDepth {
					return ErrJSONTooDeep
				}
			}
			continue
		}

		top := &stack[len(stack)-1]
		if top.isObj {
			if delim, ok := tok.(json.Delim); ok && delim == '}' {
				stack = stack[:len(stack)-1]
				if len(stack) > 0 && stack[len(stack)-1].isObj {
					stack[len(stack)-1].expectKey = true
				}
				continue
			}

			if top.expectKey {
				key, ok := tok.(string)
				if !ok {
					return ErrMalformedJSON
				}
				if _, exists := top.keys[key]; exists {
					return fmt.Errorf("%w: %q", ErrDuplicateJSONKey, key)
				}
				top.keys[key] = struct{}{}
				top.expectKey = false
				continue
			}

			if delim, ok := tok.(json.Delim); ok {
				switch delim {
				case '{':
					stack = append(stack, jsonFrame{isObj: true, expectKey: true, keys: make(map[string]struct{})})
				case '[':
					stack = append(stack, jsonFrame{isObj: false})
				default:
					return ErrMalformedJSON
				}
				if len(stack) > maxDepth {
					return ErrJSONTooDeep
				}
			} else {
				top.expectKey = true
			}
		} else {
			if delim, ok := tok.(json.Delim); ok {
				switch delim {
				case ']':
					stack = stack[:len(stack)-1]
					if len(stack) > 0 && stack[len(stack)-1].isObj {
						stack[len(stack)-1].expectKey = true
					}
				case '{':
					stack = append(stack, jsonFrame{isObj: true, expectKey: true, keys: make(map[string]struct{})})
					if len(stack) > maxDepth {
						return ErrJSONTooDeep
					}
				case '[':
					stack = append(stack, jsonFrame{isObj: false})
					if len(stack) > maxDepth {
						return ErrJSONTooDeep
					}
				default:
					return ErrMalformedJSON
				}
			}
		}
	}

	if !rootSeen || len(stack) != 0 {
		return ErrMalformedJSON
	}

	return nil
}

// hasUnpairedSurrogateEscape rejects JSON unicode escapes in the UTF-16 surrogate range
// that aren't properly paired, which encoding/json would otherwise coerce to U+FFFD.
func hasUnpairedSurrogateEscape(data []byte) bool {
	inString := false
	for i := 0; i < len(data); i++ {
		b := data[i]
		if !inString {
			if b == '"' {
				inString = true
			}
			continue
		}
		if b == '"' {
			inString = false
			continue
		}
		if b != '\\' {
			continue
		}
		if i+1 >= len(data) {
			return false
		}
		if data[i+1] != 'u' {
			i++
			continue
		}
		if i+5 >= len(data) {
			return false
		}
		cp, ok := parseHex4(data[i+2 : i+6])
		if !ok {
			return false
		}
		if cp >= 0xD800 && cp <= 0xDBFF {
			// High surrogate must be immediately followed by \uDC00..\uDFFF
			if i+11 >= len(data) || data[i+6] != '\\' || data[i+7] != 'u' {
				return true
			}
			low, ok := parseHex4(data[i+8 : i+12])
			if !ok || low < 0xDC00 || low > 0xDFFF {
				return true
			}
			i += 11
			continue
		}
		if cp >= 0xDC00 && cp <= 0xDFFF {
			return true
		}
		i += 5
	}
	return false
}

func parseHex4(b []byte) (uint16, bool) {
	if len(b) < 4 {
		return 0, false
	}
	var v uint16
	for i := 0; i < 4; i++ {
		c := b[i]
		v <<= 4
		switch {
		case c >= '0' && c <= '9':
			v |= uint16(c - '0')
		case c >= 'a' && c <= 'f':
			v |= uint16(c - 'a' + 10)
		case c >= 'A' && c <= 'F':
			v |= uint16(c - 'A' + 10)
		default:
			return 0, false
		}
	}
	return v, true
}

// formatErrorMessage generates user-friendly validation messages.
func formatErrorMessage(e validator.FieldError) string {
	field := e.Field()
	switch e.Tag() {
	case "required":
		return fmt.Sprintf("%s is required", field)
	case "required_with":
		return fmt.Sprintf("%s is required when %s is provided", field, e.Param())
	case "required_without":
		return fmt.Sprintf("%s is required when %s is not provided", field, e.Param())
	case "email":
		return fmt.Sprintf("%s must be a valid email address", field)
	case "min":
		return fmt.Sprintf("%s must be at least %s characters long", field, e.Param())
	case "max":
		return fmt.Sprintf("%s must be at most %s characters long", field, e.Param())
	case "phone":
		return fmt.Sprintf("%s must be a valid phone number", field)
	case "username":
		return fmt.Sprintf("%s can only contain letters, numbers, underscores, and hyphens", field)
	case "pkce_verifier":
		return fmt.Sprintf("%s must contain only valid PKCE unreserved characters", field)
	case "redirect_uri":
		return fmt.Sprintf("%s must be a valid redirect URI", field)
	case "alphanum":
		return fmt.Sprintf("%s must contain only alphanumeric characters", field)
	case "len":
		return fmt.Sprintf("%s must be exactly %s characters long", field, e.Param())
	default:
		return fmt.Sprintf("%s failed validation on '%s'", field, e.Tag())
	}
}
