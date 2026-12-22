package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/notification/dto"
	"TemariCom/internal/modules/notification/repository"
	"TemariCom/internal/modules/notification/service"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

const (
	wsUserIDLocalKey  = "notif_ws_user_id"
	maxWSMessageBytes = 4096
	wsMsgWindow       = 10 * time.Second
	wsMaxMsgsWindow   = 30
)

var notifWSUpgrader = websocket.Upgrader{
	ReadBufferSize:  4096,
	WriteBufferSize: 4096,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type socketRateLimiter struct {
	mu          sync.Mutex
	windowStart time.Time
	count       int
}

func (r *socketRateLimiter) allow() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	now := time.Now()
	if r.windowStart.IsZero() || now.Sub(r.windowStart) >= wsMsgWindow {
		r.windowStart = now
		r.count = 1
		return true
	}
	if r.count >= wsMaxMsgsWindow {
		return false
	}
	r.count++
	return true
}

type NotificationHandler struct {
	service     service.NotificationService
	authService authService.AuthService
	hub         *WSHub
}

func NewNotificationHandler(
	svc service.NotificationService,
	authSvc authService.AuthService,
	hub *WSHub,
) *NotificationHandler {
	return &NotificationHandler{
		service:     svc,
		authService: authSvc,
		hub:         hub,
	}
}

func (h *NotificationHandler) extractAuthUser(c *gin.Context) (uuid.UUID, error) {
	authHeader := c.GetHeader("Authorization")
	if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
		return uuid.Nil, errors.New("missing or malformed authorization header")
	}
	token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	if token == "" {
		return uuid.Nil, errors.New("empty session token")
	}
	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil || user == nil {
		return uuid.Nil, errors.New("invalid or expired session")
	}
	return user.ID, nil
}

// ListNotifications returns cursor-paginated notifications + unread badge count.
func (h *NotificationHandler) ListNotifications(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	limit := 20
	if rawLimit := c.Query("limit"); rawLimit != "" {
		if parsed, parseErr := strconv.Atoi(rawLimit); parseErr == nil {
			limit = parsed
		}
	}
	cursor := strings.TrimSpace(c.Query("cursor"))
	unreadOnly := strings.EqualFold(c.Query("unread_only"), "true") || c.Query("unread_only") == "1"

	resp, err := h.service.ListNotifications(c.Request.Context(), userID, limit, cursor, unreadOnly)
	if err != nil {
		if errors.Is(err, dto.ErrInvalidCursor) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid cursor parameter"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to load notifications"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetUnreadCount returns the user's current unread notification badge count.
func (h *NotificationHandler) GetUnreadCount(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	count, err := h.service.GetUnreadCount(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch unread count"})
		return
	}

	c.JSON(http.StatusOK, dto.UnreadCountResponse{UnreadCount: count})
}

// MarkAsRead marks a single notification owned by the authenticated user as read and syncs connected devices.
func (h *NotificationHandler) MarkAsRead(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	notificationID, err := uuid.Parse(c.Param("id"))
	if err != nil || notificationID == uuid.Nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid notification id"})
		return
	}

	unreadCount, err := h.service.MarkAsRead(c.Request.Context(), notificationID, userID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "notification not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to mark notification read"})
		return
	}

	c.JSON(http.StatusOK, dto.MarkReadResponse{
		Success:     true,
		UnreadCount: unreadCount,
	})
}

// MarkAllAsRead marks all unread notifications for the authenticated user as read and syncs connected devices.
func (h *NotificationHandler) MarkAllAsRead(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	unreadCount, err := h.service.MarkAllAsRead(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to mark all notifications read"})
		return
	}

	c.JSON(http.StatusOK, dto.MarkReadResponse{
		Success:     true,
		UnreadCount: unreadCount,
	})
}

