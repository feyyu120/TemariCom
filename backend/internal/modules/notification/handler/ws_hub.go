package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"log"
	"sync"
	"sync/atomic"
	"time"

	"TemariCom/internal/modules/notification/dto"
	"TemariCom/internal/modules/notification/model"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

const (
	defaultHubShards         = 32
	defaultShardQueueSize    = 256
	defaultClientSendBuffer  = 256
	defaultUnreadQueryWindow = 3 * time.Second
	wsPingInterval           = 30 * time.Second
	wsReadIdleTimeout        = 10 * time.Minute
	wsWriteTimeout           = 10 * time.Second
)

// WSClient wraps an authenticated WebSocket connection and serializes outbound writes
// through a single writer goroutine to satisfy gorilla/websocket concurrency rules.
type WSClient struct {
	UUID      string
	conn      *websocket.Conn
	send      chan []byte
	done      chan struct{}
	closeOnce sync.Once
	closed    atomic.Bool
}

// NewWSClient wraps a live gorilla/websocket connection and starts its write loop.
func NewWSClient(conn *websocket.Conn) *WSClient {
	c := &WSClient{
		UUID: uuid.NewString(),
		conn: conn,
		send: make(chan []byte, defaultClientSendBuffer),
		done: make(chan struct{}),
	}
	return c
}

func (c *WSClient) Enqueue(data []byte) error {
	if c == nil || c.closed.Load() || c.send == nil {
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

func (c *WSClient) WritePump() {
	if c == nil || c.conn == nil {
		return
	}
	ticker := time.NewTicker(wsPingInterval)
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
				time.Now().Add(wsWriteTimeout),
			)
			return
		case msg, ok := <-c.send:
			if !ok {
				return
			}
			_ = c.conn.SetWriteDeadline(time.Now().Add(wsWriteTimeout))
			if err := c.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				return
			}
		case <-ticker.C:
			_ = c.conn.SetWriteDeadline(time.Now().Add(wsWriteTimeout))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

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

// UnreadCounter retrieves the authoritative committed unread notification count for a user.
type UnreadCounter interface {
	GetUnreadCount(ctx context.Context, userID uuid.UUID) (int64, error)
}

// EmitFunc sends serialized JSON frames to an active WebSocket client.
type EmitFunc func(client *WSClient, data []byte) error

// HubMetrics captures lock-free telemetry for the notification WebSocket hub.
type HubMetrics struct {
	ActiveConnections atomic.Int64
	EventsDispatched  atomic.Int64
	NewEventsSent     atomic.Int64
	SyncEventsSent    atomic.Int64
	EventsDropped     atomic.Int64
	DispatchErrors    atomic.Int64
}

type dispatchKind int

const (
	dispatchNew dispatchKind = iota
	dispatchSync
)

type dispatchJob struct {
	kind          dispatchKind
	userID        uuid.UUID
	notif         model.Notification
	reason        string
	removedID     *uuid.UUID
	targetSocket  *WSClient
	enqueuedAtUTC time.Time
}

// WSHub manages active notification WebSocket connections per user and
// serializes dispatch jobs through user-sharded worker goroutines so unread counts
// stay strictly ordered per user.
type WSHub struct {
	mu            sync.RWMutex
	connections   map[uuid.UUID]map[*WSClient]struct{}
	unreadCounter UnreadCounter
	emitFn        EmitFunc
	shards        []chan dispatchJob
	stopCh        chan struct{}
	workerCtx     context.Context
	workerCancel  context.CancelFunc
	closed        atomic.Bool
	closeOnce     sync.Once
	wg            sync.WaitGroup
	metrics       HubMetrics
}

func NewWSHub(unreadCounter UnreadCounter) *WSHub {
	return NewWSHubWithOptions(unreadCounter, defaultHubShards, defaultShardQueueSize, defaultEmit)
}

func NewWSHubWithOptions(
	unreadCounter UnreadCounter,
	numShards int,
	queueSize int,
	emitFn EmitFunc,
) *WSHub {
	if numShards <= 0 {
		numShards = defaultHubShards
	}
	if queueSize <= 0 {
		queueSize = defaultShardQueueSize
	}
	if emitFn == nil {
		emitFn = defaultEmit
	}

	ctx, cancel := context.WithCancel(context.Background())
	hub := &WSHub{
		connections:   make(map[uuid.UUID]map[*WSClient]struct{}),
		unreadCounter: unreadCounter,
		emitFn:        emitFn,
		shards:        make([]chan dispatchJob, numShards),
		stopCh:        make(chan struct{}),
		workerCtx:     ctx,
		workerCancel:  cancel,
	}

	for i := 0; i < numShards; i++ {
		ch := make(chan dispatchJob, queueSize)
		hub.shards[i] = ch
		hub.wg.Add(1)
		go hub.runShardWorker(ch)
	}

	return hub
}

func defaultEmit(client *WSClient, data []byte) error {
	if client == nil {
		return fmt.Errorf("nil websocket")
	}
	return client.Enqueue(data)
}

// Register adds a WebSocket connection for userID. Registration is idempotent per socket pointer.
func (h *WSHub) Register(userID uuid.UUID, client *WSClient) {
	if userID == uuid.Nil || client == nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()

	userConns, ok := h.connections[userID]
	if !ok {
		userConns = make(map[*WSClient]struct{})
		h.connections[userID] = userConns
	}
	if _, exists := userConns[client]; exists {
		return
	}
	userConns[client] = struct{}{}
	h.metrics.ActiveConnections.Add(1)
}

// Unregister removes a WebSocket connection idempotently so duplicate disconnect hooks cannot corrupt metrics.
func (h *WSHub) Unregister(userID uuid.UUID, client *WSClient) {
	if userID == uuid.Nil || client == nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()

	userConns, ok := h.connections[userID]
	if !ok {
		return
	}
	if _, exists := userConns[client]; !exists {
		return
	}
	delete(userConns, client)
	h.metrics.ActiveConnections.Add(-1)
	if len(userConns) == 0 {
		delete(h.connections, userID)
	}
}

func (h *WSHub) ActiveConnections() int64 {
	return h.metrics.ActiveConnections.Load()
}

func (h *WSHub) UserConnectionCount(userID uuid.UUID) int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.connections[userID])
}

