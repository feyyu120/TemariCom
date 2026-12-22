package handler

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/chat/dto"
	"TemariCom/internal/modules/chat/model"
	"TemariCom/internal/modules/chat/repository"
	"TemariCom/internal/modules/chat/service"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

var chatWSUpgrader = websocket.Upgrader{
	ReadBufferSize:  4096,
	WriteBufferSize: 4096,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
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

// DirectMessagePushInput carries direct message metadata for offline mobile push notifications.
type DirectMessagePushInput struct {
	RecipientID    uuid.UUID
	ConversationID uuid.UUID
	MessageID      uuid.UUID
	SenderID       uuid.UUID
	SenderName     string
	BodyPreview    string
}

// DirectMessagePushNotifier dispatches push notifications for offline direct messages.
type DirectMessagePushNotifier interface {
	SendDirectChatPush(ctx context.Context, input DirectMessagePushInput)
}

type ChatHandler struct {
	chatService     service.ChatService
	authService     authService.AuthService
	hub             *WSHub
	typingThrottler *TypingThrottler
	userLimiters    sync.Map
	pushNotifier    DirectMessagePushNotifier
}

func NewChatHandler(chatService service.ChatService, authService authService.AuthService, hub *WSHub) *ChatHandler {
	return &ChatHandler{
		chatService:     chatService,
		authService:     authService,
		hub:             hub,
		typingThrottler: NewTypingThrottler(DefaultTypingThrottleInterval),
	}
}

// SetPushNotifier configures an optional push notifier for offline direct chat messages.
func (h *ChatHandler) SetPushNotifier(notifier DirectMessagePushNotifier) {
	h.pushNotifier = notifier
}

func (h *ChatHandler) getUserRateLimiter(userID uuid.UUID) *ConnectionRateLimiter {
	val, ok := h.userLimiters.Load(userID)
	if ok {
		return val.(*ConnectionRateLimiter)
	}
	limiter := NewConnectionRateLimiter(DefaultRateLimitTokensPerSec, DefaultRateLimitBurst)
	actual, _ := h.userLimiters.LoadOrStore(userID, limiter)
	return actual.(*ConnectionRateLimiter)
}

// extractAuthUser extracts the authenticated user ID from Bearer token or ?token= query parameter
func (h *ChatHandler) extractAuthUser(c *gin.Context) (uuid.UUID, error) {
	token := ""
	authHeader := c.GetHeader("Authorization")
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	if token == "" {
		token = c.Query("token")
	}

	if token == "" {
		return uuid.Nil, errors.New("unauthorized: missing session token")
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil {
		return uuid.Nil, err
	}

	return user.ID, nil
}

// dispatchRealtimeMessage delivers message to online recipients, records receipts,
// and dispatches push notifications for offline recipients in direct chats.
func (h *ChatHandler) dispatchRealtimeMessage(ctx context.Context, convID, senderID uuid.UUID, msg *dto.MessageResponse, recipientIDs []uuid.UUID) {
	var offlineRecipients []uuid.UUID

	for _, recipientID := range recipientIDs {
		if h.hub.IsUserOnline(recipientID) {
			// Recipient is online: Deliver via WebSocket immediately
			h.hub.SendToUser(recipientID, dto.WSEventNewMessage, msg)

			// Record delivery timestamp in DB
			_ = h.chatService.MarkMessageDelivered(ctx, msg.ID, recipientID)

			// Notify sender with delivery receipt
			deliveredPayload := dto.WSDeliveredPayload{
				ConversationID: convID,
				MessageID:      msg.ID,
				UserID:         recipientID,
				DeliveredAt:    time.Now(),
			}
			h.hub.SendToUser(senderID, dto.WSEventMessageDelivered, deliveredPayload)
		} else {
			offlineRecipients = append(offlineRecipients, recipientID)
		}
	}

	if len(offlineRecipients) == 0 || h.pushNotifier == nil {
		return
	}

	// Only direct (1-on-1) chats send push notifications.
	convType, err := h.chatService.GetConversationType(ctx, convID)
	if err != nil || convType != model.ConversationTypeDirect {
		return
	}

	senderName, bodyPreview := formatDirectMessagePush(msg)
	var msgID uuid.UUID
	if msg != nil {
		msgID = msg.ID
	}

	for _, recipientID := range offlineRecipients {
		h.pushNotifier.SendDirectChatPush(ctx, DirectMessagePushInput{
			RecipientID:    recipientID,
			ConversationID: convID,
			MessageID:      msgID,
			SenderID:       senderID,
			SenderName:     senderName,
			BodyPreview:    bodyPreview,
		})
	}
}

func formatDirectMessagePush(msg *dto.MessageResponse) (senderName, bodyPreview string) {
	if msg != nil && msg.Sender != nil {
		senderName = strings.TrimSpace(msg.Sender.FullName)
		if senderName == "" {
			if username := strings.TrimSpace(msg.Sender.Username); username != "" {
				senderName = "@" + username
			}
		}
	}
	if senderName == "" {
		senderName = "New message"
	}

	if msg == nil {
		return senderName, "Sent you a message"
	}

	text := strings.TrimSpace(msg.Content)
	switch model.MessageType(msg.MessageType) {
	case model.MessageTypeImage:
		if text != "" {
			bodyPreview = "Photo: " + text
		} else {
			bodyPreview = "Sent a photo"
		}
	case model.MessageTypeVideo:
		if text != "" {
			bodyPreview = "Video: " + text
		} else {
			bodyPreview = "Sent a video"
		}
	case model.MessageTypeAudio:
		bodyPreview = "Sent a voice message"
	case model.MessageTypeFile:
		bodyPreview = "Sent a file"
	default:
		bodyPreview = text
	}

	if bodyPreview == "" {
		bodyPreview = "Sent you a message"
	}
	runes := []rune(bodyPreview)
	if len(runes) > 120 {
		bodyPreview = string(runes[:117]) + "..."
	}
	return senderName, bodyPreview
}

// ============================================================================
// REST HANDLERS
// ============================================================================

// CreateDirectChat handles starting or fetching an existing 1-on-1 direct chat
func (h *ChatHandler) CreateDirectChat(c *gin.Context) {
	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	var req dto.CreateDirectChatRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	if errs := validators.ValidateStruct(&req); len(errs) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"errors":  errs,
		})
		return
	}

	conv, err := h.chatService.CreateDirectChat(c.Request.Context(), currentUserID, req.TargetUserID)
	if err != nil {
		if errors.Is(err, repository.ErrCannotChatSelf) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   "Cannot start a chat with yourself",
			})
			return
		}
		log.Printf("[ChatHandler] CreateDirectChat error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to create direct conversation",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":      true,
		"data":         conv,
		"conversation": conv,
	})
}

