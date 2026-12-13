package handler

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	"TemariCom/internal/modules/profile/repository"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func (h *ProfileHandler) requireAuthUserID(c *gin.Context) (uuid.UUID, error) {
	return h.extractAuthUser(c)
}

func parseConnectionTargetID(c *gin.Context) (uuid.UUID, error) {
	targetID, err := uuid.Parse(c.Param("id"))
	if err != nil || targetID == uuid.Nil {
		return uuid.Nil, errors.New("invalid user ID format")
	}
	return targetID, nil
}

func parsePageLimit(c *gin.Context) (int, int) {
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

func writeConnectionError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, repository.ErrCannotConnectSelf),
		errors.Is(err, repository.ErrInvalidConnectionDirection):
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
	case errors.Is(err, repository.ErrCannotAcceptOwnRequest),
		errors.Is(err, repository.ErrCannotDeclineOwnRequest):
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
	case errors.Is(err, repository.ErrUserNotFound),
		errors.Is(err, repository.ErrConnectionRequestNotFound),
		errors.Is(err, repository.ErrConnectionNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	case errors.Is(err, repository.ErrConnectionAlreadyAccepted):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	default:
		log.Printf("[PROFILE-CONNECTION] unexpected error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "connection operation failed"})
	}
}

// SendConnectionRequest handles POST /api/v1/profile/connections/request/:id
func (h *ProfileHandler) SendConnectionRequest(c *gin.Context) {
	requesterID, err := h.requireAuthUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	recipientID, err := parseConnectionTargetID(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	resp, err := h.profileService.SendConnectionRequest(c.Request.Context(), requesterID, recipientID)
	if err != nil {
		writeConnectionError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// AcceptConnectionRequest handles POST /api/v1/profile/connections/accept/:id
func (h *ProfileHandler) AcceptConnectionRequest(c *gin.Context) {
	recipientID, err := h.requireAuthUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	requesterID, err := parseConnectionTargetID(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	resp, err := h.profileService.AcceptConnectionRequest(c.Request.Context(), recipientID, requesterID)
	if err != nil {
		writeConnectionError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// DeclineConnectionRequest handles POST /api/v1/profile/connections/decline/:id
func (h *ProfileHandler) DeclineConnectionRequest(c *gin.Context) {
	recipientID, err := h.requireAuthUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	requesterID, err := parseConnectionTargetID(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	resp, err := h.profileService.DeclineConnectionRequest(c.Request.Context(), recipientID, requesterID)
	if err != nil {
		writeConnectionError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// CancelConnectionRequest handles DELETE /api/v1/profile/connections/request/:id
func (h *ProfileHandler) CancelConnectionRequest(c *gin.Context) {
	requesterID, err := h.requireAuthUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	recipientID, err := parseConnectionTargetID(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	resp, err := h.profileService.CancelConnectionRequest(c.Request.Context(), requesterID, recipientID)
	if err != nil {
		writeConnectionError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// RemoveConnection handles DELETE /api/v1/profile/connections/:id
func (h *ProfileHandler) RemoveConnection(c *gin.Context) {
	userID, err := h.requireAuthUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	targetID, err := parseConnectionTargetID(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	resp, err := h.profileService.RemoveConnection(c.Request.Context(), userID, targetID)
	if err != nil {
		writeConnectionError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// GetConnectionStatus handles GET /api/v1/profile/:id/connection-status
func (h *ProfileHandler) GetConnectionStatus(c *gin.Context) {
	viewerID, err := h.requireAuthUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	targetID, err := parseConnectionTargetID(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	resp, err := h.profileService.GetConnectionStatus(c.Request.Context(), viewerID, targetID)
	if err != nil {
		writeConnectionError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// ListConnections handles GET /api/v1/profile/connections?user_id=<uuid>&page=&limit=
func (h *ProfileHandler) ListConnections(c *gin.Context) {
	callerID, err := h.requireAuthUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	targetUserID := callerID
	if rawUserID := strings.TrimSpace(c.Query("user_id")); rawUserID != "" {
		parsed, pErr := uuid.Parse(rawUserID)
		if pErr != nil || parsed == uuid.Nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid user_id query parameter"})
			return
		}
		targetUserID = parsed
	}

	page, limit := parsePageLimit(c)
	resp, err := h.profileService.ListConnections(c.Request.Context(), targetUserID, page, limit)
	if err != nil {
		writeConnectionError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// ListConnectionRequests handles GET /api/v1/profile/connections/requests?direction=incoming|outgoing&page=&limit=
func (h *ProfileHandler) ListConnectionRequests(c *gin.Context) {
	userID, err := h.requireAuthUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	direction := strings.TrimSpace(c.DefaultQuery("direction", "incoming"))
	page, limit := parsePageLimit(c)
	resp, err := h.profileService.ListConnectionRequests(c.Request.Context(), userID, direction, page, limit)
	if err != nil {
		writeConnectionError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}
