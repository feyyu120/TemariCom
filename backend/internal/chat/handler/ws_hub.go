package handler

import (
	"encoding/json"
	"log"
	"sync"

	"TemariCom/internal/chat/dto"

	"github.com/gofiber/contrib/v3/websocket/event"
	"github.com/google/uuid"
)

// WSHub manages active WebSocket connections per user, supporting multiple devices
type WSHub struct {
	mu          sync.RWMutex
	connections map[uuid.UUID]map[*event.Websocket]struct{}
}

func NewWSHub() *WSHub {
	return &WSHub{
		connections: make(map[uuid.UUID]map[*event.Websocket]struct{}),
	}
}

// Register adds a socket connection for a user
func (h *WSHub) Register(userID uuid.UUID, kws *event.Websocket) {
	h.mu.Lock()
	defer h.mu.Unlock()

	if _, exists := h.connections[userID]; !exists {
		h.connections[userID] = make(map[*event.Websocket]struct{})
	}
	h.connections[userID][kws] = struct{}{}
}

// Unregister removes a socket connection for a user
func (h *WSHub) Unregister(userID uuid.UUID, kws *event.Websocket) {
	h.mu.Lock()
	defer h.mu.Unlock()

	if userConns, exists := h.connections[userID]; exists {
		delete(userConns, kws)
		if len(userConns) == 0 {
			delete(h.connections, userID)
		}
	}
}

// IsUserOnline returns true if the user has at least one active connection
func (h *WSHub) IsUserOnline(userID uuid.UUID) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()

	conns, exists := h.connections[userID]
	return exists && len(conns) > 0
}

// SendToUser emits a typed JSON event to all connected devices of a specific user
func (h *WSHub) SendToUser(userID uuid.UUID, eventType string, payload any) {
	h.mu.RLock()
	userConns, exists := h.connections[userID]
	if !exists || len(userConns) == 0 {
		h.mu.RUnlock()
		return
	}

	// Copy pointers under read lock
	conns := make([]*event.Websocket, 0, len(userConns))
	for kws := range userConns {
		conns = append(conns, kws)
	}
	h.mu.RUnlock()

	eventMsg := dto.WSEvent{
		Type:    eventType,
		Payload: payload,
	}

	data, err := json.Marshal(eventMsg)
	if err != nil {
		log.Printf("[WSHub] Failed to marshal event %s: %v", eventType, err)
		return
	}

	for _, kws := range conns {
		if kws != nil && kws.IsAlive() {
			kws.Emit(data, event.TextMessage)
		}
	}
}

// SendToUsers emits an event to a list of users
func (h *WSHub) SendToUsers(userIDs []uuid.UUID, eventType string, payload any) {
	for _, uid := range userIDs {
		h.SendToUser(uid, eventType, payload)
	}
}

// SendToUsersExcept emits an event to a list of users, excluding a specific user (e.g. the sender)
func (h *WSHub) SendToUsersExcept(userIDs []uuid.UUID, exceptUserID uuid.UUID, eventType string, payload any) {
	for _, uid := range userIDs {
		if uid != exceptUserID {
			h.SendToUser(uid, eventType, payload)
		}
	}
}
