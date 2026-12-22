package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"TemariCom/internal/modules/notification/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrNotFound = errors.New("notification not found")
)

// DBTX abstracts *pgxpool.Pool and pgx.Tx so notification mutations can run atomically inside caller transactions.
type DBTX interface {
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type NotificationRepository interface {
	Create(ctx context.Context, params model.CreateNotificationParams) (*model.Notification, error)
	CreateWithDB(ctx context.Context, db DBTX, params model.CreateNotificationParams) (*model.Notification, error)
	MarkByReferenceReadWithDB(ctx context.Context, db DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (int64, error)
	DeleteByReferenceWithDB(ctx context.Context, db DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (*uuid.UUID, error)
	ListByUser(ctx context.Context, userID uuid.UUID, limit int, beforeTime *time.Time, beforeID *uuid.UUID, unreadOnly bool) ([]model.Notification, bool, error)
	GetUnreadCount(ctx context.Context, userID uuid.UUID) (int64, error)
	MarkAsRead(ctx context.Context, notificationID, userID uuid.UUID) error
	MarkAllAsRead(ctx context.Context, userID uuid.UUID) (int64, error)
	UpsertPushToken(ctx context.Context, params model.UpsertPushTokenParams) error
	DeletePushToken(ctx context.Context, userID uuid.UUID, token string) error
	DeletePushTokensByToken(ctx context.Context, token string) error
	ListPushTokensByUser(ctx context.Context, userID uuid.UUID) ([]string, error)
}

type pgNotificationRepository struct {
	db *pgxpool.Pool
}

func NewNotificationRepository(db *pgxpool.Pool) NotificationRepository {
	return &pgNotificationRepository{db: db}
}

func (r *pgNotificationRepository) Create(ctx context.Context, params model.CreateNotificationParams) (*model.Notification, error) {
	return r.CreateWithDB(ctx, r.db, params)
}

func (r *pgNotificationRepository) CreateWithDB(ctx context.Context, db DBTX, params model.CreateNotificationParams) (*model.Notification, error) {
	if db == nil {
		db = r.db
	}
	meta := params.Metadata
	if len(meta) == 0 {
		meta = json.RawMessage(`{}`)
	}

	const query = `
		WITH inserted AS (
			INSERT INTO notifications (
				user_id, actor_id, type, reference_id, title, body, metadata
			) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
			RETURNING id, user_id, actor_id, type, reference_id, title, body, metadata, is_read, read_at, created_at
		)
		SELECT
			i.id, i.user_id, i.actor_id, i.type, i.reference_id, i.title, i.body, i.metadata, i.is_read, i.read_at, i.created_at,
			u.username, u.full_name, u.avatar_key
		FROM inserted i
		LEFT JOIN users u ON u.id = i.actor_id
	`

	var n model.Notification
	var actorUsername, actorFullName, actorAvatarKey *string
	var metaBytes []byte

	err := db.QueryRow(
		ctx,
		query,
		params.UserID,
		params.ActorID,
		params.Type,
		params.ReferenceID,
		params.Title,
		params.Body,
		string(meta),
	).Scan(
		&n.ID,
		&n.UserID,
		&n.ActorID,
		&n.Type,
		&n.ReferenceID,
		&n.Title,
		&n.Body,
		&metaBytes,
		&n.IsRead,
		&n.ReadAt,
		&n.CreatedAt,
		&actorUsername,
		&actorFullName,
		&actorAvatarKey,
	)
	if err != nil {
		return nil, fmt.Errorf("create notification: %w", err)
	}

	if len(metaBytes) > 0 {
		n.Metadata = json.RawMessage(metaBytes)
	}
	if n.ActorID != nil {
		n.Actor = &model.ActorInfo{
			ID:        *n.ActorID,
			Username:  actorUsername,
			FullName:  actorFullName,
			AvatarKey: actorAvatarKey,
		}
	}

	return &n, nil
}

func (r *pgNotificationRepository) MarkByReferenceReadWithDB(
	ctx context.Context,
	db DBTX,
	userID uuid.UUID,
	notifType string,
	referenceID uuid.UUID,
) (int64, error) {
	if db == nil {
		db = r.db
	}
	tag, err := db.Exec(ctx, `
		UPDATE notifications
		SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
		WHERE user_id = $1 AND type = $2 AND reference_id = $3 AND is_read = FALSE
	`, userID, notifType, referenceID)
	if err != nil {
		return 0, fmt.Errorf("mark notification read by reference: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (r *pgNotificationRepository) DeleteByReferenceWithDB(
	ctx context.Context,
	db DBTX,
	userID uuid.UUID,
	notifType string,
	referenceID uuid.UUID,
) (*uuid.UUID, error) {
	if db == nil {
		db = r.db
	}
	rows, err := db.Query(ctx, `
		DELETE FROM notifications
		WHERE user_id = $1 AND type = $2 AND reference_id = $3
		RETURNING id
	`, userID, notifType, referenceID)
	if err != nil {
		return nil, fmt.Errorf("delete notification by reference: %w", err)
	}
	defer rows.Close()

	var deletedID *uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("scan deleted notification id: %w", err)
		}
		if deletedID == nil {
			idCopy := id
			deletedID = &idCopy
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate deleted notification ids: %w", err)
	}
	return deletedID, nil
}

func (r *pgNotificationRepository) ListByUser(
	ctx context.Context,
	userID uuid.UUID,
	limit int,
	beforeTime *time.Time,
	beforeID *uuid.UUID,
	unreadOnly bool,
) ([]model.Notification, bool, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}

	args := []any{userID}
	query := `
		SELECT
			n.id, n.user_id, n.actor_id, n.type, n.reference_id, n.title, n.body, n.metadata, n.is_read, n.read_at, n.created_at,
			u.username, u.full_name, u.avatar_key
		FROM notifications n
		LEFT JOIN users u ON u.id = n.actor_id
		WHERE n.user_id = $1
	`

	if unreadOnly {
		query += ` AND n.is_read = FALSE`
	}

	if beforeTime != nil && beforeID != nil {
		args = append(args, *beforeTime, *beforeID)
		query += fmt.Sprintf(` AND (n.created_at, n.id) < ($%d, $%d)`, len(args)-1, len(args))
	}

	args = append(args, limit+1)
	query += fmt.Sprintf(` ORDER BY n.created_at DESC, n.id DESC LIMIT $%d`, len(args))

	rows, err := r.db.Query(ctx, query, args...)
	if err != nil {
		return nil, false, fmt.Errorf("list notifications: %w", err)
	}
	defer rows.Close()

	results := make([]model.Notification, 0, limit)
	hasMore := false

	for rows.Next() {
		var n model.Notification
		var actorUsername, actorFullName, actorAvatarKey *string
		var metaBytes []byte

		if err := rows.Scan(
			&n.ID,
			&n.UserID,
			&n.ActorID,
			&n.Type,
			&n.ReferenceID,
			&n.Title,
			&n.Body,
			&metaBytes,
			&n.IsRead,
			&n.ReadAt,
			&n.CreatedAt,
			&actorUsername,
			&actorFullName,
			&actorAvatarKey,
		); err != nil {
			return nil, false, fmt.Errorf("scan notification: %w", err)
		}

		if len(results) == limit {
			hasMore = true
			break
		}

		if len(metaBytes) > 0 {
			n.Metadata = json.RawMessage(metaBytes)
		}
		if n.ActorID != nil {
			n.Actor = &model.ActorInfo{
				ID:        *n.ActorID,
				Username:  actorUsername,
				FullName:  actorFullName,
				AvatarKey: actorAvatarKey,
			}
		}

		results = append(results, n)
	}

	if err := rows.Err(); err != nil {
		return nil, false, fmt.Errorf("iterate notifications: %w", err)
	}

	return results, hasMore, nil
}

func (r *pgNotificationRepository) GetUnreadCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM notifications
		WHERE user_id = $1 AND is_read = FALSE
	`, userID).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("get unread notification count: %w", err)
	}
	return count, nil
}

func (r *pgNotificationRepository) MarkAsRead(ctx context.Context, notificationID, userID uuid.UUID) error {
	var updatedID uuid.UUID
	err := r.db.QueryRow(ctx, `
		UPDATE notifications
		SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
		WHERE id = $1 AND user_id = $2
		RETURNING id
	`, notificationID, userID).Scan(&updatedID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("mark notification read: %w", err)
	}
	return nil
}

func (r *pgNotificationRepository) MarkAllAsRead(ctx context.Context, userID uuid.UUID) (int64, error) {
	tag, err := r.db.Exec(ctx, `
		UPDATE notifications
		SET is_read = TRUE, read_at = NOW()
		WHERE user_id = $1 AND is_read = FALSE
	`, userID)
	if err != nil {
		return 0, fmt.Errorf("mark all notifications read: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (r *pgNotificationRepository) UpsertPushToken(ctx context.Context, params model.UpsertPushTokenParams) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO user_push_tokens (user_id, token, platform, device_id, created_at, updated_at, last_seen_at)
		VALUES ($1, $2, $3, $4, NOW(), NOW(), NOW())
		ON CONFLICT (token)
		DO UPDATE SET
			user_id = EXCLUDED.user_id,
			platform = EXCLUDED.platform,
			device_id = COALESCE(NULLIF(EXCLUDED.device_id, ''), user_push_tokens.device_id),
			updated_at = NOW(),
			last_seen_at = NOW()
	`, params.UserID, params.Token, params.Platform, params.DeviceID)
	if err != nil {
		return fmt.Errorf("upsert push token: %w", err)
	}
	return nil
}

func (r *pgNotificationRepository) DeletePushToken(ctx context.Context, userID uuid.UUID, token string) error {
	_, err := r.db.Exec(ctx, `
		DELETE FROM user_push_tokens
		WHERE user_id = $1 AND token = $2
	`, userID, token)
	if err != nil {
		return fmt.Errorf("delete push token: %w", err)
	}
	return nil
}

func (r *pgNotificationRepository) DeletePushTokensByToken(ctx context.Context, token string) error {
	_, err := r.db.Exec(ctx, `
		DELETE FROM user_push_tokens
		WHERE token = $1
	`, token)
	if err != nil {
		return fmt.Errorf("delete stale push token: %w", err)
	}
	return nil
}

func (r *pgNotificationRepository) ListPushTokensByUser(ctx context.Context, userID uuid.UUID) ([]string, error) {
	rows, err := r.db.Query(ctx, `
		SELECT token
		FROM user_push_tokens
		WHERE user_id = $1
		ORDER BY updated_at DESC
	`, userID)
	if err != nil {
		return nil, fmt.Errorf("list push tokens: %w", err)
	}
	defer rows.Close()

	var tokens []string
	for rows.Next() {
		var tok string
		if err := rows.Scan(&tok); err != nil {
			return nil, fmt.Errorf("scan push token: %w", err)
		}
		tokens = append(tokens, tok)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate push tokens: %w", err)
	}
	return tokens, nil
}