// RegisterPushToken upserts the authenticated user's mobile FCM device token.
func (h *NotificationHandler) RegisterPushToken(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	var req dto.RegisterPushTokenRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	if err := h.service.RegisterPushToken(c.Request.Context(), userID, req.Token, req.Platform, req.DeviceID); err != nil {
		if errors.Is(err, service.ErrInvalidPushToken) || errors.Is(err, service.ErrInvalidPushPlatform) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to register push token"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

// UnregisterPushToken removes the device token for the authenticated user on logout or account switch.
func (h *NotificationHandler) UnregisterPushToken(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	var req dto.UnregisterPushTokenRequest
	_ = c.ShouldBindJSON(&req)
	token := strings.TrimSpace(req.Token)
	if token == "" {
		token = strings.TrimSpace(c.Query("token"))
	}

	if err := h.service.UnregisterPushToken(c.Request.Context(), userID, token); err != nil {
		if errors.Is(err, service.ErrInvalidPushToken) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to unregister push token"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

func isWebSocketUpgradeRequest(r *http.Request) bool {
	if !strings.EqualFold(r.Header.Get("Upgrade"), "websocket") {
		return false
	}
	for _, token := range strings.Split(r.Header.Get("Connection"), ",") {
		if strings.EqualFold(strings.TrimSpace(token), "upgrade") {
			return true
		}
	}
	return false
}

// WSUpgradeMiddleware authenticates notification WebSocket connections before upgrading HTTP -> WS.
func (h *NotificationHandler) WSUpgradeMiddleware(c *gin.Context) {
	if !isWebSocketUpgradeRequest(c.Request) {
		c.AbortWithStatusJSON(http.StatusUpgradeRequired, gin.H{"error": "websocket upgrade required"})
		return
	}

	var token string
	if authHeader := c.GetHeader("Authorization"); strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	if token == "" {
		token = strings.TrimSpace(c.Query("token"))
	}
	if token == "" {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing authentication token"})
		return
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil || user == nil {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired session"})
		return
	}

	c.Set(wsUserIDLocalKey, user.ID.String())
	c.Next()
}

// WSConnectionHandler upgrades authenticated notification WebSocket connections and handles client frames.
func (h *NotificationHandler) WSConnectionHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		var userID uuid.UUID
		var err error
		if rawVal, exists := c.Get(wsUserIDLocalKey); exists {
			switch val := rawVal.(type) {
			case uuid.UUID:
				userID = val
			case string:
				userID, err = uuid.Parse(val)
			default:
				err = errors.New("missing websocket user local")
			}
		} else {
			err = errors.New("missing websocket user local")
		}
		if err != nil || userID == uuid.Nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthenticated websocket session"})
			return
		}

		conn, err := notifWSUpgrader.Upgrade(c.Writer, c.Request, nil)
		if err != nil {
			return
		}

		client := NewWSClient(conn)
		conn.SetReadLimit(maxWSMessageBytes + 4096)
		_ = conn.SetReadDeadline(time.Now().Add(wsReadIdleTimeout))
		conn.SetPongHandler(func(string) error {
			return conn.SetReadDeadline(time.Now().Add(wsReadIdleTimeout))
		})

		limiter := &socketRateLimiter{}
		h.hub.Register(userID, client)
		go client.WritePump()
		h.hub.EnqueueHandshakeSync(userID, client)

		defer func() {
			h.hub.Unregister(userID, client)
			client.Close()
		}()

		for {
			msgType, data, readErr := conn.ReadMessage()
			if readErr != nil {
				return
			}
			_ = conn.SetReadDeadline(time.Now().Add(wsReadIdleTimeout))

			if msgType != websocket.TextMessage && msgType != websocket.BinaryMessage {
				continue
			}

			if len(data) > maxWSMessageBytes {
				h.hub.SendToSocket(client, dto.EventError, gin.H{"message": "message size exceeds limit"})
				continue
			}
			if !limiter.allow() {
				h.hub.SendToSocket(client, dto.EventError, gin.H{"message": "rate limit exceeded"})
				continue
			}

			var incoming dto.IncomingWSEvent
			if err := json.Unmarshal(data, &incoming); err != nil {
				h.hub.SendToSocket(client, dto.EventError, gin.H{"message": "invalid json payload"})
				continue
			}

			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)

			switch incoming.Type {
			case dto.EventPing:
				h.hub.SendToSocket(client, dto.EventPong, gin.H{"ts": time.Now().UTC()})
			case dto.EventMarkRead:
				rawID, _ := incoming.Payload["notification_id"].(string)
				notifID, parseErr := uuid.Parse(strings.TrimSpace(rawID))
				if parseErr != nil || notifID == uuid.Nil {
					h.hub.SendToSocket(client, dto.EventError, gin.H{"message": "invalid notification_id"})
					cancel()
					continue
				}
				if _, err := h.service.MarkAsRead(ctx, notifID, userID); err != nil {
					h.hub.SendToSocket(client, dto.EventError, gin.H{"message": "failed to mark notification read"})
				}
			case dto.EventMarkAllRead:
				if _, err := h.service.MarkAllAsRead(ctx, userID); err != nil {
					h.hub.SendToSocket(client, dto.EventError, gin.H{"message": "failed to mark all notifications read"})
				}
			default:
				h.hub.SendToSocket(client, dto.EventError, gin.H{"message": "unsupported notification event type"})
			}

			cancel()
		}
	}
}
