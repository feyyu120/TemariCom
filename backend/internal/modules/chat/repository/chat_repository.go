package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"TemariCom/internal/modules/chat/dto"
	"TemariCom/internal/modules/chat/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrNotFound       = errors.New("chat resource not found")
	ErrForbidden      = errors.New("not a participant in this conversation")
	ErrDuplicateChat  = errors.New("conversation already exists")
	ErrCannotChatSelf = errors.New("cannot create direct chat with yourself")
)

type ChatRepository interface {
	GetOrCreateDirectConversation(ctx context.Context, user1ID, user2ID uuid.UUID) (*model.Conversation, error)
	GetUserConversations(ctx context.Context, userID uuid.UUID, limit, offset int) ([]dto.ConversationResponse, error)
	GetConversationByID(ctx context.Context, conversationID, userID uuid.UUID) (*model.Conversation, error)
	GetConversationType(ctx context.Context, conversationID uuid.UUID) (model.ConversationType, error)
	GetMessages(ctx context.Context, conversationID, currentUserID uuid.UUID, limit int, beforeTime *time.Time, beforeID *uuid.UUID) ([]dto.MessageResponse, error)
	CreateMessage(ctx context.Context, msg *model.Message) (*dto.MessageResponse, []uuid.UUID, error)
	MarkMessageDelivered(ctx context.Context, messageID, userID uuid.UUID) error
	MarkConversationAsRead(ctx context.Context, conversationID, userID uuid.UUID) error
	GetParticipantUserIDs(ctx context.Context, conversationID uuid.UUID) ([]uuid.UUID, error)
	IsParticipant(ctx context.Context, conversationID, userID uuid.UUID) (bool, error)
	SearchUsers(ctx context.Context, currentUserID uuid.UUID, query string, limit int) ([]dto.UserSearchResponse, error)
	UpdateMessageContent(ctx context.Context, conversationID, messageID, userID uuid.UUID, newContent string) (*dto.MessageResponse, []uuid.UUID, error)
	// DeleteMessage soft-deletes a message for everyone (forAll=true sets deleted_at on the message row)
	// or hides it only for the requesting user (forAll=false inserts into message_deletions).
	DeleteMessage(ctx context.Context, conversationID, messageID, userID uuid.UUID, forAll bool) ([]uuid.UUID, error)
}

type pgChatRepository struct {
	db *pgxpool.Pool
}

func NewChatRepository(db *pgxpool.Pool) ChatRepository {
	return &pgChatRepository{db: db}
}

// GetOrCreateDirectConversation finds an existing 1-on-1 chat or atomically creates one with concurrency protection
func (r *pgChatRepository) GetOrCreateDirectConversation(ctx context.Context, user1ID, user2ID uuid.UUID) (*model.Conversation, error) {
	if user1ID == user2ID {
		return nil, ErrCannotChatSelf
	}

	u1, u2 := user1ID, user2ID
	if u1.String() > u2.String() {
		u1, u2 = u2, u1
	}
	directKey := u1.String() + ":" + u2.String()

	tx, err := r.db.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	// Acquire transactional advisory lock on the deterministic pair of user IDs to serialize concurrent creations
	_, err = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2));", u1.String(), u2.String())
	if err != nil {
		return nil, fmt.Errorf("failed to acquire direct chat lock: %w", err)
	}

	// 1. Check if direct chat already exists
	findQuery := `
		SELECT c.id, c.type, c.title, c.avatar_key, c.created_by,
		       c.last_message_id, c.last_message_preview, c.last_message_at,
		       c.created_at, c.updated_at
		FROM conversations c
		JOIN conversation_participants p1 ON c.id = p1.conversation_id AND p1.user_id = $1 AND p1.left_at IS NULL
		JOIN conversation_participants p2 ON c.id = p2.conversation_id AND p2.user_id = $2 AND p2.left_at IS NULL
		WHERE c.type = 'direct'
		LIMIT 1;
	`

	var conv model.Conversation
	err = tx.QueryRow(ctx, findQuery, u1, u2).Scan(
		&conv.ID, &conv.Type, &conv.Title, &conv.AvatarKey, &conv.CreatedBy,
		&conv.LastMessageID, &conv.LastMessagePreview, &conv.LastMessageAt,
		&conv.CreatedAt, &conv.UpdatedAt,
	)
	if err == nil {
		_ = tx.Commit(ctx)
		return &conv, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("failed to query existing direct conversation: %w", err)
	}

	// 2. Create new direct conversation with direct_key uniqueness enforcement
	insertConvQuery := `
		INSERT INTO conversations (type, created_by, direct_key, last_message_at, created_at, updated_at)
		VALUES ('direct', $1, $2, NOW(), NOW(), NOW())
		ON CONFLICT (direct_key) WHERE direct_key IS NOT NULL DO UPDATE SET updated_at = conversations.updated_at
		RETURNING id, type, title, avatar_key, created_by, last_message_id, last_message_preview, last_message_at, created_at, updated_at;
	`
	err = tx.QueryRow(ctx, insertConvQuery, user1ID, directKey).Scan(
		&conv.ID, &conv.Type, &conv.Title, &conv.AvatarKey, &conv.CreatedBy,
		&conv.LastMessageID, &conv.LastMessagePreview, &conv.LastMessageAt,
		&conv.CreatedAt, &conv.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create conversation: %w", err)
	}

	// Add both participants idempotently
	insertParticipantsQuery := `
		INSERT INTO conversation_participants (conversation_id, user_id, role, last_read_at, joined_at)
		VALUES 
			($1, $2, 'member', NOW(), NOW()),
			($1, $3, 'member', NOW(), NOW())
		ON CONFLICT (conversation_id, user_id) DO NOTHING;
	`
	_, err = tx.Exec(ctx, insertParticipantsQuery, conv.ID, user1ID, user2ID)
	if err != nil {
		return nil, fmt.Errorf("failed to insert participants: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("failed to commit transaction: %w", err)
	}

	return &conv, nil
}

