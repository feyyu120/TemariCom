package handler

import (
	"errors"
	"strings"

	"TemariCom/internal/apperr"
	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/feedback/dto"
	"TemariCom/internal/modules/feedback/service"
	"TemariCom/internal/response"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const maxFeedbackBodyBytes = 8 * 1024 // 8 KB max payload for feedback submission

// FeedbackHandler handles HTTP endpoints for app feedback submissions.
type FeedbackHandler struct {
	service     service.FeedbackService
	authService authService.AuthService
}

// NewFeedbackHandler constructs a FeedbackHandler.
func NewFeedbackHandler(
	svc service.FeedbackService,
	authSvc authService.AuthService,
) *FeedbackHandler {
	return &FeedbackHandler{
		service:     svc,
		authService: authSvc,
	}
}

func (h *FeedbackHandler) resolveOptionalAuthUser(c *gin.Context) (*uuid.UUID, error) {
	authHeader := strings.TrimSpace(c.GetHeader("Authorization"))
	var token string

	if authHeader != "" {
		if !strings.HasPrefix(authHeader, "Bearer ") {
			return nil, apperr.Unauthorized("Invalid authorization header")
		}
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
		if token == "" {
			return nil, apperr.Unauthorized("Invalid or expired session")
		}
	} else if cookieTok, err := c.Cookie("session_token"); err == nil {
		token = strings.TrimSpace(cookieTok)
	}

	if token == "" {
		return nil, nil
	}

	if h.authService == nil {
		return nil, apperr.Unauthorized("Authentication service unavailable")
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil || user == nil {
		return nil, apperr.Unauthorized("Invalid or expired session")
	}

	id := user.ID
	return &id, nil
}

// SubmitFeedback handles POST /api/v1/feedback.
func (h *FeedbackHandler) SubmitFeedback(c *gin.Context) error {
	userID, err := h.resolveOptionalAuthUser(c)
	if err != nil {
		return err
	}

	bodyBytes, err := validators.ReadBoundedBody(c.Request.Body, maxFeedbackBodyBytes)
	if err != nil {
		if errors.Is(err, validators.ErrPayloadTooLarge) {
			return apperr.PayloadTooLarge("Request payload exceeds maximum allowed size")
		}
		return apperr.BadRequest("Invalid request body")
	}

	var req dto.SubmitFeedbackRequest
	if err := validators.DecodeStrictJSON(bodyBytes, &req, maxFeedbackBodyBytes, validators.DefaultMaxJSONDepth); err != nil {
		if errors.Is(err, validators.ErrPayloadTooLarge) {
			return apperr.PayloadTooLarge("Request payload exceeds maximum allowed size")
		}
		return apperr.BadRequest("Invalid request body format")
	}

	req.Normalize()

	if valErrs := validators.ValidateStruct(&req); len(valErrs) > 0 {
		return valErrs
	}

	created, err := h.service.SubmitFeedback(c.Request.Context(), userID, req)
	if err != nil {
		return err
	}

	response.Created(c, created, "Thank you for your feedback!")
	return nil
}
