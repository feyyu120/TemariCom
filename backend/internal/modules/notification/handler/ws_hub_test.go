package handler_test

import (
	"bufio"
	"context"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	authDTO "TemariCom/internal/modules/auth/dto"
	authModel "TemariCom/internal/modules/auth/model"
	"TemariCom/internal/modules/notification"
	"TemariCom/internal/modules/notification/dto"
	"TemariCom/internal/modules/notification/handler"
	"TemariCom/internal/modules/notification/model"
	"TemariCom/internal/modules/notification/repository"
	notifService "TemariCom/internal/modules/notification/service"
	"TemariCom/internal/platform/push"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func init() {
	gin.SetMode(gin.TestMode)
}

type stubNotifAuthService struct {
	user *authDTO.UserResponse
	err  error
}

func (s *stubNotifAuthService) ContinueWithGoogle(ctx context.Context, req authDTO.GoogleAuthRequest, ip, userAgent string) (*authDTO.AuthSessionResponse, error) {
	return nil, nil
}

func (s *stubNotifAuthService) ValidateSession(ctx context.Context, sessionToken string) (*authDTO.UserResponse, error) {
	if s.err != nil {
		return nil, s.err
	}
	if sessionToken != "valid-token" {
		return nil, fmt.Errorf("invalid token")
	}
	return s.user, nil
}

func (s *stubNotifAuthService) Logout(ctx context.Context, sessionToken string) error {
	return nil
}

func (s *stubNotifAuthService) GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]authModel.Session, error) {
	return nil, nil
}

type atomicUnreadCounter struct {
	mu     sync.Mutex
	counts map[uuid.UUID]int64
}

func (c *atomicUnreadCounter) set(userID uuid.UUID, n int64) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.counts == nil {
		c.counts = make(map[uuid.UUID]int64)
	}
	c.counts[userID] = n
}

func (c *atomicUnreadCounter) GetUnreadCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.counts[userID], nil
}

type capturedFrame struct {
	socket *handler.WSClient
	event  dto.WSEvent
}

func TestWSHub_IdempotentRegisterUnregisterAndMultiDevice(t *testing.T) {
	counter := &atomicUnreadCounter{}
	userID := uuid.New()
	counter.set(userID, 1)

	var (
		mu     sync.Mutex
		frames []capturedFrame
		sentCh = make(chan struct{}, 10)
	)

	hub := handler.NewWSHubWithOptions(counter, 4, 32, func(client *handler.WSClient, data []byte) error {
		var ev dto.WSEvent
		if err := json.Unmarshal(data, &ev); err != nil {
			return err
		}
		mu.Lock()
		frames = append(frames, capturedFrame{socket: client, event: ev})
		mu.Unlock()
		sentCh <- struct{}{}
		return nil
	})
	defer hub.Shutdown(2 * time.Second)

	kws1 := &handler.WSClient{UUID: "sock-1"}
	kws2 := &handler.WSClient{UUID: "sock-2"}

	// Duplicate Register must be idempotent.
	hub.Register(userID, kws1)
	hub.Register(userID, kws1)
	if got := hub.ActiveConnections(); got != 1 {
		t.Fatalf("expected ActiveConnections=1 after duplicate register, got %d", got)
	}

	hub.Register(userID, kws2)
	if got := hub.ActiveConnections(); got != 2 || hub.UserConnectionCount(userID) != 2 {
		t.Fatalf("expected 2 connections for user, got active=%d user=%d", hub.ActiveConnections(), hub.UserConnectionCount(userID))
	}

	// EnqueueNew reaches both devices.
	hub.EnqueueNew(userID, model.Notification{
		ID:        uuid.New(),
		UserID:    userID,
		Type:      model.NotificationTypeConnectionRequest,
		Title:     "New connection request",
		Body:      "Bob wants to connect",
		CreatedAt: time.Now().UTC(),
	})

	for i := 0; i < 2; i++ {
		select {
		case <-sentCh:
		case <-time.After(2 * time.Second):
			t.Fatalf("timed out waiting for multi-device notification emit %d", i)
		}
	}

	// Duplicate Unregister must never drive active count negative.
	hub.Unregister(userID, kws1)
	hub.Unregister(userID, kws1)
	hub.Unregister(userID, kws2)
	hub.Unregister(userID, kws2)

	if got := hub.ActiveConnections(); got != 0 || hub.UserConnectionCount(userID) != 0 {
		t.Fatalf("expected 0 connections after repeated unregister, got active=%d user=%d", got, hub.UserConnectionCount(userID))
	}
}