// GetUserConversations fetches user inbox items with unread count and peer profiles
func (r *pgChatRepository) GetUserConversations(ctx context.Context, userID uuid.UUID, limit, offset int) ([]dto.ConversationResponse, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	if offset < 0 {
		offset = 0
	}

	query := `
		SELECT
			c.id, c.type, COALESCE(c.title, ''), COALESCE(c.avatar_key, ''),
			COALESCE(c.last_message_preview, ''), c.last_message_at,
			cp.is_muted, cp.is_pinned,
			COALESCE(unread.count, 0) AS unread_count,
			peer.id, COALESCE(peer.full_name, ''), COALESCE(peer.username, ''), COALESCE(peer.avatar_key, '')
		FROM conversation_participants cp
		JOIN conversations c ON cp.conversation_id = c.id
		LEFT JOIN LATERAL (
			SELECT COUNT(*)::INT AS count
			FROM messages m
			WHERE m.conversation_id = c.id
			  AND (cp.last_read_at IS NULL OR m.created_at > cp.last_read_at)
			  AND m.sender_id != $1
			  AND m.deleted_at IS NULL
			  AND NOT EXISTS (
			        SELECT 1 FROM message_deletions mdi
			        WHERE mdi.message_id = m.id AND mdi.user_id = $1
			  )
		) unread ON true
		LEFT JOIN LATERAL (
			SELECT u.id, u.full_name, u.username, u.avatar_key
			FROM conversation_participants p_other
			JOIN users u ON p_other.user_id = u.id
			WHERE p_other.conversation_id = c.id
			  AND p_other.user_id != $1
			LIMIT 1
		) peer ON c.type = 'direct'
		WHERE cp.user_id = $1
		  AND cp.left_at IS NULL
		ORDER BY cp.is_pinned DESC, c.last_message_at DESC NULLS LAST
		LIMIT $2 OFFSET $3;
	`

	rows, err := r.db.Query(ctx, query, userID, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch user conversations: %w", err)
	}
	defer rows.Close()

	var result []dto.ConversationResponse
	for rows.Next() {
		var item dto.ConversationResponse
		var peerID *uuid.UUID
		var peerFullName, peerUsername, peerAvatar string

		err := rows.Scan(
			&item.ID, &item.Type, &item.Title, &item.AvatarKey,
			&item.LastMessagePreview, &item.LastMessageAt,
			&item.IsMuted, &item.IsPinned,
			&item.UnreadCount,
			&peerID, &peerFullName, &peerUsername, &peerAvatar,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan conversation row: %w", err)
		}

		if peerID != nil {
			item.Peer = &dto.UserSummaryDTO{
				ID:        *peerID,
				FullName:  peerFullName,
				Username:  peerUsername,
				AvatarURL: peerAvatar,
			}
		}

		result = append(result, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating conversations: %w", err)
	}

	return result, nil
}

// GetConversationByID verifies membership and fetches conversation model
func (r *pgChatRepository) GetConversationByID(ctx context.Context, conversationID, userID uuid.UUID) (*model.Conversation, error) {
	query := `
		SELECT c.id, c.type, c.title, c.avatar_key, c.created_by,
		       c.last_message_id, c.last_message_preview, c.last_message_at,
		       c.created_at, c.updated_at
		FROM conversations c
		JOIN conversation_participants cp ON c.id = cp.conversation_id AND cp.user_id = $2 AND cp.left_at IS NULL
		WHERE c.id = $1;
	`

	var conv model.Conversation
	err := r.db.QueryRow(ctx, query, conversationID, userID).Scan(
		&conv.ID, &conv.Type, &conv.Title, &conv.AvatarKey, &conv.CreatedBy,
		&conv.LastMessageID, &conv.LastMessagePreview, &conv.LastMessageAt,
		&conv.CreatedAt, &conv.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrForbidden
		}
		return nil, fmt.Errorf("failed to get conversation: %w", err)
	}

	return &conv, nil
}

