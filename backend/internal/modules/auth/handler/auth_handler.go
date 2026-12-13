package handler

import (
	"bytes"
	"errors"
	"log"
	"net/http"
	"strings"

	"TemariCom/internal/modules/auth/dto"
	"TemariCom/internal/modules/auth/repository"
	"TemariCom/internal/modules/auth/service"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
)

const maxAuthBodyBytes = 16 * 1024 // 16 KB max payload on auth endpoints

type AuthHandler struct {
	authService service.AuthService
}

func NewAuthHandler(authService service.AuthService) *AuthHandler {
	return &AuthHandler{authService: authService}
}

func writeStrictJSONError(c *gin.Context, err error) {
	if errors.Is(err, validators.ErrPayloadTooLarge) {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{
			"success": false,
			"error":   "Request payload exceeds maximum allowed size",
		})
		return
	}
	c.JSON(http.StatusBadRequest, gin.H{
		"success": false,
		"error":   "Invalid request body format",
	})
}

// GoogleAuth handles Google OpenID Connect authentication: POST /api/v1/auth/google
// Verifies the Google ID token and returns an authenticated session with user profile.
func (h *AuthHandler) GoogleAuth(c *gin.Context) {
	bodyBytes, err := validators.ReadBoundedBody(c.Request.Body, maxAuthBodyBytes)
	if err != nil {
		writeStrictJSONError(c, err)
		return
	}

	var req dto.GoogleAuthRequest

	// 1. Parse JSON body strictly (rejects oversized payloads, invalid UTF-8, duplicate keys, deep nesting, unknown fields)
	if err := validators.DecodeStrictJSON(bodyBytes, &req, maxAuthBodyBytes, validators.DefaultMaxJSONDepth); err != nil {
		writeStrictJSONError(c, err)
		return
	}

	req.Normalize()

	// 2. Validate request payload
	if valErrors := validators.ValidateStruct(req); len(valErrors) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success":           false,
			"error":             "Validation failed",
			"validation_errors": valErrors,
		})
		return
	}

	// 3. Extract client metadata
	ip := c.ClientIP()
	userAgent := c.GetHeader("User-Agent")

	// 4. Authenticate via Google OIDC
	authSession, err := h.authService.ContinueWithGoogle(c.Request.Context(), req, ip, userAgent)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrGoogleClientNotConfigured):
			log.Printf("[AuthHandler.GoogleAuth] Google OAuth client is not configured")
			c.JSON(http.StatusServiceUnavailable, gin.H{
				"success": false,
				"error":   "Google authentication is currently unavailable.",
			})
			return

		case errors.Is(err, service.ErrInvalidGoogleToken):
			c.JSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "Google authentication token is invalid or expired. Please sign in again.",
			})
			return

		case errors.Is(err, service.ErrGoogleEmailUnverified):
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "Google email address is not verified.",
			})
			return

		case errors.Is(err, service.ErrAccountSuspended),
			errors.Is(err, service.ErrAccountBanned),
			errors.Is(err, service.ErrAccountDeactivated):
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return

		case errors.Is(err, service.ErrGoogleAccountMismatch):
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"error":   "This email address is already linked to a different Google account.",
			})
			return
		}

		log.Printf("[AuthHandler.GoogleAuth] Error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "An unexpected error occurred during Google sign-in. Please try again.",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Authentication successful",
		"data":    authSession,
	})
}

// Me validates the active session token and returns current user data: GET /api/v1/auth/me
func (h *AuthHandler) Me(c *gin.Context) {
	authHeader := c.GetHeader("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}

	if token == "" {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Missing or invalid session authorization token",
		})
		return
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil {
		if errors.Is(err, repository.ErrSessionNotFound) ||
			errors.Is(err, repository.ErrUserNotFound) {
			c.JSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "Session has expired or was revoked",
			})
			return
		}

		if errors.Is(err, service.ErrAccountSuspended) ||
			errors.Is(err, service.ErrAccountBanned) ||
			errors.Is(err, service.ErrAccountDeactivated) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return
		}

		log.Printf("[AuthHandler.Me] Error validating session: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to validate session",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    user,
	})
}

// Logout revokes the current session: POST /api/v1/auth/logout
func (h *AuthHandler) Logout(c *gin.Context) {
	authHeader := c.GetHeader("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}

	if token == "" && c.Request.Body != nil {
		bodyBytes, err := validators.ReadBoundedBody(c.Request.Body, maxAuthBodyBytes)
		if err != nil {
			writeStrictJSONError(c, err)
			return
		}
		if len(bytes.TrimSpace(bodyBytes)) > 0 {
			var body dto.LogoutRequest
			if err := validators.DecodeStrictJSON(bodyBytes, &body, maxAuthBodyBytes, validators.DefaultMaxJSONDepth); err != nil {
				writeStrictJSONError(c, err)
				return
			}
			if valErrors := validators.ValidateStruct(body); len(valErrors) > 0 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success":           false,
					"error":             "Validation failed",
					"validation_errors": valErrors,
				})
				return
			}
			token = strings.TrimSpace(body.SessionToken)
		}
	}

	if token == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Missing session token to logout",
		})
		return
	}

	if err := h.authService.Logout(c.Request.Context(), token); err != nil {
		log.Printf("[AuthHandler.Logout] Error revoking session: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to revoke session",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Logged out successfully",
	})
}