func TestWSHub_HandshakeSyncTargetedOnlyToNewSocketAndOrderedPerUser(t *testing.T) {
	counter := &atomicUnreadCounter{}
	userID := uuid.New()

	var (
		mu     sync.Mutex
		bySock = make(map[*handler.WSClient][]dto.WSEvent)
		doneCh = make(chan struct{}, 20)
	)

	hub := handler.NewWSHubWithOptions(counter, 8, 64, func(client *handler.WSClient, data []byte) error {
		var ev dto.WSEvent
		if err := json.Unmarshal(data, &ev); err != nil {
			return err
		}
		mu.Lock()
		bySock[client] = append(bySock[client], ev)
		mu.Unlock()
		doneCh <- struct{}{}
		return nil
	})
	defer hub.Shutdown(2 * time.Second)

	kws1 := &handler.WSClient{UUID: "existing-tab"}
	kws2 := &handler.WSClient{UUID: "new-tab"}
	hub.Register(userID, kws1)
	hub.Register(userID, kws2)

	counter.set(userID, 4)
	hub.EnqueueHandshakeSync(userID, kws2)

	select {
	case <-doneCh:
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for handshake sync")
	}

	// Enqueue sequential updates for same user and confirm strict shard FIFO order.
	counter.set(userID, 5)
	hub.EnqueueNew(userID, model.Notification{ID: uuid.New(), UserID: userID, Title: "n5", Type: model.NotificationTypeConnectionRequest})
	counter.set(userID, 0)
	hub.EnqueueSync(userID, "marked_all_read", nil)

	for i := 0; i < 4; i++ { // 2 sockets * 2 events
		select {
		case <-doneCh:
		case <-time.After(2 * time.Second):
			t.Fatalf("timed out waiting for ordered events (%d/4)", i)
		}
	}

	mu.Lock()
	defer mu.Unlock()
	if len(bySock[kws1]) != 2 {
		t.Fatalf("existing socket should not receive kws2 handshake sync; got %d frames", len(bySock[kws1]))
	}
	if len(bySock[kws2]) != 3 {
		t.Fatalf("new socket should receive handshake + 2 updates; got %d frames", len(bySock[kws2]))
	}
	if bySock[kws2][0].Type != dto.EventNotificationSync {
		t.Fatalf("first event on kws2 should be notification:sync, got %s", bySock[kws2][0].Type)
	}
	if bySock[kws2][1].Type != dto.EventNotificationNew || bySock[kws2][2].Type != dto.EventNotificationSync {
		t.Fatalf("expected FIFO order [sync, new, sync], got [%s, %s, %s]",
			bySock[kws2][0].Type, bySock[kws2][1].Type, bySock[kws2][2].Type)
	}
}