// GetMessages retrieves messages using cursor pagination (created_at, id) with receipt status
func (r *pgChatRepository) GetMessages(ctx context.Context, conversationID, currentUserID uuid.UUID, limit int, beforeTime *time.Time, beforeID *uuid.UUID) ([]dto.MessageResponse, error) {
	if limit <= 0 || limit > 70 {
		limit = 20
	}

	query := `
		SELECT
			m.id, m.conversation_id, m.sender_id, COALESCE(m.content, ''),
			m.message_type, COALESCE(m.media_key, ''), COALESCE(m.media_mime_type, ''), m.media_size_bytes,
			m.reply_to_id, m.forwarded_from_message_id,
			m.created_at, m.edited_at,
			u.id, COALESCE(u.full_name, ''), COALESCE(u.username, ''), COALESCE(u.avatar_key, ''),
			COALESCE(bool_or(mr.delivered_at IS NOT NULL), false) AS is_delivered,
			COALESCE(bool_or(mr.read_at IS NOT NULL), false) AS is_read,
			COALESCE(rm.content, '') AS reply_to_content,
			COALESCE(ru.full_name, ru.username, '') AS reply_to_sender_name,
			COALESCE(fm.content, '') AS forwarded_from_content,
			COALESCE(fu.full_name, fu.username, '') AS forwarded_from_name
		FROM messages m
		JOIN users u ON m.sender_id = u.id
		LEFT JOIN messages rm ON m.reply_to_id = rm.id AND rm.conversation_id = m.conversation_id AND rm.deleted_at IS NULL
		LEFT JOIN users ru ON rm.sender_id = ru.id
		LEFT JOIN messages fm ON m.forwarded_from_message_id = fm.id AND fm.deleted_at IS NULL
		LEFT JOIN users fu ON fm.sender_id = fu.id
		LEFT JOIN message_receipts mr ON m.id = mr.message_id
		LEFT JOIN message_deletions mdel ON mdel.message_id = m.id AND mdel.user_id = $4
		WHERE m.conversation_id = $1
		  AND (
		        $2::TIMESTAMPTZ IS NULL
		     OR m.created_at < $2
		     OR (m.created_at = $2 AND ($5::UUID IS NULL OR m.id < $5))
		  )
		  AND m.deleted_at IS NULL
		  AND mdel.message_id IS NULL
		GROUP BY m.id, u.id, rm.id, ru.id, fm.id, fu.id
		ORDER BY m.created_at DESC, m.id DESC
		LIMIT $3;
	`

	rows, err := r.db.Query(ctx, query, conversationID, beforeTime, limit, currentUserID, beforeID)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch messages: %w", err)
	}
	defer rows.Close()

	var result []dto.MessageResponse
	for rows.Next() {
		var msg dto.MessageResponse
		var sender dto.UserSummaryDTO

		err := rows.Scan(
			&msg.ID, &msg.ConversationID, &msg.SenderID, &msg.Content,
			&msg.MessageType, &msg.MediaKey, &msg.MediaMimeType, &msg.MediaSizeBytes,
			&msg.ReplyToID, &msg.ForwardedFromMessageID,
			&msg.CreatedAt, &msg.EditedAt,
			&sender.ID, &sender.FullName, &sender.Username, &sender.AvatarURL,
			&msg.IsDelivered, &msg.IsRead,
			&msg.ReplyToContent, &msg.ReplyToSenderName,
			&msg.ForwardedFromContent, &msg.ForwardedFromName,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan message row: %w", err)
		}

		msg.Sender = &sender
		result = append(result, msg)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating messages: %w", err)
	}

	return result, nil
}

