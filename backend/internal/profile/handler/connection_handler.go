package handler

import (
	"errors"
	"log"
	"strconv"
	"strings"

	"TemariCom/internal/profile/repository"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

func (h *ProfileHandler) requireAuthUserID(c fiber.Ctx) (uuid.UUID, error) {
	return h.extractAuthUser(c)
}

func parseConnectionTargetID(c fiber.Ctx) (uuid.UUID, error) {
	targetID, err := uuid.Parse(c.Params("id"))
	if err != nil || targetID == uuid.Nil {
		return uuid.Nil, errors.New("invalid user ID format")
	}
	return targetID, nil
}

func parsePageLimit(c fiber.Ctx) (int, int) {
	page := 1
	limit := 20
	if rawPage := c.Query("page"); rawPage != "" {
		if p, err := strconv.Atoi(rawPage); err == nil && p > 0 {
			page = p
		}
	}
	if rawLimit := c.Query("limit"); rawLimit != "" {
		if l, err := strconv.Atoi(rawLimit); err == nil && l > 0 && l <= 50 {
			limit = l
		}
	}
	return page, limit
}

func writeConnectionError(c fiber.Ctx, err error) error {
	switch {
	case errors.Is(err, repository.ErrCannotConnectSelf),
		errors.Is(err, repository.ErrInvalidConnectionDirection):
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	case errors.Is(err, repository.ErrCannotAcceptOwnRequest),
		errors.Is(err, repository.ErrCannotDeclineOwnRequest):
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": err.Error()})
	case errors.Is(err, repository.ErrUserNotFound),
		errors.Is(err, repository.ErrConnectionRequestNotFound),
		errors.Is(err, repository.ErrConnectionNotFound):
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
	case errors.Is(err, repository.ErrConnectionAlreadyAccepted):
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error()})
	default:
		log.Printf("[PROFILE-CONNECTION] unexpected error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "connection operation failed"})
	}
}

// SendConnectionRequest handles POST /api/v1/profile/connections/request/:id
func (h *ProfileHandler) SendConnectionRequest(c fiber.Ctx) error {
	requesterID, err := h.requireAuthUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}
	recipientID, err := parseConnectionTargetID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}
	resp, err := h.profileService.SendConnectionRequest(c.Context(), requesterID, recipientID)
	if err != nil {
		return writeConnectionError(c, err)
	}
	return c.JSON(resp)
}

// AcceptConnectionRequest handles POST /api/v1/profile/connections/accept/:id
func (h *ProfileHandler) AcceptConnectionRequest(c fiber.Ctx) error {
	recipientID, err := h.requireAuthUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}
	requesterID, err := parseConnectionTargetID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}
	resp, err := h.profileService.AcceptConnectionRequest(c.Context(), recipientID, requesterID)
	if err != nil {
		return writeConnectionError(c, err)
	}
	return c.JSON(resp)
}

// DeclineConnectionRequest handles POST /api/v1/profile/connections/decline/:id
func (h *ProfileHandler) DeclineConnectionRequest(c fiber.Ctx) error {
	recipientID, err := h.requireAuthUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}
	requesterID, err := parseConnectionTargetID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}
	resp, err := h.profileService.DeclineConnectionRequest(c.Context(), recipientID, requesterID)
	if err != nil {
		return writeConnectionError(c, err)
	}
	return c.JSON(resp)
}

// CancelConnectionRequest handles DELETE /api/v1/profile/connections/request/:id
func (h *ProfileHandler) CancelConnectionRequest(c fiber.Ctx) error {
	requesterID, err := h.requireAuthUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}
	recipientID, err := parseConnectionTargetID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}
	resp, err := h.profileService.CancelConnectionRequest(c.Context(), requesterID, recipientID)
	if err != nil {
		return writeConnectionError(c, err)
	}
	return c.JSON(resp)
}

// RemoveConnection handles DELETE /api/v1/profile/connections/:id
func (h *ProfileHandler) RemoveConnection(c fiber.Ctx) error {
	userID, err := h.requireAuthUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}
	targetID, err := parseConnectionTargetID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}
	resp, err := h.profileService.RemoveConnection(c.Context(), userID, targetID)
	if err != nil {
		return writeConnectionError(c, err)
	}
	return c.JSON(resp)
}

// GetConnectionStatus handles GET /api/v1/profile/:id/connection-status
func (h *ProfileHandler) GetConnectionStatus(c fiber.Ctx) error {
	viewerID, err := h.requireAuthUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}
	targetID, err := parseConnectionTargetID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}
	resp, err := h.profileService.GetConnectionStatus(c.Context(), viewerID, targetID)
	if err != nil {
		return writeConnectionError(c, err)
	}
	return c.JSON(resp)
}

// ListConnections handles GET /api/v1/profile/connections?user_id=<uuid>&page=&limit=
func (h *ProfileHandler) ListConnections(c fiber.Ctx) error {
	callerID, err := h.requireAuthUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}

	targetUserID := callerID
	if rawUserID := strings.TrimSpace(c.Query("user_id")); rawUserID != "" {
		parsed, pErr := uuid.Parse(rawUserID)
		if pErr != nil || parsed == uuid.Nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid user_id query parameter"})
		}
		targetUserID = parsed
	}

	page, limit := parsePageLimit(c)
	resp, err := h.profileService.ListConnections(c.Context(), targetUserID, page, limit)
	if err != nil {
		return writeConnectionError(c, err)
	}
	return c.JSON(resp)
}

// ListConnectionRequests handles GET /api/v1/profile/connections/requests?direction=incoming|outgoing&page=&limit=
func (h *ProfileHandler) ListConnectionRequests(c fiber.Ctx) error {
	userID, err := h.requireAuthUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}

	direction := strings.TrimSpace(c.Query("direction", "incoming"))
	page, limit := parsePageLimit(c)
	resp, err := h.profileService.ListConnectionRequests(c.Context(), userID, direction, page, limit)
	if err != nil {
		return writeConnectionError(c, err)
	}
	return c.JSON(resp)
}
