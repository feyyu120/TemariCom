package handler

import (
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"sync/atomic"
	"time"

	"TemariCom/internal/modules/chat/dto"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

const (
	defaultChatClientSendBuffer = 256
	chatWSPingInterval          = 30 * time.Second
	chatWSReadIdleTimeout       = 10 * time.Minute
	chatWSWriteTimeout          = 10 * time.Second
)

// WSClient wraps an authenticated WebSocket connection and serializes outbound writes
// through a single writer goroutine to satisfy gorilla/websocket concurrency rules.
type WSClient struct {
	conn      *websocket.Conn
	send      chan []byte
	done      chan struct{}
	closeOnce sync.Once
	closed    atomic.Bool
}

// NewWSClient wraps a live gorilla/websocket connection. Call WritePump in a goroutine to flush writes.
func NewWSClient(conn *websocket.Conn) *WSClient {
	return &WSClient{
		conn: conn,
		send: make(chan []byte, defaultChatClientSendBuffer),
		done: make(chan struct{}),
	}
}

// IsAlive reports whether the client connection is still open.
func (c *WSClient) IsAlive() bool {
	return c != nil && !c.closed.Load()
}

// Emit enqueues a JSON text frame for asynchronous delivery by WritePump.
func (c *WSClient) Emit(data []byte) error {
	if !c.IsAlive() || c.send == nil {
		return fmt.Errorf("closed or uninitialized websocket client")
	}
	select {
	case <-c.done:
		return fmt.Errorf("websocket client closed")
	case c.send <- data:
		return nil
	default:
		return fmt.Errorf("websocket send buffer full")
	}
}

// WritePump serializes outbound WebSocket text frames and periodic keepalive pings.
func (c *WSClient) WritePump() {
	if c == nil || c.conn == nil {
		return
	}
	ticker := time.NewTicker(chatWSPingInterval)
	defer func() {
		ticker.Stop()
		c.Close()
	}()

	for {
		select {
		case <-c.done:
			_ = c.conn.WriteControl(
				websocket.CloseMessage,
				websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""),
				time.Now().Add(chatWSWriteTimeout),
			)
			return
		case msg, ok := <-c.send:
			if !ok {
				return
			}
			_ = c.conn.SetWriteDeadline(time.Now().Add(chatWSWriteTimeout))
			if err := c.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				return
			}
		case <-ticker.C:
			_ = c.conn.SetWriteDeadline(time.Now().Add(chatWSWriteTimeout))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

// Close closes the underlying WebSocket connection and stops WritePump idempotently.
func (c *WSClient) Close() {
	if c == nil {
		return
	}
	c.closeOnce.Do(func() {
		c.closed.Store(true)
		if c.done != nil {
			close(c.done)
		}
		if c.conn != nil {
			_ = c.conn.Close()
		}
	})
}

// WSHub manages active WebSocket connections per user, supporting multiple devices and telemetry.
type WSHub struct {
	mu          sync.RWMutex
	connections map[uuid.UUID]map[*WSClient]struct{}
	metrics     *ChatMetrics
}

func NewWSHub() *WSHub {
	return &WSHub{
		connections: make(map[uuid.UUID]map[*WSClient]struct{}),
		metrics:     NewChatMetrics(),
	}
}

// Metrics returns the active telemetry collector for the hub.
func (h *WSHub) Metrics() *ChatMetrics {
	return h.metrics
}

// Register adds a socket connection for a user and updates telemetry.
func (h *WSHub) Register(userID uuid.UUID, client *WSClient) {
	if client == nil {
		return
	}

	h.mu.Lock()
	defer h.mu.Unlock()

	if _, exists := h.connections[userID]; !exists {
		h.connections[userID] = make(map[*WSClient]struct{})
	}
	h.connections[userID][client] = struct{}{}

	h.metrics.RecordConnection()
}

// Unregister removes a socket connection for a user and updates telemetry.
func (h *WSHub) Unregister(userID uuid.UUID, client *WSClient) {
	if client == nil {
		return
	}

	h.mu.Lock()
	removed := false
	if userConns, exists := h.connections[userID]; exists {
		if _, ok := userConns[client]; ok {
			delete(userConns, client)
			removed = true
		}
		if len(userConns) == 0 {
			delete(h.connections, userID)
		}
	}
	h.mu.Unlock()

	if removed {
		h.metrics.RecordDisconnection()
	}
}

// IsUserOnline returns true if the user has at least one active connection.
func (h *WSHub) IsUserOnline(userID uuid.UUID) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()

	conns, exists := h.connections[userID]
	return exists && len(conns) > 0
}

// SendToUser emits a typed JSON event to all connected devices of a specific user.
func (h *WSHub) SendToUser(userID uuid.UUID, eventType string, payload any) {
	start := time.Now()

	h.mu.RLock()
	userConns, exists := h.connections[userID]
	if !exists || len(userConns) == 0 {
		h.mu.RUnlock()
		return
	}

	// Copy pointers under read lock
	conns := make([]*WSClient, 0, len(userConns))
	for client := range userConns {
		conns = append(conns, client)
	}
	h.mu.RUnlock()

	eventMsg := dto.WSEvent{
		Type:    eventType,
		Payload: payload,
	}

	data, err := json.Marshal(eventMsg)
	if err != nil {
		log.Printf("[WSHub] Failed to marshal event %s: %v", eventType, err)
		h.metrics.RecordDroppedMessage("marshal_error")
		return
	}

	for _, client := range conns {
		if client != nil && client.IsAlive() {
			if err := client.Emit(data); err != nil {
				h.metrics.RecordDroppedMessage("send_buffer_full")
			}
		}
	}

	h.metrics.RecordBroadcast(1, time.Since(start))
}

// SendToUsers emits an event to a list of users, optimized to serialize JSON once.
func (h *WSHub) SendToUsers(userIDs []uuid.UUID, eventType string, payload any) {
	h.broadcastToUsers(userIDs, uuid.Nil, eventType, payload)
}

// SendToUsersExcept emits an event to a list of users, excluding a specific user (e.g. the sender).
func (h *WSHub) SendToUsersExcept(userIDs []uuid.UUID, exceptUserID uuid.UUID, eventType string, payload any) {
	h.broadcastToUsers(userIDs, exceptUserID, eventType, payload)
}

// broadcastToUsers performs atomic payload marshaling and multi-user message distribution.
func (h *WSHub) broadcastToUsers(userIDs []uuid.UUID, exceptUserID uuid.UUID, eventType string, payload any) {
	start := time.Now()

	eventMsg := dto.WSEvent{
		Type:    eventType,
		Payload: payload,
	}

	data, err := json.Marshal(eventMsg)
	if err != nil {
		log.Printf("[WSHub] Failed to marshal broadcast event %s: %v", eventType, err)
		h.metrics.RecordDroppedMessage("marshal_error")
		return
	}

	// Collect all target sockets under a single read lock
	var targetSockets []*WSClient
	participantCount := 0

	h.mu.RLock()
	for _, uid := range userIDs {
		if uid == exceptUserID {
			continue
		}
		participantCount++
		if conns, exists := h.connections[uid]; exists {
			for client := range conns {
				if client != nil {
					targetSockets = append(targetSockets, client)
				}
			}
		}
	}
	h.mu.RUnlock()

	// Emit messages outside the lock to prevent socket I/O from blocking other threads
	for _, client := range targetSockets {
		if client.IsAlive() {
			if err := client.Emit(data); err != nil {
				h.metrics.RecordDroppedMessage("send_buffer_full")
			}
		}
	}

	h.metrics.RecordBroadcast(participantCount, time.Since(start))
}