// CreateMessage writes message and updates conversation/receipts in transaction
func (r *pgChatRepository) CreateMessage(ctx context.Context, msg *model.Message) (*dto.MessageResponse, []uuid.UUID, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	// Authorization & Data Exposure check: Reply message MUST belong to this conversation
	if msg.ReplyToID != nil {
		var replyConvID uuid.UUID
		err = tx.QueryRow(ctx, "SELECT conversation_id FROM messages WHERE id = $1 AND deleted_at IS NULL;", msg.ReplyToID).Scan(&replyConvID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return nil, nil, errors.New("referenced reply message does not exist or has been deleted")
			}
			return nil, nil, fmt.Errorf("failed to verify reply message: %w", err)
		}
		if replyConvID != msg.ConversationID {
			return nil, nil, errors.New("reply message does not belong to this conversation")
		}
	}

	// Authorization & Data Exposure check: Forwarded message MUST come from a conversation accessible to sender
	if msg.ForwardedFromMessageID != nil {
		var isParticipantInSource bool
		err = tx.QueryRow(ctx, `
			SELECT EXISTS(
				SELECT 1 FROM messages m
				JOIN conversation_participants cp ON m.conversation_id = cp.conversation_id AND cp.user_id = $2 AND cp.left_at IS NULL
				WHERE m.id = $1 AND m.deleted_at IS NULL
			);
		`, msg.ForwardedFromMessageID, msg.SenderID).Scan(&isParticipantInSource)
		if err != nil {
			return nil, nil, fmt.Errorf("failed to verify forward message: %w", err)
		}
		if !isParticipantInSource {
			return nil, nil, errors.New("cannot forward message from an inaccessible conversation")
		}
	}

	insertMsgQuery := `
		INSERT INTO messages (
			conversation_id, sender_id, content, message_type,
			media_key, media_mime_type, media_size_bytes,
			reply_to_id, forwarded_from_message_id, created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW()
		)
		RETURNING id, created_at, updated_at;
	`

	if msg.MessageType == "" {
		msg.MessageType = model.MessageTypeText
	}

	err = tx.QueryRow(ctx, insertMsgQuery,
		msg.ConversationID, msg.SenderID, msg.Content, msg.MessageType,
		msg.MediaKey, msg.MediaMimeType, msg.MediaSizeBytes,
		msg.ReplyToID, msg.ForwardedFromMessageID,
	).Scan(&msg.ID, &msg.CreatedAt, &msg.UpdatedAt)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to insert message: %w", err)
	}

	// Prepare preview text
	preview := ""
	if msg.Content != nil && *msg.Content != "" {
		preview = *msg.Content
		if len(preview) > 100 {
			preview = preview[:97] + "..."
		}
	} else {
		preview = fmt.Sprintf("[%s message]", msg.MessageType)
	}

	// Update conversation's last message info preventing timestamp regression
	updateConvQuery := `
		UPDATE conversations
		SET last_message_id = CASE WHEN last_message_at IS NULL OR $3 >= last_message_at THEN $1 ELSE last_message_id END,
		    last_message_preview = CASE WHEN last_message_at IS NULL OR $3 >= last_message_at THEN $2 ELSE last_message_preview END,
		    last_message_at = GREATEST(COALESCE(last_message_at, $3), $3),
		    updated_at = NOW()
		WHERE id = $4;
	`
	_, err = tx.Exec(ctx, updateConvQuery, msg.ID, preview, msg.CreatedAt, msg.ConversationID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to update conversation last message: %w", err)
	}

	// Update sender's last_read_at preventing timestamp regression
	updateReadQuery := `
		UPDATE conversation_participants
		SET last_read_at = GREATEST(COALESCE(last_read_at, $1), $1)
		WHERE conversation_id = $2 AND user_id = $3;
	`
	_, err = tx.Exec(ctx, updateReadQuery, msg.CreatedAt, msg.ConversationID, msg.SenderID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to update sender last_read_at: %w", err)
	}

	// Fetch all other participant IDs in the conversation
	partQuery := `
		SELECT user_id
		FROM conversation_participants
		WHERE conversation_id = $1 AND user_id != $2 AND left_at IS NULL;
	`
	rows, err := tx.Query(ctx, partQuery, msg.ConversationID, msg.SenderID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to query participants: %w", err)
	}
	defer rows.Close()

	var recipientIDs []uuid.UUID
	for rows.Next() {
		var uid uuid.UUID
		if err := rows.Scan(&uid); err != nil {
			return nil, nil, err
		}
		recipientIDs = append(recipientIDs, uid)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, fmt.Errorf("error iterating participants: %w", err)
	}
	rows.Close()

	// Pre-insert receipt records for other participants
	if len(recipientIDs) > 0 {
		receiptQuery := `
			INSERT INTO message_receipts (message_id, user_id)
			VALUES ($1, $2)
			ON CONFLICT (message_id, user_id) DO NOTHING;
		`
		for _, recipientID := range recipientIDs {
			_, err = tx.Exec(ctx, receiptQuery, msg.ID, recipientID)
			if err != nil {
				return nil, nil, fmt.Errorf("failed to insert message receipt: %w", err)
			}
		}
	}

	// Fetch sender details
	var sender dto.UserSummaryDTO
	fetchSenderQuery := `
		SELECT id, COALESCE(full_name, ''), COALESCE(username, ''), COALESCE(avatar_key, '')
		FROM users
		WHERE id = $1;
	`
	err = tx.QueryRow(ctx, fetchSenderQuery, msg.SenderID).Scan(
		&sender.ID, &sender.FullName, &sender.Username, &sender.AvatarURL,
	)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to fetch sender info: %w", err)
	}

	replyToContent := ""
	replyToSenderName := ""
	forwardedFromContent := ""
	forwardedFromName := ""

	if msg.ReplyToID != nil || msg.ForwardedFromMessageID != nil {
		fetchRefQuery := `
			SELECT 
				COALESCE(rm.content, ''),
				COALESCE(ru.full_name, ru.username, ''),
				COALESCE(fm.content, ''),
				COALESCE(fu.full_name, fu.username, '')
			FROM (SELECT $1::uuid AS rep_id, $2::uuid AS fwd_id, $3::uuid AS cid) p
			LEFT JOIN messages rm ON p.rep_id = rm.id AND rm.conversation_id = p.cid AND rm.deleted_at IS NULL
			LEFT JOIN users ru ON rm.sender_id = ru.id
			LEFT JOIN messages fm ON p.fwd_id = fm.id AND fm.deleted_at IS NULL
			LEFT JOIN users fu ON fm.sender_id = fu.id;
		`
		_ = tx.QueryRow(ctx, fetchRefQuery, msg.ReplyToID, msg.ForwardedFromMessageID, msg.ConversationID).Scan(
			&replyToContent, &replyToSenderName, &forwardedFromContent, &forwardedFromName,
		)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, nil, fmt.Errorf("failed to commit transaction: %w", err)
	}

	contentStr := ""
	if msg.Content != nil {
		contentStr = *msg.Content
	}
	mediaKeyStr := ""
	if msg.MediaKey != nil {
		mediaKeyStr = *msg.MediaKey
	}
	mimeTypeStr := ""
	if msg.MediaMimeType != nil {
		mimeTypeStr = *msg.MediaMimeType
	}

	created := &dto.MessageResponse{
		ID:                     msg.ID,
		ConversationID:         msg.ConversationID,
		SenderID:               msg.SenderID,
		Content:                contentStr,
		MessageType:            string(msg.MessageType),
		MediaKey:               mediaKeyStr,
		MediaMimeType:          mimeTypeStr,
		MediaSizeBytes:         msg.MediaSizeBytes,
		ReplyToID:              msg.ReplyToID,
		ForwardedFromMessageID: msg.ForwardedFromMessageID,
		ReplyToContent:         replyToContent,
		ReplyToSenderName:      replyToSenderName,
		ForwardedFromContent:   forwardedFromContent,
		ForwardedFromName:      forwardedFromName,
		IsDelivered:            false,
		IsRead:                 false,
		Sender:                 &sender,
		CreatedAt:              msg.CreatedAt,
		EditedAt:               msg.EditedAt,
	}

	return created, recipientIDs, nil
}

