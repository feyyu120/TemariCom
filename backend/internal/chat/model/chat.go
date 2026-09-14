package model

import (
	"time"

	"github.com/google/uuid"
)

type ConversationType string

const (
	ConversationTypeDirect ConversationType = "direct"
	ConversationTypeGroup  ConversationType = "group"
)

type MessageType string

const (
	MessageTypeText   MessageType = "text"
	MessageTypeImage  MessageType = "image"
	MessageTypeFile   MessageType = "file"
	MessageTypeAudio  MessageType = "audio"
	MessageTypeSystem MessageType = "system"
)

type MessageStatus string

const (
	MessageStatusSent      MessageStatus = "sent"
	MessageStatusDelivered MessageStatus = "delivered"
	MessageStatusRead      MessageStatus = "read"
)

type ParticipantRole string

const (
	ParticipantRoleAdmin  ParticipantRole = "admin"
	ParticipantRoleMember ParticipantRole = "member"
)

type Conversation struct {
	ID                 uuid.UUID        `json:"id"`
	Type               ConversationType `json:"type"`
	Title              *string          `json:"title,omitempty"`
	AvatarURL          *string          `json:"avatar_url,omitempty"`
	CreatedBy          *uuid.UUID       `json:"created_by,omitempty"`
	LastMessageID      *uuid.UUID       `json:"last_message_id,omitempty"`
	LastMessagePreview *string          `json:"last_message_preview,omitempty"`
	LastMessageAt      time.Time        `json:"last_message_at"`
	CreatedAt          time.Time        `json:"created_at"`
	UpdatedAt          time.Time        `json:"updated_at"`
}

type Participant struct {
	ConversationID uuid.UUID       `json:"conversation_id"`
	UserID         uuid.UUID       `json:"user_id"`
	Role           ParticipantRole `json:"role"`
	LastReadAt     time.Time       `json:"last_read_at"`
	IsMuted        bool            `json:"is_muted"`
	IsPinned       bool            `json:"is_pinned"`
	JoinedAt       time.Time       `json:"joined_at"`
	LeftAt         *time.Time      `json:"left_at,omitempty"`
}

type Message struct {
	ID             uuid.UUID     `json:"id"`
	ConversationID uuid.UUID     `json:"conversation_id"`
	SenderID       uuid.UUID     `json:"sender_id"`
	Content        *string       `json:"content,omitempty"`
	MessageType    MessageType   `json:"message_type"`
	MediaURL       *string       `json:"media_url,omitempty"`
	MediaKey       *string       `json:"media_key,omitempty"`
	ReplyToID      *uuid.UUID    `json:"reply_to_id,omitempty"`
	Status         MessageStatus `json:"status"`
	CreatedAt      time.Time     `json:"created_at"`
	UpdatedAt      time.Time     `json:"updated_at"`
	DeletedAt      *time.Time    `json:"deleted_at,omitempty"`
}