// GetUserConversations returns user inbox conversations with unread counts
func (h *ChatHandler) GetUserConversations(c *gin.Context) {
	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "30"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

	convs, err := h.chatService.GetUserConversations(c.Request.Context(), currentUserID, limit, offset)
	if err != nil {
		log.Printf("[ChatHandler] GetUserConversations error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve conversations",
		})
		return
	}

	if convs == nil {
		convs = []dto.ConversationResponse{}
	}

	c.JSON(http.StatusOK, gin.H{
		"success":       true,
		"data":          convs,
		"conversations": convs,
	})
}

// GetMessages returns cursor-paginated messages for a conversation
func (h *ChatHandler) GetMessages(c *gin.Context) {
	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	convIDStr := c.Param("id")
	convID, err := uuid.Parse(convIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid conversation ID",
		})
		return
	}

	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "30"))
	before := c.Query("before")

	page, err := h.chatService.GetMessages(c.Request.Context(), convID, currentUserID, limit, before)
	if err != nil {
		if errors.Is(err, repository.ErrForbidden) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You are not a participant in this conversation",
			})
			return
		}
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Conversation not found",
			})
			return
		}
		log.Printf("[ChatHandler] GetMessages error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve messages",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":     true,
		"data":        page,
		"messages":    page.Messages,
		"next_cursor": page.NextCursor,
		"has_more":    page.HasMore,
	})
}