// MarkMessageDelivered sets delivered_at on receipt for message
func (r *pgChatRepository) MarkMessageDelivered(ctx context.Context, messageID, userID uuid.UUID) error {
	query := `
		INSERT INTO message_receipts (message_id, user_id, delivered_at)
		VALUES ($1, $2, NOW())
		ON CONFLICT (message_id, user_id)
		DO UPDATE SET delivered_at = COALESCE(message_receipts.delivered_at, NOW());
	`
	_, err := r.db.Exec(ctx, query, messageID, userID)
	return err
}

// MarkConversationAsRead updates participant's last_read_at and marks message_receipts.read_at preventing timestamp regression
func (r *pgChatRepository) MarkConversationAsRead(ctx context.Context, conversationID, userID uuid.UUID) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("failed to begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	updateParticipantQuery := `
		UPDATE conversation_participants
		SET last_read_at = GREATEST(COALESCE(last_read_at, NOW()), NOW())
		WHERE conversation_id = $1 AND user_id = $2;
	`
	_, err = tx.Exec(ctx, updateParticipantQuery, conversationID, userID)
	if err != nil {
		return fmt.Errorf("failed to update participant read timestamp: %w", err)
	}

	updateReceiptsQuery := `
		UPDATE message_receipts mr
		SET read_at = COALESCE(mr.read_at, NOW()),
		    delivered_at = COALESCE(mr.delivered_at, NOW())
		FROM messages m
		WHERE mr.message_id = m.id
		  AND m.conversation_id = $1
		  AND mr.user_id = $2
		  AND mr.read_at IS NULL;
	`
	_, err = tx.Exec(ctx, updateReceiptsQuery, conversationID, userID)
	if err != nil {
		return fmt.Errorf("failed to update message receipts: %w", err)
	}

	return tx.Commit(ctx)
}

// GetParticipantUserIDs retrieves active participant IDs of a conversation
func (r *pgChatRepository) GetParticipantUserIDs(ctx context.Context, conversationID uuid.UUID) ([]uuid.UUID, error) {
	query := `
		SELECT user_id
		FROM conversation_participants
		WHERE conversation_id = $1 AND left_at IS NULL;
	`
	rows, err := r.db.Query(ctx, query, conversationID)
	if err != nil {
		return nil, fmt.Errorf("failed to get participant user IDs: %w", err)
	}
	defer rows.Close()

	var userIDs []uuid.UUID
	for rows.Next() {
		var uid uuid.UUID
		if err := rows.Scan(&uid); err != nil {
			return nil, err
		}
		userIDs = append(userIDs, uid)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating participants: %w", err)
	}

	return userIDs, nil
}

// IsParticipant checks if a user is currently a participant in a conversation
func (r *pgChatRepository) IsParticipant(ctx context.Context, conversationID, userID uuid.UUID) (bool, error) {
	query := `
		SELECT EXISTS(
			SELECT 1 FROM conversation_participants
			WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL
		);
	`
	var exists bool
	err := r.db.QueryRow(ctx, query, conversationID, userID).Scan(&exists)
	return exists, err
}

// GetConversationType returns the type ('direct' or 'group') of a conversation.
func (r *pgChatRepository) GetConversationType(ctx context.Context, conversationID uuid.UUID) (model.ConversationType, error) {
	var convType string
	err := r.db.QueryRow(ctx, `SELECT type FROM conversations WHERE id = $1`, conversationID).Scan(&convType)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", ErrNotFound
		}
		return "", fmt.Errorf("failed to get conversation type: %w", err)
	}
	return model.ConversationType(convType), nil
}

// SearchUsers searches for students/users by username, full name, or email prefix excluding current user
func (r *pgChatRepository) SearchUsers(ctx context.Context, currentUserID uuid.UUID, query string, limit int) ([]dto.UserSearchResponse, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}

	cleanQuery := strings.TrimPrefix(strings.TrimSpace(query), "@")
	if cleanQuery == "" {
		return []dto.UserSearchResponse{}, nil
	}

	sqlQuery := `
		SELECT
			u.id,
			COALESCE(u.username, ''),
			COALESCE(u.full_name, ''),
			COALESCE(u.avatar_key, '')
		FROM users u
		WHERE u.id != $1
		  AND (
		        LOWER(u.username) LIKE LOWER($2) || '%'
		     OR LOWER(u.full_name) LIKE '%' || LOWER($2) || '%'
		     OR LOWER(u.email) LIKE LOWER($2) || '%'
		  )
		ORDER BY
		    CASE WHEN LOWER(u.username) = LOWER($2) THEN 0
		         WHEN LOWER(u.username) LIKE LOWER($2) || '%' THEN 1
		         ELSE 2 END,
		    u.username ASC
		LIMIT $3;
	`

	rows, err := r.db.Query(ctx, sqlQuery, currentUserID, cleanQuery, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to search users: %w", err)
	}
	defer rows.Close()

	var users []dto.UserSearchResponse
	for rows.Next() {
		var u dto.UserSearchResponse
		if err := rows.Scan(&u.ID, &u.Username, &u.FullName, &u.AvatarURL); err != nil {
			return nil, err
		}
		users = append(users, u)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating user search results: %w", err)
	}

	if users == nil {
		users = []dto.UserSearchResponse{}
	}

	return users, nil
}

// UpdateMessageContent updates message text content and sets edited_at = NOW()
func (r *pgChatRepository) UpdateMessageContent(ctx context.Context, conversationID, messageID, userID uuid.UUID, newContent string) (*dto.MessageResponse, []uuid.UUID, error) {
	isPart, err := r.IsParticipant(ctx, conversationID, userID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to verify participant status: %w", err)
	}
	if !isPart {
		return nil, nil, ErrForbidden
	}

	// Verify message exists and belongs to caller
	var senderID uuid.UUID
	checkQuery := `SELECT sender_id FROM messages WHERE id = $1 AND conversation_id = $2 AND deleted_at IS NULL;`
	err = r.db.QueryRow(ctx, checkQuery, messageID, conversationID).Scan(&senderID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, ErrNotFound
		}
		return nil, nil, fmt.Errorf("failed to check message: %w", err)
	}
	if senderID != userID {
		return nil, nil, ErrForbidden
	}

	query := `
		UPDATE messages
		SET content = $1,
		    edited_at = NOW(),
		    updated_at = NOW()
		WHERE id = $2 AND conversation_id = $3 AND sender_id = $4 AND deleted_at IS NULL
		RETURNING id, conversation_id, sender_id, COALESCE(content, ''), message_type,
		          COALESCE(media_key, ''), COALESCE(media_mime_type, ''), media_size_bytes,
		          reply_to_id, forwarded_from_message_id, created_at, edited_at;
	`
	var m dto.MessageResponse
	err = r.db.QueryRow(ctx, query, newContent, messageID, conversationID, userID).Scan(
		&m.ID, &m.ConversationID, &m.SenderID, &m.Content, &m.MessageType,
		&m.MediaKey, &m.MediaMimeType, &m.MediaSizeBytes,
		&m.ReplyToID, &m.ForwardedFromMessageID, &m.CreatedAt, &m.EditedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, ErrNotFound
		}
		return nil, nil, fmt.Errorf("failed to update message content: %w", err)
	}

	// Update conversation's preview if this was the last message
	updateConvPreviewQuery := `
		UPDATE conversations
		SET last_message_preview = $1,
		    updated_at = NOW()
		WHERE id = $2 AND last_message_id = $3;
	`
	preview := newContent
	if len(preview) > 100 {
		preview = preview[:97] + "..."
	}
	_, _ = r.db.Exec(ctx, updateConvPreviewQuery, preview, conversationID, messageID)

	// Fetch sender details
	var sender dto.UserSummaryDTO
	fetchSenderQuery := `
		SELECT id, COALESCE(full_name, ''), COALESCE(username, ''), COALESCE(avatar_key, '')
		FROM users
		WHERE id = $1;
	`
	if err := r.db.QueryRow(ctx, fetchSenderQuery, m.SenderID).Scan(
		&sender.ID, &sender.FullName, &sender.Username, &sender.AvatarURL,
	); err == nil {
		m.Sender = &sender
	}

	// Fetch reply & forward details if present restricted to conversation
	if m.ReplyToID != nil || m.ForwardedFromMessageID != nil {
		fetchRefQuery := `
			SELECT 
				COALESCE(rm.content, ''),
				COALESCE(ru.full_name, ru.username, ''),
				COALESCE(fm.content, ''),
				COALESCE(fu.full_name, fu.username, '')
			FROM (SELECT $1::uuid AS rep_id, $2::uuid AS fwd_id, $3::uuid AS cid) p
			LEFT JOIN messages rm ON p.rep_id = rm.id AND rm.conversation_id = p.cid AND rm.deleted_at IS NULL
			LEFT JOIN users ru ON rm.sender_id = ru.id
			LEFT JOIN messages fm ON p.fwd_id = fm.id AND fm.deleted_at IS NULL
			LEFT JOIN users fu ON fm.sender_id = fu.id;
		`
		_ = r.db.QueryRow(ctx, fetchRefQuery, m.ReplyToID, m.ForwardedFromMessageID, conversationID).Scan(
			&m.ReplyToContent, &m.ReplyToSenderName, &m.ForwardedFromContent, &m.ForwardedFromName,
		)
	}

	// Fetch participant user IDs to broadcast update
	partIDs, _ := r.GetParticipantUserIDs(ctx, conversationID)
	return &m, partIDs, nil
}

// DeleteMessage removes a message with scope control:
//   - forAll=true: Soft-deletes from the messages table (sender only). Notified to all participants.
//   - forAll=false: Inserts into message_deletions so the message is hidden only for this user.
func (r *pgChatRepository) DeleteMessage(ctx context.Context, conversationID, messageID, userID uuid.UUID, forAll bool) ([]uuid.UUID, error) {
	isPart, err := r.IsParticipant(ctx, conversationID, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to verify participant status: %w", err)
	}
	if !isPart {
		return nil, ErrForbidden
	}

	// Verify message exists in this conversation
	var senderID uuid.UUID
	checkQuery := `SELECT sender_id FROM messages WHERE id = $1 AND conversation_id = $2 AND deleted_at IS NULL;`
	err = r.db.QueryRow(ctx, checkQuery, messageID, conversationID).Scan(&senderID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("failed to query message: %w", err)
	}

	if forAll {
		// Only the original sender may delete for everyone
		if senderID != userID {
			return nil, ErrForbidden
		}

		query := `
			UPDATE messages
			SET deleted_at = NOW(),
			    updated_at = NOW()
			WHERE id = $1 AND conversation_id = $2 AND sender_id = $3 AND deleted_at IS NULL;
		`
		cmd, err := r.db.Exec(ctx, query, messageID, conversationID, userID)
		if err != nil {
			return nil, fmt.Errorf("failed to delete message for everyone: %w", err)
		}
		if cmd.RowsAffected() == 0 {
			return nil, ErrNotFound
		}

		// Update conversation preview if this was the last message
		updateLastQuery := `
			UPDATE conversations
			SET last_message_preview = COALESCE(
			    (SELECT COALESCE(content, '[' || message_type || ' message]')
			     FROM messages
			     WHERE conversation_id = $1 AND deleted_at IS NULL
			     ORDER BY created_at DESC LIMIT 1),
			    ''
			),
			updated_at = NOW()
			WHERE id = $1 AND last_message_id = $2;
		`
		_, _ = r.db.Exec(ctx, updateLastQuery, conversationID, messageID)
	} else {
		// Delete for me only — insert hidden record
		insertQuery := `
			INSERT INTO message_deletions (message_id, user_id)
			VALUES ($1, $2)
			ON CONFLICT (message_id, user_id) DO NOTHING;
		`
		if _, err := r.db.Exec(ctx, insertQuery, messageID, userID); err != nil {
			return nil, fmt.Errorf("failed to hide message for user: %w", err)
		}
	}

	partIDs, _ := r.GetParticipantUserIDs(ctx, conversationID)
	return partIDs, nil
}
