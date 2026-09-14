package dto

import (
	"time"

	"github.com/google/uuid"
)

// CreateDirectChatRequest initiates or retrieves a 1-on-1 direct conversation
type CreateDirectChatRequest struct {
	TargetUserID uuid.UUID `json:"target_user_id" validate:"required"`
}

// SendMessageRequest payload for REST and WebSocket message sending
type SendMessageRequest struct {
	Content     string     `json:"content"`
	MessageType string     `json:"message_type" validate:"omitempty,oneof=text image file audio system"`
	MediaURL    string     `json:"media_url,omitempty"`
	MediaKey    string     `json:"media_key,omitempty"`
	ReplyToID   *uuid.UUID `json:"reply_to_id,omitempty"`
}

// UserSummaryDTO provides sender or peer identification with CDN avatar resolution
type UserSummaryDTO struct {
	ID        uuid.UUID `json:"id"`
	FullName  string    `json:"full_name"`
	Username  string    `json:"username"`
	AvatarURL string    `json:"avatar_url"`
	IsOnline  bool      `json:"is_online"`
}

// MessageResponse represents a single message with populated sender profile
type MessageResponse struct {
	ID             uuid.UUID       `json:"id"`
	ConversationID uuid.UUID       `json:"conversation_id"`
	SenderID       uuid.UUID       `json:"sender_id"`
	Sender         *UserSummaryDTO `json:"sender,omitempty"`
	Content        string          `json:"content"`
	MessageType    string          `json:"message_type"`
	MediaURL       string          `json:"media_url,omitempty"`
	ReplyToID      *uuid.UUID      `json:"reply_to_id,omitempty"`
	Status         string          `json:"status"`
	CreatedAt      time.Time       `json:"created_at"`
	UpdatedAt      time.Time       `json:"updated_at"`
}

// ConversationResponse represents an inbox conversation item with unread badge count
type ConversationResponse struct {
	ID                 uuid.UUID       `json:"id"`
	Type               string          `json:"type"`
	Title              string          `json:"title"`
	AvatarURL          string          `json:"avatar_url"`
	LastMessagePreview string          `json:"last_message_preview"`
	LastMessageAt      time.Time       `json:"last_message_at"`
	UnreadCount        int             `json:"unread_count"`
	IsMuted            bool            `json:"is_muted"`
	IsPinned           bool            `json:"is_pinned"`
	Peer               *UserSummaryDTO `json:"peer,omitempty"` // For direct 1-on-1 chats, details of the other user
}

// CursorPaginationQuery query parameters for high-performance message fetching
type CursorPaginationQuery struct {
	Limit  int    `query:"limit"`
	Before string `query:"before"` // ISO8601 timestamp string
}

// MessagesPageResponse cursor-paginated messages container
type MessagesPageResponse struct {
	Messages   []MessageResponse `json:"messages"`
	NextCursor *string           `json:"next_cursor,omitempty"`
	HasMore    bool              `json:"has_more"`
}

// WebSocket Event Constants
const (
	WSEventNewMessage  = "chat:new_message"
	WSEventSendMessage = "chat:send_message"
	WSEventTyping      = "chat:typing"
	WSEventReadReceipt = "chat:read"
	WSEventPresence    = "chat:presence"
	WSEventError       = "chat:error"
)

// WSEvent wrapper for all client/server WebSocket events
type WSEvent struct {
	Type           string     `json:"type"`
	ConversationID *uuid.UUID `json:"conversation_id,omitempty"`
	Payload        any        `json:"payload"`
}

// WSTypingPayload broadcast when a user starts/stops typing
type WSTypingPayload struct {
	ConversationID uuid.UUID `json:"conversation_id"`
	UserID         uuid.UUID `json:"user_id"`
	Username       string    `json:"username"`
	IsTyping       bool      `json:"is_typing"`
}

// WSReadPayload broadcast when messages are marked as read
type WSReadPayload struct {
	ConversationID uuid.UUID `json:"conversation_id"`
	UserID         uuid.UUID `json:"user_id"`
	ReadAt         time.Time `json:"read_at"`
}