func TestWSHub_ConcurrentStressUnderRace(t *testing.T) {
	counter := &atomicUnreadCounter{}
	var emitted atomic.Int64
	hub := handler.NewWSHubWithOptions(counter, 16, 128, func(client *handler.WSClient, data []byte) error {
		emitted.Add(1)
		return nil
	})

	users := []uuid.UUID{uuid.New(), uuid.New(), uuid.New(), uuid.New()}
	for _, u := range users {
		counter.set(u, 3)
	}

	var wg sync.WaitGroup
	for g := 0; g < 16; g++ {
		wg.Add(1)
		go func(worker int) {
			defer wg.Done()
			userID := users[worker%len(users)]
			sock := &handler.WSClient{UUID: fmt.Sprintf("sock-%d", worker)}
			for i := 0; i < 50; i++ {
				hub.Register(userID, sock)
				hub.EnqueueHandshakeSync(userID, sock)
				hub.EnqueueNew(userID, model.Notification{ID: uuid.New(), UserID: userID, Title: "req"})
				hub.EnqueueSync(userID, "marked_read", nil)
				if i%3 == 0 {
					hub.Unregister(userID, sock)
				}
			}
			hub.Unregister(userID, sock)
		}(g)
	}

	wg.Wait()
	hub.Shutdown(2 * time.Second)
	// Subsequent enqueues after shutdown must not panic or block.
	hub.EnqueueNew(users[0], model.Notification{ID: uuid.New(), UserID: users[0]})
	hub.EnqueueSync(users[0], "post_shutdown", nil)

	if got := hub.ActiveConnections(); got != 0 {
		t.Fatalf("expected 0 active connections after all workers unregistered, got %d", got)
	}
}

type fakeNotifService struct {
	listFn     func(ctx context.Context, userID uuid.UUID, limit int, cursor string, unreadOnly bool) (*dto.NotificationListResponse, error)
	unreadFn   func(ctx context.Context, userID uuid.UUID) (int64, error)
	markReadFn func(ctx context.Context, notificationID, userID uuid.UUID) (int64, error)
	markAllFn  func(ctx context.Context, userID uuid.UUID) (int64, error)
}

func (s *fakeNotifService) AttachHub(hub notifService.RealtimeHub) {}
func (s *fakeNotifService) AttachPushSender(sender push.Sender)    {}
func (s *fakeNotifService) RegisterPushToken(ctx context.Context, userID uuid.UUID, token, platform string, deviceID *string) error {
	return nil
}
func (s *fakeNotifService) UnregisterPushToken(ctx context.Context, userID uuid.UUID, token string) error {
	return nil
}
func (s *fakeNotifService) SendDirectChatPush(ctx context.Context, input notifService.DirectMessagePushInput) {
}
func (s *fakeNotifService) Shutdown(ctx context.Context) {}
func (s *fakeNotifService) CreateNotification(ctx context.Context, params model.CreateNotificationParams) (*model.Notification, error) {
	return nil, nil
}
func (s *fakeNotifService) CreateInTx(ctx context.Context, db repository.DBTX, params model.CreateNotificationParams) (*model.Notification, error) {
	return nil, nil
}
func (s *fakeNotifService) MarkByReferenceReadInTx(ctx context.Context, db repository.DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (int64, error) {
	return 0, nil
}
func (s *fakeNotifService) DeleteByReferenceInTx(ctx context.Context, db repository.DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (*uuid.UUID, error) {
	return nil, nil
}
func (s *fakeNotifService) NotifyNew(userID uuid.UUID, notif *model.Notification) {}
func (s *fakeNotifService) NotifySync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID) {
}
func (s *fakeNotifService) ListNotifications(ctx context.Context, userID uuid.UUID, limit int, cursor string, unreadOnly bool) (*dto.NotificationListResponse, error) {
	return s.listFn(ctx, userID, limit, cursor, unreadOnly)
}
func (s *fakeNotifService) GetUnreadCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	if s.unreadFn != nil {
		return s.unreadFn(ctx, userID)
	}
	return 2, nil
}
func (s *fakeNotifService) MarkAsRead(ctx context.Context, notificationID, userID uuid.UUID) (int64, error) {
	return s.markReadFn(ctx, notificationID, userID)
}
func (s *fakeNotifService) MarkAllAsRead(ctx context.Context, userID uuid.UUID) (int64, error) {
	return s.markAllFn(ctx, userID)
}