func (h *WSHub) MetricsSnapshot() HubMetricsSnapshot {
	return HubMetricsSnapshot{
		ActiveConnections: h.metrics.ActiveConnections.Load(),
		EventsDispatched:  h.metrics.EventsDispatched.Load(),
		NewEventsSent:     h.metrics.NewEventsSent.Load(),
		SyncEventsSent:    h.metrics.SyncEventsSent.Load(),
		EventsDropped:     h.metrics.EventsDropped.Load(),
		DispatchErrors:    h.metrics.DispatchErrors.Load(),
	}
}

type HubMetricsSnapshot struct {
	ActiveConnections int64 `json:"active_connections"`
	EventsDispatched  int64 `json:"events_dispatched"`
	NewEventsSent     int64 `json:"new_events_sent"`
	SyncEventsSent    int64 `json:"sync_events_sent"`
	EventsDropped     int64 `json:"events_dropped"`
	DispatchErrors    int64 `json:"dispatch_errors"`
}

func (h *WSHub) EnqueueNew(userID uuid.UUID, notif model.Notification) {
	if userID == uuid.Nil {
		return
	}
	h.enqueue(dispatchJob{
		kind:          dispatchNew,
		userID:        userID,
		notif:         notif,
		enqueuedAtUTC: time.Now().UTC(),
	})
}

func (h *WSHub) EnqueueSync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID) {
	if userID == uuid.Nil {
		return
	}
	var removedCopy *uuid.UUID
	if removedNotificationID != nil {
		id := *removedNotificationID
		removedCopy = &id
	}
	h.enqueue(dispatchJob{
		kind:          dispatchSync,
		userID:        userID,
		reason:        reason,
		removedID:     removedCopy,
		enqueuedAtUTC: time.Now().UTC(),
	})
}

// EnqueueHandshakeSync sends an authoritative unread count sync directly to a newly opened socket,
// ordered on the user's shard with any concurrent notifications committed during handshake.
func (h *WSHub) EnqueueHandshakeSync(userID uuid.UUID, client *WSClient) {
	if userID == uuid.Nil || client == nil {
		return
	}
	h.enqueue(dispatchJob{
		kind:          dispatchSync,
		userID:        userID,
		reason:        "connected",
		targetSocket:  client,
		enqueuedAtUTC: time.Now().UTC(),
	})
}

// SendToSocket emits a lightweight frame directly to one socket (e.g., pong or validation error).
func (h *WSHub) SendToSocket(client *WSClient, eventType string, payload any) bool {
	if client == nil {
		return false
	}
	data, err := json.Marshal(dto.WSEvent{
		Type:    eventType,
		Payload: payload,
	})
	if err != nil {
		h.metrics.DispatchErrors.Add(1)
		return false
	}
	if err := h.emitFn(client, data); err != nil {
		h.metrics.DispatchErrors.Add(1)
		return false
	}
	return true
}

