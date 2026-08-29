package handler

import (
	"errors"
	"log"

	"TemariCom/internal/auth/dto"
	"TemariCom/internal/auth/repository"
	"TemariCom/internal/auth/service"
	"TemariCom/pkg/validator"

	"github.com/gofiber/fiber/v3"
)

type AuthHandler struct {
	authService service.AuthService
}

func NewAuthHandler(authService service.AuthService) *AuthHandler {
	return &AuthHandler{authService: authService}
}

// Register handles user registration
func (h *AuthHandler) Register(c fiber.Ctx) error {
	var req dto.RegisterRequest

	// 1. Parse JSON body
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body format",
		})
	}

	// 2. Validate request payload using pkg/validator
	if valErrors := validator.ValidateStruct(req); len(valErrors) > 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success":           false,
			"error":             "Validation failed",
			"validation_errors": valErrors,
		})
	}

	// 3. Delegate to business service
	user, err := h.authService.Register(c.Context(), req)
	if err != nil {
		// Handle uniqueness conflicts (409 Conflict)
		if errors.Is(err, repository.ErrDuplicateEmail) ||
			errors.Is(err, repository.ErrDuplicateUsername) ||
			errors.Is(err, repository.ErrDuplicatePhone) {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		}

		// Internal server errors
		log.Printf("[AuthHandler.Register] Internal error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "An unexpected error occurred during registration. Please try again later.",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"message": "User registered successfully",
		"data":    user,
	})
}