func TestNotificationHandler_RESTAndWSAuthGuards(t *testing.T) {
	userID := uuid.New()
	router := gin.New()
	api := router.Group("/api/v1")

	authSvc := &stubNotifAuthService{user: &authDTO.UserResponse{ID: userID}}
	counter := &atomicUnreadCounter{}
	counter.set(userID, 2)
	hub := handler.NewWSHub(counter)
	defer hub.Shutdown(time.Second)

	notifID := uuid.New()
	svc := &fakeNotifService{
		listFn: func(ctx context.Context, uid uuid.UUID, limit int, cursor string, unreadOnly bool) (*dto.NotificationListResponse, error) {
			if cursor == "bad" {
				return nil, dto.ErrInvalidCursor
			}
			return &dto.NotificationListResponse{
				Notifications: []model.Notification{{ID: notifID, UserID: uid, Title: "Req"}},
				UnreadCount:   2,
				HasMore:       false,
			}, nil
		},
		unreadFn: func(ctx context.Context, uid uuid.UUID) (int64, error) { return 2, nil },
		markReadFn: func(ctx context.Context, nid, uid uuid.UUID) (int64, error) {
			if nid != notifID {
				return 0, repository.ErrNotFound
			}
			return 1, nil
		},
		markAllFn: func(ctx context.Context, uid uuid.UUID) (int64, error) { return 0, nil },
	}
	notifSvcHandler := handler.NewNotificationHandler(svc, authSvc, hub)

	router.GET("/ws/notifications", notifSvcHandler.WSUpgradeMiddleware, notifSvcHandler.WSConnectionHandler())
	group := api.Group("/notifications")
	group.GET("", notifSvcHandler.ListNotifications)
	group.GET("/unread-count", notifSvcHandler.GetUnreadCount)
	group.POST("/read-all", notifSvcHandler.MarkAllAsRead)
	group.POST("/:id/read", notifSvcHandler.MarkAsRead)

	doReq := func(req *http.Request) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		return w
	}

	// 1. Unauthenticated REST rejected
	resp := doReq(httptest.NewRequest(http.MethodGet, "/api/v1/notifications/unread-count", nil))
	if resp.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauth unread-count, got status=%d", resp.Code)
	}

	// 2. Authenticated unread-count succeeds
	req := httptest.NewRequest(http.MethodGet, "/api/v1/notifications/unread-count", nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp = doReq(req)
	if resp.Code != http.StatusOK {
		t.Fatalf("expected 200 for unread-count, got status=%d", resp.Code)
	}

	// 3. Invalid cursor returns 400
	req = httptest.NewRequest(http.MethodGet, "/api/v1/notifications?cursor=bad", nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp = doReq(req)
	if resp.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid cursor, got status=%d", resp.Code)
	}

	// 4. Mark unknown notification returns 404
	req = httptest.NewRequest(http.MethodPost, "/api/v1/notifications/"+uuid.NewString()+"/read", nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp = doReq(req)
	if resp.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown notification, got status=%d", resp.Code)
	}

	// 5. Mark known notification returns 200
	req = httptest.NewRequest(http.MethodPost, "/api/v1/notifications/"+notifID.String()+"/read", nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp = doReq(req)
	if resp.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid mark-read, got status=%d", resp.Code)
	}

	// 6. WS route without Upgrade header returns 426 Upgrade Required
	resp = doReq(httptest.NewRequest(http.MethodGet, "/ws/notifications?token=valid-token", nil))
	if resp.Code != http.StatusUpgradeRequired {
		t.Fatalf("expected 426 without Upgrade header, got status=%d", resp.Code)
	}

	// 7. WS route with Upgrade + invalid token returns 401
	wsReq := httptest.NewRequest(http.MethodGet, "/ws/notifications?token=bad-token", nil)
	wsReq.Header.Set("Connection", "Upgrade")
	wsReq.Header.Set("Upgrade", "websocket")
	resp = doReq(wsReq)
	if resp.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for bad WS token, got status=%d", resp.Code)
	}
}