// SendMessage sends a message to a conversation via REST API
func (h *ChatHandler) SendMessage(c *gin.Context) {
	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	convIDStr := c.Param("id")
	convID, err := uuid.Parse(convIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid conversation ID",
		})
		return
	}

	var req dto.SendMessageRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	msg, recipientIDs, err := h.chatService.SendMessage(c.Request.Context(), convID, currentUserID, req)
	if err != nil {
		if errors.Is(err, repository.ErrForbidden) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You are not a participant in this conversation",
			})
			return
		}
		if errors.Is(err, service.ErrEmptyMessage) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   "Message content or media is required",
			})
			return
		}
		if errors.Is(err, service.ErrInvalidMessageType) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   "Invalid message type",
			})
			return
		}
		log.Printf("[ChatHandler] SendMessage error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to send message",
		})
		return
	}

	// Real-time dispatch: deliver to online users, save in DB for offline users
	go h.dispatchRealtimeMessage(context.Background(), convID, currentUserID, msg, recipientIDs)

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    msg,
		"message": msg,
	})
}

// EditMessage edits an existing message text content
func (h *ChatHandler) EditMessage(c *gin.Context) {
	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	convID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid conversation ID",
		})
		return
	}

	msgID, err := uuid.Parse(c.Param("msgId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid message ID",
		})
		return
	}

	var req dto.EditMessageRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	trimmed := strings.TrimSpace(req.Content)
	if trimmed == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Message content cannot be empty",
		})
		return
	}

	updatedMsg, recipientIDs, err := h.chatService.EditMessage(c.Request.Context(), convID, msgID, currentUserID, trimmed)
	if err != nil {
		if errors.Is(err, repository.ErrForbidden) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You are not allowed to edit this message",
			})
			return
		}
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Message not found",
			})
			return
		}
		if errors.Is(err, service.ErrEmptyMessage) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   "Message content cannot be empty",
			})
			return
		}
		log.Printf("[ChatHandler] EditMessage error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update message",
		})
		return
	}

	// Notify other participants via WebSocket
	go func() {
		h.hub.SendToUsersExcept(recipientIDs, currentUserID, dto.WSEventMessageEdited, updatedMsg)
	}()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    updatedMsg,
	})
}

// DeleteMessage removes a message with the requested scope.
// Body: { "scope": "everyone" | "me" }
// scope="everyone" — soft-deletes in PostgreSQL and notifies all participants (sender only).
// scope="me"       — inserts a user-scoped hide record; invisible only to caller, no WS broadcast.
func (h *ChatHandler) DeleteMessage(c *gin.Context) {
	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	convID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid conversation ID",
		})
		return
	}

	msgID, err := uuid.Parse(c.Param("msgId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid message ID",
		})
		return
	}

	// Parse scope from request body
	var body struct {
		Scope string `json:"scope"` // "everyone" or "me"
	}
	if c.Request.Body != nil {
		_ = validators.BindJSON(c.Request.Body, &body, 0) // ignore parse error; default to "me" if missing
	}

	forAll := body.Scope == "everyone"

	recipientIDs, err := h.chatService.DeleteMessage(c.Request.Context(), convID, msgID, currentUserID, forAll)
	if err != nil {
		if errors.Is(err, repository.ErrForbidden) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You are not authorized to delete this message",
			})
			return
		}
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Message not found",
			})
			return
		}
		log.Printf("[ChatHandler] DeleteMessage error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to delete message",
		})
		return
	}

	// Only broadcast WebSocket event for delete-for-everyone
	if forAll {
		go func() {
			deletePayload := map[string]interface{}{
				"conversation_id": convID,
				"message_id":      msgID,
			}
			h.hub.SendToUsersExcept(recipientIDs, currentUserID, dto.WSEventMessageDeleted, deletePayload)
		}()
	}

	c.JSON(http.StatusOK, gin.H{
		"success":    true,
		"message_id": msgID,
		"scope":      body.Scope,
	})
}

