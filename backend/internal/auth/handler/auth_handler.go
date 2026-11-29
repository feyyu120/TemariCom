package handler

import (
	"bytes"
	"errors"
	"log"
	"strings"

	"TemariCom/internal/auth/dto"
	"TemariCom/internal/auth/repository"
	"TemariCom/internal/auth/service"
	"TemariCom/internal/middleware/validator"

	"github.com/gofiber/fiber/v3"
)

const maxAuthBodyBytes = 16 * 1024 // 16 KB max payload on auth endpoints

type AuthHandler struct {
	authService service.AuthService
}

func NewAuthHandler(authService service.AuthService) *AuthHandler {
	return &AuthHandler{authService: authService}
}

// GoogleAuth handles Google OpenID Connect authentication: POST /api/v1/auth/google
// Verifies the Google ID token and returns an authenticated session with user profile.
func (h *AuthHandler) GoogleAuth(c fiber.Ctx) error {
	var req dto.GoogleAuthRequest

	// 1. Parse JSON body strictly (rejects oversized payloads, invalid UTF-8, duplicate keys, deep nesting, unknown fields)
	if err := validator.DecodeStrictJSON(c.Body(), &req, maxAuthBodyBytes, validator.DefaultMaxJSONDepth); err != nil {
		if errors.Is(err, validator.ErrPayloadTooLarge) {
			return c.Status(fiber.StatusRequestEntityTooLarge).JSON(fiber.Map{
				"success": false,
				"error":   "Request payload exceeds maximum allowed size",
			})
		}
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body format",
		})
	}

	req.Normalize()

	// 2. Validate request payload
	if valErrors := validator.ValidateStruct(req); len(valErrors) > 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success":           false,
			"error":             "Validation failed",
			"validation_errors": valErrors,
		})
	}

	// 3. Extract client metadata
	ip := c.IP()
	userAgent := c.Get("User-Agent")

	// 4. Authenticate via Google OIDC
	authSession, err := h.authService.ContinueWithGoogle(c.Context(), req, ip, userAgent)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrGoogleClientNotConfigured):
			log.Printf("[AuthHandler.GoogleAuth] Google OAuth client is not configured")
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"success": false,
				"error":   "Google authentication is currently unavailable.",
			})

		case errors.Is(err, service.ErrInvalidGoogleToken):
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   "Google authentication token is invalid or expired. Please sign in again.",
			})

		case errors.Is(err, service.ErrGoogleEmailUnverified):
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   "Google email address is not verified.",
			})

		case errors.Is(err, service.ErrAccountSuspended),
			errors.Is(err, service.ErrAccountBanned),
			errors.Is(err, service.ErrAccountDeactivated):
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})

		case errors.Is(err, service.ErrGoogleAccountMismatch):
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"success": false,
				"error":   "This email address is already linked to a different Google account.",
			})
		}

		log.Printf("[AuthHandler.GoogleAuth] Error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "An unexpected error occurred during Google sign-in. Please try again.",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"message": "Authentication successful",
		"data":    authSession,
	})
}

// Me validates the active session token and returns current user data: GET /api/v1/auth/me
func (h *AuthHandler) Me(c fiber.Ctx) error {
	authHeader := c.Get("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}

	if token == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Missing or invalid session authorization token",
		})
	}

	user, err := h.authService.ValidateSession(c.Context(), token)
	if err != nil {
		if errors.Is(err, repository.ErrSessionNotFound) ||
			errors.Is(err, repository.ErrUserNotFound) {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   "Session has expired or was revoked",
			})
		}

		if errors.Is(err, service.ErrAccountSuspended) ||
			errors.Is(err, service.ErrAccountBanned) ||
			errors.Is(err, service.ErrAccountDeactivated) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		}

		log.Printf("[AuthHandler.Me] Error validating session: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to validate session",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    user,
	})
}

// Logout revokes the current session: POST /api/v1/auth/logout
func (h *AuthHandler) Logout(c fiber.Ctx) error {
	authHeader := c.Get("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}

	if token == "" && len(bytes.TrimSpace(c.Body())) > 0 {
		var body dto.LogoutRequest
		if err := validator.DecodeStrictJSON(c.Body(), &body, maxAuthBodyBytes, validator.DefaultMaxJSONDepth); err != nil {
			if errors.Is(err, validator.ErrPayloadTooLarge) {
				return c.Status(fiber.StatusRequestEntityTooLarge).JSON(fiber.Map{
					"success": false,
					"error":   "Request payload exceeds maximum allowed size",
				})
			}
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"success": false,
				"error":   "Invalid request body format",
			})
		}
		if valErrors := validator.ValidateStruct(body); len(valErrors) > 0 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"success":           false,
				"error":             "Validation failed",
				"validation_errors": valErrors,
			})
		}
		token = strings.TrimSpace(body.SessionToken)
	}

	if token == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Missing session token to logout",
		})
	}

	if err := h.authService.Logout(c.Context(), token); err != nil {
		log.Printf("[AuthHandler.Logout] Error revoking session: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to revoke session",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"message": "Logged out successfully",
	})
}