// Live RFC 6455 end-to-end test verifying WSUpgradeMiddleware context propagation,
// initial handshake notification:sync unread badge, ping -> pong, live push, and disconnect cleanup.
func TestNotificationWS_LiveTCPHandshakeAndPush(t *testing.T) {
	userID := uuid.New()
	authSvc := &stubNotifAuthService{user: &authDTO.UserResponse{ID: userID}}
	counter := &atomicUnreadCounter{}
	counter.set(userID, 2)

	hub := handler.NewWSHub(counter)
	defer hub.Shutdown(2 * time.Second)

	svc := &fakeNotifService{
		unreadFn: counter.GetUnreadCount,
		listFn: func(ctx context.Context, uid uuid.UUID, limit int, cursor string, unreadOnly bool) (*dto.NotificationListResponse, error) {
			return &dto.NotificationListResponse{}, nil
		},
		markReadFn: func(ctx context.Context, notificationID, uid uuid.UUID) (int64, error) { return 0, nil },
		markAllFn:  func(ctx context.Context, uid uuid.UUID) (int64, error) { return 0, nil },
	}
	h := handler.NewNotificationHandler(svc, authSvc, hub)

	router := gin.New()
	router.GET("/ws/notifications", h.WSUpgradeMiddleware, h.WSConnectionHandler())

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen tcp: %v", err)
	}
	defer ln.Close()

	srv := &http.Server{Handler: router}
	go func() {
		_ = srv.Serve(ln)
	}()
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
	}()

	// Connect using minimal RFC 6455 client
	conn, br, err := dialRawWS(ln.Addr().String(), "/ws/notifications?token=valid-token")
	if err != nil {
		t.Fatalf("dial WS failed: %v", err)
	}
	defer conn.Close()

	// 1. Expect initial notification:sync on handshake with unread_count = 2
	syncRaw, err := readServerTextFrame(br, 2*time.Second)
	if err != nil {
		t.Fatalf("read initial handshake sync frame: %v", err)
	}
	var syncEvent struct {
		Type    string                      `json:"type"`
		Payload dto.NotificationSyncPayload `json:"payload"`
	}
	if err := json.Unmarshal(syncRaw, &syncEvent); err != nil {
		t.Fatalf("unmarshal handshake sync: %v (raw=%s)", err, string(syncRaw))
	}
	if syncEvent.Type != dto.EventNotificationSync || syncEvent.Payload.UnreadCount != 2 || syncEvent.Payload.Reason != "connected" {
		t.Fatalf("unexpected initial WS handshake frame: %+v", syncEvent)
	}

	// 2. Push notification:new after DB commit simulation
	counter.set(userID, 3)
	hub.EnqueueNew(userID, model.Notification{
		ID:        uuid.New(),
		UserID:    userID,
		Type:      model.NotificationTypeConnectionRequest,
		Title:     "New connection request",
		Body:      "Bob wants to connect with you",
		CreatedAt: time.Now().UTC(),
	})

	newRaw, err := readServerTextFrame(br, 2*time.Second)
	if err != nil {
		t.Fatalf("read notification:new frame: %v", err)
	}
	var newEvent struct {
		Type    string                     `json:"type"`
		Payload dto.NotificationNewPayload `json:"payload"`
	}
	if err := json.Unmarshal(newRaw, &newEvent); err != nil {
		t.Fatalf("unmarshal notification:new: %v", err)
	}
	if newEvent.Type != dto.EventNotificationNew || newEvent.Payload.UnreadCount != 3 || newEvent.Payload.Notification.Body != "Bob wants to connect with you" {
		t.Fatalf("unexpected notification:new payload: %+v", newEvent)
	}

	// 3. Send client ping and verify pong reply
	if err := writeMaskedClientTextFrame(conn, []byte(`{"type":"ping"}`)); err != nil {
		t.Fatalf("write ping frame: %v", err)
	}
	pongRaw, err := readServerTextFrame(br, 2*time.Second)
	if err != nil {
		t.Fatalf("read pong frame: %v", err)
	}
	var pongEvent dto.WSEvent
	if err := json.Unmarshal(pongRaw, &pongEvent); err != nil || pongEvent.Type != dto.EventPong {
		t.Fatalf("expected pong event, got raw=%s err=%v", string(pongRaw), err)
	}

	// 4. Close connection and verify hub cleans up active connection count cleanly
	_ = conn.Close()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		if hub.ActiveConnections() == 0 {
			return
		}
		time.Sleep(15 * time.Millisecond)
	}
	t.Fatalf("expected hub ActiveConnections to drop to 0 on client close, got %d", hub.ActiveConnections())
}