// MarkAsRead marks a conversation as read
func (h *ChatHandler) MarkAsRead(c *gin.Context) {
	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	convIDStr := c.Param("id")
	convID, err := uuid.Parse(convIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid conversation ID",
		})
		return
	}

	if err := h.chatService.MarkAsRead(c.Request.Context(), convID, currentUserID); err != nil {
		if errors.Is(err, repository.ErrForbidden) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You are not a participant in this conversation",
			})
			return
		}
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Conversation not found",
			})
			return
		}
		log.Printf("[ChatHandler] MarkAsRead error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to mark messages as read",
		})
		return
	}

	// Notify other participants that messages were read
	go func() {
		participantIDs, err := h.chatService.GetParticipantUserIDs(context.Background(), convID)
		if err == nil {
			readPayload := dto.WSReadPayload{
				ConversationID: convID,
				UserID:         currentUserID,
				ReadAt:         time.Now(),
			}
			h.hub.SendToUsersExcept(participantIDs, currentUserID, dto.WSEventReadReceipt, readPayload)
		}
	}()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
	})
}

// SearchUsers searches students/users by username, full name, or email to initiate new chats
func (h *ChatHandler) SearchUsers(c *gin.Context) {
	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	q := strings.TrimSpace(c.Query("q"))
	if q == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Search query is required",
		})
		return
	}
	limit := 20
	if l := c.Query("limit"); l != "" {
		if parsed, err := strconv.Atoi(l); err == nil && parsed > 0 && parsed <= 50 {
			limit = parsed
		}
	}

	users, err := h.chatService.SearchUsers(c.Request.Context(), currentUserID, q, limit)
	if err != nil {
		log.Printf("[ChatHandler] SearchUsers error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to search users",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    users,
	})
}

// ============================================================================
// WEBSOCKET REAL-TIME HANDLERS (gorilla/websocket)
// ============================================================================

// WSUpgradeMiddleware validates the session during the HTTP upgrade handshake
func (h *ChatHandler) WSUpgradeMiddleware(c *gin.Context) {
	if !isWebSocketUpgradeRequest(c.Request) {
		c.AbortWithStatusJSON(http.StatusUpgradeRequired, gin.H{
			"error": "WebSocket upgrade required",
		})
		return
	}

	token := ""
	authHeader := c.GetHeader("Authorization")
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	if token == "" {
		token = c.Query("token")
	}

	if token == "" {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
			"error": "Unauthorized: missing token query param or authorization header",
		})
		return
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
			"error": "Unauthorized: invalid or expired session",
		})
		return
	}

	// Store user attributes in Gin context for the WebSocket connection
	usernameStr := ""
	if user.Username != nil {
		usernameStr = *user.Username
	}
	c.Set("user_id", user.ID.String())
	c.Set("username", usernameStr)

	c.Next()
}

