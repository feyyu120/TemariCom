package handler_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	authDTO "TemariCom/internal/modules/auth/dto"
	authModel "TemariCom/internal/modules/auth/model"
	"TemariCom/internal/modules/chat/dto"
	"TemariCom/internal/modules/chat/handler"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

type stubChatAuthService struct {
	user *authDTO.UserResponse
}

func (s *stubChatAuthService) ContinueWithGoogle(ctx context.Context, req authDTO.GoogleAuthRequest, ip, userAgent string) (*authDTO.AuthSessionResponse, error) {
	return nil, nil
}

func (s *stubChatAuthService) ValidateSession(ctx context.Context, sessionToken string) (*authDTO.UserResponse, error) {
	if sessionToken != "valid-chat-token" || s.user == nil {
		return nil, errors.New("unauthorized")
	}
	return s.user, nil
}

func (s *stubChatAuthService) Logout(ctx context.Context, sessionToken string) error {
	return nil
}

func (s *stubChatAuthService) GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]authModel.Session, error) {
	return nil, nil
}

func TestChatWS_HandshakeLifecycleAndRoundtrip(t *testing.T) {
	gin.SetMode(gin.TestMode)
	userID := uuid.New()
	username := "abebe"
	hub := handler.NewWSHub()
	h := handler.NewChatHandler(nil, &stubChatAuthService{
		user: &authDTO.UserResponse{
			ID:       userID,
			Username: &username,
		},
	}, hub)

	r := gin.New()
	r.GET("/ws/chat", h.WSUpgradeMiddleware, h.WSConnectionHandler())
	r.GET("/api/v1/chat/ws", h.WSUpgradeMiddleware, h.WSConnectionHandler())

	t.Run("non-upgrade request returns 426", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/ws/chat", nil)
		r.ServeHTTP(w, req)
		if w.Code != http.StatusUpgradeRequired {
			t.Fatalf("expected 426 Upgrade Required, got %d", w.Code)
		}
	})

	t.Run("missing token on upgrade returns 401", func(t *testing.T) {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/api/v1/chat/ws", nil)
		req.Header.Set("Upgrade", "websocket")
		req.Header.Set("Connection", "Upgrade")
		r.ServeHTTP(w, req)
		if w.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401 Unauthorized, got %d", w.Code)
		}
	})

	srv := httptest.NewServer(r)
	defer srv.Close()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws/chat?token=valid-chat-token"
	conn, resp, err := websocket.DefaultDialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatalf("websocket dial failed: %v", err)
	}
	if resp.StatusCode != http.StatusSwitchingProtocols {
		t.Fatalf("expected 101 Switching Protocols, got %d", resp.StatusCode)
	}

	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) && !hub.IsUserOnline(userID) {
		time.Sleep(10 * time.Millisecond)
	}
	if !hub.IsUserOnline(userID) {
		conn.Close()
		t.Fatal("expected user to be marked online in chat WSHub after dial")
	}

	// Server push via hub reaches client.
	hub.SendToUser(userID, dto.WSEventNewMessage, map[string]string{"content": "selam"})
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	_, pushBytes, err := conn.ReadMessage()
	if err != nil {
		conn.Close()
		t.Fatalf("failed reading pushed chat event: %v", err)
	}
	var pushEvent dto.WSEvent
	if err := json.Unmarshal(pushBytes, &pushEvent); err != nil {
		conn.Close()
		t.Fatalf("unmarshal pushed event: %v", err)
	}
	if pushEvent.Type != dto.WSEventNewMessage {
		conn.Close()
		t.Fatalf("expected event type %q, got %q", dto.WSEventNewMessage, pushEvent.Type)
	}

	// Malformed JSON frame returns chat:error over WebSocket.
	if err := conn.WriteMessage(websocket.TextMessage, []byte("{not-json")); err != nil {
		conn.Close()
		t.Fatalf("write malformed frame: %v", err)
	}
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	_, errBytes, err := conn.ReadMessage()
	if err != nil {
		conn.Close()
		t.Fatalf("failed reading chat:error response: %v", err)
	}
	var errEvent map[string]any
	if err := json.Unmarshal(errBytes, &errEvent); err != nil {
		conn.Close()
		t.Fatalf("unmarshal error event: %v", err)
	}
	if errEvent["type"] != "chat:error" {
		conn.Close()
		t.Fatalf("expected chat:error event, got %+v", errEvent)
	}

	// Clean close unregisters user and decrements active count to 0.
	_ = conn.Close()
	deadline = time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) && (hub.IsUserOnline(userID) || hub.Metrics().ActiveConnections() != 0) {
		time.Sleep(10 * time.Millisecond)
	}
	if hub.IsUserOnline(userID) || hub.Metrics().ActiveConnections() != 0 {
		t.Fatalf("expected user offline and 0 active connections after close, online=%v active=%d", hub.IsUserOnline(userID), hub.Metrics().ActiveConnections())
	}
}
