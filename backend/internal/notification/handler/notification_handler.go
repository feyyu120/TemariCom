package handler

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"sync"
	"time"

	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/notification/dto"
	"TemariCom/internal/notification/repository"
	"TemariCom/internal/notification/service"

	"github.com/gofiber/contrib/v3/websocket"
	"github.com/gofiber/contrib/v3/websocket/event"
	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

const (
	wsUserIDLocalKey  = "notif_ws_user_id"
	maxWSMessageBytes = 4096
	wsMsgWindow       = 10 * time.Second
	wsMaxMsgsWindow   = 30
)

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

func (h *NotificationHandler) extractAuthUser(c fiber.Ctx) (uuid.UUID, error) {
	authHeader := c.Get("Authorization")
	if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
		return uuid.Nil, errors.New("missing or malformed authorization header")
	}
	token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	if token == "" {
		return uuid.Nil, errors.New("empty session token")
	}
	user, err := h.authService.ValidateSession(c.Context(), token)
	if err != nil || user == nil {
		return uuid.Nil, errors.New("invalid or expired session")
	}
	return user.ID, nil
}

// ListNotifications returns cursor-paginated notifications + unread badge count.
func (h *NotificationHandler) ListNotifications(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}

	limit := 20
	if rawLimit := c.Query("limit"); rawLimit != "" {
		if parsed, parseErr := strconv.Atoi(rawLimit); parseErr == nil {
			limit = parsed
		}
	}
	cursor := strings.TrimSpace(c.Query("cursor"))
	unreadOnly := strings.EqualFold(c.Query("unread_only"), "true") || c.Query("unread_only") == "1"

	resp, err := h.service.ListNotifications(c.Context(), userID, limit, cursor, unreadOnly)
	if err != nil {
		if errors.Is(err, dto.ErrInvalidCursor) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid cursor parameter"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to load notifications"})
	}

	return c.JSON(resp)
}

// GetUnreadCount returns the user's current unread notification badge count.
func (h *NotificationHandler) GetUnreadCount(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}

	count, err := h.service.GetUnreadCount(c.Context(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to fetch unread count"})
	}

	return c.JSON(dto.UnreadCountResponse{UnreadCount: count})
}

// MarkAsRead marks a single notification owned by the authenticated user as read and syncs connected devices.
func (h *NotificationHandler) MarkAsRead(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}

	notificationID, err := uuid.Parse(c.Params("id"))
	if err != nil || notificationID == uuid.Nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid notification id"})
	}

	unreadCount, err := h.service.MarkAsRead(c.Context(), notificationID, userID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "notification not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to mark notification read"})
	}

	return c.JSON(dto.MarkReadResponse{
		Success:     true,
		UnreadCount: unreadCount,
	})
}

// MarkAllAsRead marks all unread notifications for the authenticated user as read and syncs connected devices.
func (h *NotificationHandler) MarkAllAsRead(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": err.Error()})
	}

	unreadCount, err := h.service.MarkAllAsRead(c.Context(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to mark all notifications read"})
	}

	return c.JSON(dto.MarkReadResponse{
		Success:     true,
		UnreadCount: unreadCount,
	})
}

// WSUpgradeMiddleware authenticates notification WebSocket connections before upgrading HTTP -> WS.
func (h *NotificationHandler) WSUpgradeMiddleware(c fiber.Ctx) error {
	if !websocket.IsWebSocketUpgrade(c) {
		return fiber.ErrUpgradeRequired
	}

	var token string
	if authHeader := c.Get("Authorization"); strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	if token == "" {
		token = strings.TrimSpace(c.Query("token"))
	}
	if token == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "missing authentication token"})
	}

	user, err := h.authService.ValidateSession(c.Context(), token)
	if err != nil || user == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "invalid or expired session"})
	}

	c.Locals(wsUserIDLocalKey, user.ID.String())
	return c.Next()
}

// WSConnectionHandler upgrades authenticated notification WebSocket connections and handles client frames.
func (h *NotificationHandler) WSConnectionHandler() fiber.Handler {
	cfg := event.Config{
		PingInterval:    30 * time.Second,
		ReadIdleTimeout: 10 * time.Minute,
		WriteTimeout:    10 * time.Second,
	}

	return event.NewWithConfig(func(kws *event.Websocket) {
		var userID uuid.UUID
		var err error
		switch val := kws.Locals(wsUserIDLocalKey).(type) {
		case uuid.UUID:
			userID = val
		case string:
			userID, err = uuid.Parse(val)
		default:
			err = errors.New("missing websocket user local")
		}
		if err != nil || userID == uuid.Nil {
			_ = h.hub.SendToSocket(kws, dto.EventError, fiber.Map{"message": "unauthenticated websocket session"})
			kws.Close()
			return
		}

		limiter := &socketRateLimiter{}
		h.hub.Register(userID, kws)
		h.hub.EnqueueHandshakeSync(userID, kws)

		kws.On(event.EventMessage, func(ep *event.EventPayload) {
			if len(ep.Data) > maxWSMessageBytes {
				h.hub.SendToSocket(kws, dto.EventError, fiber.Map{"message": "message size exceeds limit"})
				return
			}
			if !limiter.allow() {
				h.hub.SendToSocket(kws, dto.EventError, fiber.Map{"message": "rate limit exceeded"})
				return
			}

			var incoming dto.IncomingWSEvent
			if err := json.Unmarshal(ep.Data, &incoming); err != nil {
				h.hub.SendToSocket(kws, dto.EventError, fiber.Map{"message": "invalid json payload"})
				return
			}

			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()

			switch incoming.Type {
			case dto.EventPing:
				h.hub.SendToSocket(kws, dto.EventPong, fiber.Map{"ts": time.Now().UTC()})
			case dto.EventMarkRead:
				rawID, _ := incoming.Payload["notification_id"].(string)
				notifID, parseErr := uuid.Parse(strings.TrimSpace(rawID))
				if parseErr != nil || notifID == uuid.Nil {
					h.hub.SendToSocket(kws, dto.EventError, fiber.Map{"message": "invalid notification_id"})
					return
				}
				if _, err := h.service.MarkAsRead(ctx, notifID, userID); err != nil {
					h.hub.SendToSocket(kws, dto.EventError, fiber.Map{"message": "failed to mark notification read"})
				}
			case dto.EventMarkAllRead:
				if _, err := h.service.MarkAllAsRead(ctx, userID); err != nil {
					h.hub.SendToSocket(kws, dto.EventError, fiber.Map{"message": "failed to mark all notifications read"})
				}
			default:
				h.hub.SendToSocket(kws, dto.EventError, fiber.Map{"message": "unsupported notification event type"})
			}
		})

		kws.On(event.EventDisconnect, func(ep *event.EventPayload) {
			h.hub.Unregister(userID, kws)
		})

		kws.On(event.EventClose, func(ep *event.EventPayload) {
			h.hub.Unregister(userID, kws)
		})
	}, cfg)
}
