package response

import (
	"errors"
	"log"
	"net/http"

	"TemariCom/internal/apperr"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
)

// HandlerFunc defines a route handler that returns an error handled centrally via Error.
type HandlerFunc func(*gin.Context) error

// Wrap adapts an error-returning handler to gin.HandlerFunc without altering custom JSON responses.
func Wrap(fn HandlerFunc) gin.HandlerFunc {
	return func(c *gin.Context) {
		if err := fn(c); err != nil && !c.Writer.Written() {
			Error(c, err)
		}
	}
}

// JSON writes an arbitrary payload with the given HTTP status code.
func JSON(c *gin.Context, status int, payload any) {
	c.JSON(status, payload)
}

// Success writes TemariCom's standard success JSON envelope.
func Success(c *gin.Context, status int, data any, message ...string) {
	body := gin.H{
		"success": true,
	}
	if len(message) > 0 && message[0] != "" {
		body["message"] = message[0]
	}
	if data != nil {
		body["data"] = data
	}
	c.JSON(status, body)
}

// OK writes HTTP 200 with a standard success payload.
func OK(c *gin.Context, data any, message ...string) {
	Success(c, http.StatusOK, data, message...)
}

// Created writes HTTP 201 with a standard success payload.
func Created(c *gin.Context, data any, message ...string) {
	Success(c, http.StatusCreated, data, message...)
}

// Message writes a success payload containing only a human-readable message.
func Message(c *gin.Context, status int, msg string) {
	c.JSON(status, gin.H{
		"success": true,
		"message": msg,
	})
}

// Fail aborts the handler chain and writes TemariCom's standard error JSON envelope without leaking internal causes.
func Fail(c *gin.Context, status int, msg string, details ...any) {
	body := gin.H{
		"success": false,
		"error":   msg,
	}
	if len(details) > 0 && details[0] != nil {
		body["validation_errors"] = details[0]
	}
	c.AbortWithStatusJSON(status, body)
}

// ValidationError serializes field validation errors consistently.
func ValidationError(c *gin.Context, errs validators.ValidationErrors) {
	Fail(c, http.StatusBadRequest, "Validation failed", errs)
}

// Error translates typed AppError, ValidationErrors, Gin errors, or unexpected errors
// into a consistent, safe JSON response.
func Error(c *gin.Context, err error) {
	if err == nil {
		return
	}

	if appErr, ok := apperr.As(err); ok {
		status := appErr.Status
		if status < 400 {
			status = http.StatusInternalServerError
		}
		clientMsg := appErr.Message
		if status >= http.StatusInternalServerError {
			if appErr.Err != nil {
				log.Printf("[Error] %s %s: %v", c.Request.Method, c.Request.URL.Path, appErr.Err)
			}
			if clientMsg == "" {
				clientMsg = "Internal server error"
			}
		}
		if appErr.Details != nil {
			Fail(c, status, clientMsg, appErr.Details)
			return
		}
		Fail(c, status, clientMsg)
		return
	}

	var valErrs validators.ValidationErrors
	if errors.As(err, &valErrs) {
		ValidationError(c, valErrs)
		return
	}

	var ginErr *gin.Error
	if errors.As(err, &ginErr) && ginErr != nil && ginErr.Err != nil && ginErr.Err != err {
		Error(c, ginErr.Err)
		return
	}

	log.Printf("[UnhandledError] %s %s: %v", c.Request.Method, c.Request.URL.Path, err)
	Fail(c, http.StatusInternalServerError, "Internal server error")
}