// Shutdown stops shard workers cleanly and drains connected clients up to timeout.
func (h *WSHub) Shutdown(timeout time.Duration) {
	h.closeOnce.Do(func() {
		h.closed.Store(true)
		close(h.stopCh)
		h.workerCancel()

		h.mu.RLock()
		var clients []*WSClient
		for _, userConns := range h.connections {
			for client := range userConns {
				clients = append(clients, client)
			}
		}
		h.mu.RUnlock()

		for _, client := range clients {
			client.Close()
		}
	})

	done := make(chan struct{})
	go func() {
		h.wg.Wait()
		close(done)
	}()

	if timeout <= 0 {
		<-done
		return
	}

	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case <-done:
	case <-timer.C:
		log.Printf("[NOTIFICATION-WS] Shutdown timed out after %v with active workers", timeout)
	}
}

func (h *WSHub) shardIndex(userID uuid.UUID) int {
	hasher := fnv.New32a()
	_, _ = hasher.Write(userID[:])
	return int(hasher.Sum32()) % len(h.shards)
}

func (h *WSHub) enqueue(job dispatchJob) {
	if h.closed.Load() {
		return
	}
	shard := h.shards[h.shardIndex(job.userID)]
	select {
	case shard <- job:
	case <-h.stopCh:
	default:
		h.metrics.EventsDropped.Add(1)
		log.Printf("[NOTIFICATION-WS] Dropped dispatch job (user=%s kind=%d): shard queue full", job.userID, job.kind)
	}
}

func (h *WSHub) snapshotSockets(userID uuid.UUID, targetSocket *WSClient) []*WSClient {
	h.mu.RLock()
	defer h.mu.RUnlock()

	userConns, ok := h.connections[userID]
	if !ok || len(userConns) == 0 {
		return nil
	}

	if targetSocket != nil {
		if _, exists := userConns[targetSocket]; exists {
			return []*WSClient{targetSocket}
		}
		return nil
	}

	targets := make([]*WSClient, 0, len(userConns))
	for client := range userConns {
		targets = append(targets, client)
	}
	return targets
}

func (h *WSHub) runShardWorker(shard <-chan dispatchJob) {
	defer h.wg.Done()
	for {
		select {
		case <-h.stopCh:
			return
		case job := <-shard:
			h.processJob(job)
		}
	}
}

func (h *WSHub) processJob(job dispatchJob) {
	targets := h.snapshotSockets(job.userID, job.targetSocket)
	if len(targets) == 0 {
		return
	}

	var unreadCount int64
	if h.unreadCounter != nil {
		ctx, cancel := context.WithTimeout(h.workerCtx, defaultUnreadQueryWindow)
		count, err := h.unreadCounter.GetUnreadCount(ctx, job.userID)
		cancel()
		if err != nil {
			h.metrics.DispatchErrors.Add(1)
			log.Printf("[NOTIFICATION-WS] Failed to query unread count for user=%s: %v", job.userID, err)
			return
		}
		unreadCount = count
	}

	var frame dto.WSEvent
	switch job.kind {
	case dispatchNew:
		frame = dto.WSEvent{
			Type: dto.EventNotificationNew,
			Payload: dto.NotificationNewPayload{
				Notification: job.notif,
				UnreadCount:  unreadCount,
			},
		}
	case dispatchSync:
		frame = dto.WSEvent{
			Type: dto.EventNotificationSync,
			Payload: dto.NotificationSyncPayload{
				UnreadCount:           unreadCount,
				Reason:                job.reason,
				RemovedNotificationID: job.removedID,
			},
		}
	default:
		return
	}

	data, err := json.Marshal(frame)
	if err != nil {
		h.metrics.DispatchErrors.Add(1)
		log.Printf("[NOTIFICATION-WS] Failed to marshal notification event: %v", err)
		return
	}

	delivered := false
	for _, client := range targets {
		if err := h.emitFn(client, data); err != nil {
			h.metrics.DispatchErrors.Add(1)
			continue
		}
		delivered = true
		h.metrics.EventsDispatched.Add(1)
	}

	if delivered {
		if job.kind == dispatchNew {
			h.metrics.NewEventsSent.Add(1)
		} else {
			h.metrics.SyncEventsSent.Add(1)
		}
	}
}