// WSConnectionHandler establishes WebSocket communication and processes incoming chat events
func (h *ChatHandler) WSConnectionHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		var userID uuid.UUID
		var username string

		// Attempt 1: From Gin context (set during upgrade middleware)
		if userIDStr := c.GetString("user_id"); userIDStr != "" {
			if parsed, err := uuid.Parse(userIDStr); err == nil {
				userID = parsed
			}
			username = c.GetString("username")
		}

		// Attempt 2: Fallback to token query param if context keys were not populated
		if userID == uuid.Nil {
			token := c.Query("token")
			if token != "" {
				user, err := h.authService.ValidateSession(c.Request.Context(), token)
				if err == nil {
					userID = user.ID
					if user.Username != nil {
						username = *user.Username
					}
				} else {
					log.Printf("[WS] Session validation failed for query token: %v", err)
				}
			}
		}

		if userID == uuid.Nil {
			log.Printf("[WS] Unauthorized connection rejected (could not resolve user)")
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Unauthorized websocket session",
			})
			return
		}

		conn, err := chatWSUpgrader.Upgrade(c.Writer, c.Request, nil)
		if err != nil {
			return
		}

		log.Printf("[WS] Connection authenticated: user_id=%s, username=%s", userID, username)

		client := NewWSClient(conn)
		conn.SetReadLimit(MaxWSMessageSize + 4096)
		_ = conn.SetReadDeadline(time.Now().Add(chatWSReadIdleTimeout))
		conn.SetPongHandler(func(string) error {
			return conn.SetReadDeadline(time.Now().Add(chatWSReadIdleTimeout))
		})

		h.hub.Register(userID, client)
		go client.WritePump()

		limiter := h.getUserRateLimiter(userID)

		defer func() {
			h.hub.Unregister(userID, client)
			client.Close()
		}()

		for {
			msgType, data, readErr := conn.ReadMessage()
			if readErr != nil {
				log.Printf("[WS] Connection closed: user_id=%s, err=%v", userID, readErr)
				return
			}
			_ = conn.SetReadDeadline(time.Now().Add(chatWSReadIdleTimeout))

			if msgType != websocket.TextMessage && msgType != websocket.BinaryMessage {
				continue
			}

			h.handleWSEvent(userID, username, client, limiter, data)
		}
	}
}

