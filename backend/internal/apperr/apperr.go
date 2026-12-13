package apperr

import (
	"errors"
	"fmt"
	"net/http"
)

// Code identifies a stable, machine-readable application error category.
type Code string

const (
	CodeBadRequest         Code = "BAD_REQUEST"
	CodeValidationFailed   Code = "VALIDATION_FAILED"
	CodeUnauthorized       Code = "UNAUTHORIZED"
	CodeForbidden          Code = "FORBIDDEN"
	CodeNotFound           Code = "NOT_FOUND"
	CodeConflict           Code = "CONFLICT"
	CodePayloadTooLarge    Code = "PAYLOAD_TOO_LARGE"
	CodeTooManyRequests    Code = "TOO_MANY_REQUESTS"
	CodeInternal           Code = "INTERNAL_ERROR"
	CodeServiceUnavailable Code = "SERVICE_UNAVAILABLE"
)

// AppError represents a domain or application error decoupled from the transport layer.
// The wrapped Err stays server-side while Message and Details are safe for clients.
type AppError struct {
	Code    Code
	Message string
	Status  int
	Details any
	Err     error
}

// Error implements the standard error interface without exposing wrapped internal details
// when a client-safe Message is set.
func (e *AppError) Error() string {
	if e == nil {
		return ""
	}
	if e.Message != "" {
		return e.Message
	}
	if e.Err != nil {
		return e.Err.Error()
	}
	return "application error"
}

// Unwrap exposes the underlying error for errors.Is and errors.As checks.
func (e *AppError) Unwrap() error {
	if e == nil {
		return nil
	}
	return e.Err
}

// WithDetails attaches optional structured metadata (such as field validation errors)
// to a copy of the error so callers can inspect or serialize it safely.
func (e *AppError) WithDetails(details any) *AppError {
	if e == nil {
		return nil
	}
	copyErr := *e
	copyErr.Details = details
	return &copyErr
}

// New creates a client-facing AppError with an explicit HTTP status and error code.
func New(status int, code Code, message string) *AppError {
	if status < 400 {
		status = http.StatusInternalServerError
	}
	return &AppError{
		Code:    code,
		Message: message,
		Status:  status,
	}
}

// Wrap wraps an internal error with a safe client-facing message and status code.
func Wrap(err error, status int, code Code, message string) *AppError {
	appErr := New(status, code, message)
	appErr.Err = err
	return appErr
}

func BadRequest(message string) *AppError {
	return New(http.StatusBadRequest, CodeBadRequest, message)
}

func Validation(details any) *AppError {
	return New(http.StatusBadRequest, CodeValidationFailed, "Validation failed").WithDetails(details)
}

func Unauthorized(message string) *AppError {
	return New(http.StatusUnauthorized, CodeUnauthorized, message)
}

func Forbidden(message string) *AppError {
	return New(http.StatusForbidden, CodeForbidden, message)
}

func NotFound(message string) *AppError {
	return New(http.StatusNotFound, CodeNotFound, message)
}

func Conflict(message string) *AppError {
	return New(http.StatusConflict, CodeConflict, message)
}

func PayloadTooLarge(message string) *AppError {
	return New(http.StatusRequestEntityTooLarge, CodePayloadTooLarge, message)
}

func TooManyRequests(message string) *AppError {
	return New(http.StatusTooManyRequests, CodeTooManyRequests, message)
}

func Internal(err error, message string) *AppError {
	if message == "" {
		message = "Internal server error"
	}
	return Wrap(err, http.StatusInternalServerError, CodeInternal, message)
}

func ServiceUnavailable(message string) *AppError {
	return New(http.StatusServiceUnavailable, CodeServiceUnavailable, message)
}

// As extracts an *AppError from any error chain.
func As(err error) (*AppError, bool) {
	var appErr *AppError
	if errors.As(err, &appErr) && appErr != nil {
		return appErr, true
	}
	return nil, false
}

// HTTPStatus returns the HTTP status code associated with err, defaulting to 500.
func HTTPStatus(err error) int {
	if appErr, ok := As(err); ok {
		return appErr.Status
	}
	return http.StatusInternalServerError
}

// FormatInternal builds a contextual internal AppError while hiding raw causes from clients.
func FormatInternal(op string, err error, clientMessage string) *AppError {
	if err == nil {
		return Internal(nil, clientMessage)
	}
	return Internal(fmt.Errorf("%s: %w", op, err), clientMessage)
}