// Verify notification.RegisterRoutes reference compiles cleanly too.
var _ = notification.RegisterRoutes

func dialRawWS(addr, path string) (net.Conn, *bufio.Reader, error) {
	conn, err := net.DialTimeout("tcp", addr, 2*time.Second)
	if err != nil {
		return nil, nil, err
	}
	key := base64.StdEncoding.EncodeToString([]byte("temaricom-test16"))
	req := fmt.Sprintf("GET %s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n", path, addr, key)
	if _, err := conn.Write([]byte(req)); err != nil {
		conn.Close()
		return nil, nil, err
	}
	br := bufio.NewReader(conn)
	resp, err := http.ReadResponse(br, nil)
	if err != nil {
		conn.Close()
		return nil, nil, err
	}
	if resp.StatusCode != http.StatusSwitchingProtocols {
		conn.Close()
		return nil, nil, fmt.Errorf("unexpected WS handshake HTTP status %d", resp.StatusCode)
	}
	sum := sha1.Sum([]byte(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))
	expectedAccept := base64.StdEncoding.EncodeToString(sum[:])
	if got := resp.Header.Get("Sec-WebSocket-Accept"); got != expectedAccept {
		conn.Close()
		return nil, nil, fmt.Errorf("invalid Sec-WebSocket-Accept: got %q want %q", got, expectedAccept)
	}
	return conn, br, nil
}

func readServerTextFrame(br *bufio.Reader, timeout time.Duration) ([]byte, error) {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		var hdr [2]byte
		if _, err := io.ReadFull(br, hdr[:]); err != nil {
			return nil, err
		}
		opcode := hdr[0] & 0x0f
		masked := hdr[1]&0x80 != 0
		if masked {
			return nil, fmt.Errorf("unexpected masked server frame")
		}
		length := int(hdr[1] & 0x7f)
		switch length {
		case 126:
			var ext [2]byte
			if _, err := io.ReadFull(br, ext[:]); err != nil {
				return nil, err
			}
			length = int(binary.BigEndian.Uint16(ext[:]))
		case 127:
			var ext [8]byte
			if _, err := io.ReadFull(br, ext[:]); err != nil {
				return nil, err
			}
			length = int(binary.BigEndian.Uint64(ext[:]))
		}
		payload := make([]byte, length)
		if _, err := io.ReadFull(br, payload); err != nil {
			return nil, err
		}
		if opcode == 0x9 || opcode == 0xA { // ping/pong control frames
			continue
		}
		if opcode != 0x1 {
			return nil, fmt.Errorf("unexpected opcode %d (payload=%q)", opcode, strings.TrimSpace(string(payload)))
		}
		return payload, nil
	}
	return nil, fmt.Errorf("timed out reading WS frame")
}

func writeMaskedClientTextFrame(conn net.Conn, payload []byte) error {
	if len(payload) > 125 {
		return fmt.Errorf("test helper only writes <=125 byte frames")
	}
	mask := [4]byte{0x12, 0x34, 0x56, 0x78}
	frame := make([]byte, 0, 6+len(payload))
	frame = append(frame, 0x81, byte(0x80|len(payload)))
	frame = append(frame, mask[:]...)
	for i, b := range payload {
		frame = append(frame, b^mask[i%4])
	}
	_, err := conn.Write(frame)
	return err
}