func (h *ChatHandler) handleWSEvent(
	userID uuid.UUID,
	username string,
	client *WSClient,
	limiter *ConnectionRateLimiter,
	data []byte,
) {
	// Message-size limit check
	if len(data) > MaxWSMessageSize {
		h.hub.Metrics().RecordDroppedMessage("payload_too_large")
		_ = client.Emit([]byte(`{"type":"chat:error","payload":"message size exceeds maximum limit of 64KB"}`))
		return
	}

	// Connection rate limit check
	if !limiter.Allow() {
		h.hub.Metrics().RecordDroppedMessage("rate_limited")
		_ = client.Emit([]byte(`{"type":"chat:error","payload":"rate limit exceeded, please slow down"}`))
		return
	}

	var rawEvent struct {
		Type           string          `json:"type"`
		ConversationID *uuid.UUID      `json:"conversation_id,omitempty"`
		Payload        json.RawMessage `json:"payload"`
	}

	if err := json.Unmarshal(data, &rawEvent); err != nil {
		log.Printf("[WS] Malformed JSON received from user %s: %s", userID, string(data))
		h.hub.Metrics().RecordDroppedMessage("invalid_json")
		_ = client.Emit([]byte(`{"type":"chat:error","payload":"malformed JSON event payload"}`))
		return
	}

	switch rawEvent.Type {
	case dto.WSEventSendMessage:
		if rawEvent.ConversationID == nil {
			log.Printf("[WS] SendMessage rejected: missing conversation_id from user %s", userID)
			h.hub.Metrics().RecordDroppedMessage("missing_conversation_id")
			_ = client.Emit([]byte(`{"type":"chat:error","payload":"conversation_id is required"}`))
			return
		}
		h.hub.Metrics().RecordEvent(dto.WSEventSendMessage)

		var req dto.SendMessageRequest
		if err := json.Unmarshal(rawEvent.Payload, &req); err != nil {
			log.Printf("[WS] SendMessage rejected: invalid payload struct from user %s: %v", userID, err)
			h.hub.Metrics().RecordDroppedMessage("invalid_send_payload")
			_ = client.Emit([]byte(`{"type":"chat:error","payload":"invalid send message payload format"}`))
			return
		}

		// Workflow:
		// 1. Message created over WebSocket
		// 2. Saved to database
		// 3. Delivered immediately to online users, offline users fetch from DB later
		msg, recipientIDs, err := h.chatService.SendMessage(context.Background(), *rawEvent.ConversationID, userID, req)
		if err != nil {
			log.Printf("[WS] SendMessage error from user %s in conv %s: %v", userID, *rawEvent.ConversationID, err)
			h.hub.Metrics().RecordDroppedMessage("send_failed")
			_ = client.Emit([]byte(`{"type":"chat:error","payload":"message could not be sent"}`))
			return
		}

		log.Printf("[WS] Message %s created by user %s in conv %s (delivering to %d recipients)", msg.ID, userID, *rawEvent.ConversationID, len(recipientIDs))

		// Dispatch real-time delivery to online users
		go h.dispatchRealtimeMessage(context.Background(), *rawEvent.ConversationID, userID, msg, recipientIDs)

	case dto.WSEventTyping:
		if rawEvent.ConversationID == nil {
			h.hub.Metrics().RecordDroppedMessage("missing_conversation_id")
			return
		}
		h.hub.Metrics().RecordEvent(dto.WSEventTyping)

		var typingReq struct {
			IsTyping bool `json:"is_typing"`
		}
		if err := json.Unmarshal(rawEvent.Payload, &typingReq); err != nil {
			h.hub.Metrics().RecordDroppedMessage("invalid_typing_payload")
			return
		}

		// Security authorization check: Verify sender is a genuine participant in this conversation
		isPart, err := h.chatService.IsParticipant(context.Background(), *rawEvent.ConversationID, userID)
		if err != nil || !isPart {
			h.hub.Metrics().RecordDroppedMessage("unauthorized_typing")
			return
		}

		// Throttle typing events to prevent event spam
		if h.typingThrottler.ShouldThrottle(userID, *rawEvent.ConversationID, typingReq.IsTyping) {
			h.hub.Metrics().RecordDroppedMessage("throttled_typing")
			return
		}

		participantIDs, err := h.chatService.GetParticipantUserIDs(context.Background(), *rawEvent.ConversationID)
		if err == nil {
			payload := dto.WSTypingPayload{
				ConversationID: *rawEvent.ConversationID,
				UserID:         userID,
				Username:       username,
				IsTyping:       typingReq.IsTyping,
			}
			h.hub.SendToUsersExcept(participantIDs, userID, dto.WSEventTyping, payload)
		}

	case dto.WSEventReadReceipt:
		if rawEvent.ConversationID == nil {
			h.hub.Metrics().RecordDroppedMessage("missing_conversation_id")
			return
		}
		h.hub.Metrics().RecordEvent(dto.WSEventReadReceipt)

		// Security check: Stop processing read receipts when MarkAsRead returns an error.
		// Broadcast ONLY after successful participant authorization and database persistence.
		if err := h.chatService.MarkAsRead(context.Background(), *rawEvent.ConversationID, userID); err != nil {
			h.hub.Metrics().RecordDroppedMessage("unauthorized_or_failed_read_receipt")
			return
		}

		participantIDs, err := h.chatService.GetParticipantUserIDs(context.Background(), *rawEvent.ConversationID)
		if err == nil {
			payload := dto.WSReadPayload{
				ConversationID: *rawEvent.ConversationID,
				UserID:         userID,
				ReadAt:         time.Now(),
			}
			h.hub.SendToUsersExcept(participantIDs, userID, dto.WSEventReadReceipt, payload)
		}

	default:
		h.hub.Metrics().RecordDroppedMessage("unknown_event_type")
	}
}

// GetMetrics returns real-time WebSocket telemetry and performance metrics
func (h *ChatHandler) GetMetrics(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    h.hub.Metrics().GetSnapshot(),
	})
}
