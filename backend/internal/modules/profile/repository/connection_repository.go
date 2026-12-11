package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	notifModel "TemariCom/internal/modules/notification/model"
	notifRepo "TemariCom/internal/modules/notification/repository"
	"TemariCom/internal/modules/profile/dto"
	"TemariCom/internal/modules/profile/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var (
	ErrCannotConnectSelf          = errors.New("cannot connect with yourself")
	ErrConnectionRequestNotFound  = errors.New("connection request not found")
	ErrConnectionNotFound         = errors.New("connection not found")
	ErrConnectionAlreadyAccepted  = errors.New("connection request was already accepted")
	ErrCannotAcceptOwnRequest     = errors.New("cannot accept your own connection request")
	ErrCannotDeclineOwnRequest    = errors.New("cannot decline your own connection request")
	ErrInvalidConnectionDirection = errors.New("direction must be incoming or outgoing")
)

// NotificationTxWriter persists notification mutations inside the caller's DB transaction.
type NotificationTxWriter interface {
	CreateInTx(ctx context.Context, db notifRepo.DBTX, params notifModel.CreateNotificationParams) (*notifModel.Notification, error)
	MarkByReferenceReadInTx(ctx context.Context, db notifRepo.DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (int64, error)
	DeleteByReferenceInTx(ctx context.Context, db notifRepo.DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (*uuid.UUID, error)
}

// ConnectionMutationResult captures committed DB changes plus notification payloads to dispatch after commit.
type ConnectionMutationResult struct {
	ConnectionID         uuid.UUID
	Status               model.ConnectionStatus
	TargetUserID         uuid.UUID
	TargetConnectionsCnt int64
	ActorConnectionsCnt  int64
	AutoAccepted         bool
	Idempotent           bool
	CreatedNotification  *notifModel.Notification
	SyncRecipientID      *uuid.UUID
	SyncReason           string
	RemovedNotifID       *uuid.UUID
}

type connectionRow struct {
	ID          uuid.UUID
	RequesterID uuid.UUID
	RecipientID uuid.UUID
	Status      string
	CreatedAt   time.Time
	UpdatedAt   time.Time
	AcceptedAt  *time.Time
}

func (r *pgxStudentProfileRepository) GetConnectionStatus(
	ctx context.Context,
	viewerID uuid.UUID,
	targetUserID uuid.UUID,
) (model.ConnectionStatus, error) {
	if viewerID == uuid.Nil || targetUserID == uuid.Nil || viewerID == targetUserID {
		return model.ConnectionStatusNone, nil
	}

	var requesterID, recipientID uuid.UUID
	var status string
	err := r.db.QueryRow(ctx, `
		SELECT requester_id, recipient_id, status
		FROM connections
		WHERE LEAST(requester_id, recipient_id) = LEAST($1::uuid, $2::uuid)
		  AND GREATEST(requester_id, recipient_id) = GREATEST($1::uuid, $2::uuid)
	`, viewerID, targetUserID).Scan(&requesterID, &recipientID, &status)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return model.ConnectionStatusNone, nil
		}
		return model.ConnectionStatusNone, fmt.Errorf("get connection status: %w", err)
	}

	switch status {
	case "accepted":
		return model.ConnectionStatusConnected, nil
	case "pending":
		if requesterID == viewerID {
			return model.ConnectionStatusPendingSent, nil
		}
		return model.ConnectionStatusPendingReceived, nil
	default:
		return model.ConnectionStatusNone, nil
	}
}

func (r *pgxStudentProfileRepository) GetConnectionsCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	return countAcceptedConnectionsDB(ctx, r.db, userID)
}

func (r *pgxStudentProfileRepository) GetPendingConnectionRequestsCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM connections c
		JOIN users u ON u.id = c.requester_id
		WHERE c.recipient_id = $1
		  AND c.status = 'pending'
		  AND u.account_status NOT IN ('suspended', 'banned', 'deactivated')
	`, userID).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("count pending connection requests: %w", err)
	}
	return count, nil
}

func (r *pgxStudentProfileRepository) SendConnectionRequest(
	ctx context.Context,
	requesterID uuid.UUID,
	recipientID uuid.UUID,
) (*ConnectionMutationResult, error) {
	if requesterID == recipientID {
		return nil, ErrCannotConnectSelf
	}

	tx, err := r.db.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin connection request tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	requesterName, err := verifyPairUsersAndGetActorName(ctx, tx, requesterID, recipientID)
	if err != nil {
		return nil, err
	}

	var result ConnectionMutationResult
	for attempt := 0; attempt < 2; attempt++ {
		conn, inserted, insErr := insertPendingConnection(ctx, tx, requesterID, recipientID)
		if insErr != nil {
			return nil, insErr
		}
		if inserted {
			result.ConnectionID = conn.ID
			result.Status = model.ConnectionStatusPendingSent
			result.TargetUserID = recipientID

			if r.notifWriter != nil {
				notif, nErr := r.notifWriter.CreateInTx(ctx, tx, notifModel.CreateNotificationParams{
					UserID:      recipientID,
					ActorID:     &requesterID,
					Type:        notifModel.NotificationTypeConnectionRequest,
					ReferenceID: &conn.ID,
					Title:       "New connection request",
					Body:        fmt.Sprintf("%s wants to connect with you", requesterName),
					Metadata:    marshalConnectionMetadata(conn.ID, requesterID, recipientID),
				})
				if nErr != nil {
					return nil, fmt.Errorf("create connection_request notification: %w", nErr)
				}
				result.CreatedNotification = notif
			}
			break
		}

		existing, lockErr := lockConnectionPairForUpdate(ctx, tx, requesterID, recipientID)
		if lockErr != nil {
			if errors.Is(lockErr, pgx.ErrNoRows) {
				// Counterpart deleted/declined in the instant between conflict and lock; retry insert once.
				continue
			}
			return nil, lockErr
		}

		result.ConnectionID = existing.ID
		result.TargetUserID = recipientID

		if existing.Status == "accepted" {
			result.Status = model.ConnectionStatusConnected
			result.Idempotent = true
			break
		}

		if existing.Status == "pending" && existing.RequesterID == requesterID {
			result.Status = model.ConnectionStatusPendingSent
			result.Idempotent = true
			break
		}

		if existing.Status == "pending" && existing.RequesterID == recipientID {
			if err := acceptPendingConnectionInTx(ctx, tx, existing.ID); err != nil {
				return nil, err
			}
			result.Status = model.ConnectionStatusConnected
			result.AutoAccepted = true

			if r.notifWriter != nil {
				affected, mErr := r.notifWriter.MarkByReferenceReadInTx(
					ctx,
					tx,
					requesterID,
					notifModel.NotificationTypeConnectionRequest,
					existing.ID,
				)
				if mErr != nil {
					return nil, fmt.Errorf("mark inverse request notification read: %w", mErr)
				}
				if affected > 0 {
					syncUser := requesterID
					result.SyncRecipientID = &syncUser
					result.SyncReason = "connection_request_auto_accepted"
				}

				notif, nErr := r.notifWriter.CreateInTx(ctx, tx, notifModel.CreateNotificationParams{
					UserID:      recipientID,
					ActorID:     &requesterID,
					Type:        notifModel.NotificationTypeConnectionAccepted,
					ReferenceID: &existing.ID,
					Title:       "Connection accepted",
					Body:        fmt.Sprintf("%s accepted your connection request", requesterName),
					Metadata:    marshalConnectionMetadata(existing.ID, existing.RequesterID, existing.RecipientID),
				})
				if nErr != nil {
					return nil, fmt.Errorf("create auto-accept notification: %w", nErr)
				}
				result.CreatedNotification = notif
			}
			break
		}

		return nil, fmt.Errorf("unexpected connection state %q", existing.Status)
	}

	if err := populateConnectionCounts(ctx, tx, recipientID, requesterID, &result); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit send connection request: %w", err)
	}
	return &result, nil
}

func (r *pgxStudentProfileRepository) AcceptConnectionRequest(
	ctx context.Context,
	recipientID uuid.UUID,
	requesterID uuid.UUID,
) (*ConnectionMutationResult, error) {
	if recipientID == requesterID {
		return nil, ErrCannotConnectSelf
	}

	tx, err := r.db.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin accept connection tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	recipientName, err := verifyPairUsersAndGetActorName(ctx, tx, recipientID, requesterID)
	if err != nil {
		return nil, err
	}

	existing, err := lockConnectionPairForUpdate(ctx, tx, recipientID, requesterID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrConnectionRequestNotFound
		}
		return nil, err
	}

	result := ConnectionMutationResult{
		ConnectionID: existing.ID,
		TargetUserID: requesterID,
	}

	if existing.Status == "accepted" {
		result.Status = model.ConnectionStatusConnected
		result.Idempotent = true
	} else if existing.RequesterID == recipientID {
		return nil, ErrCannotAcceptOwnRequest
	} else {
		if err := acceptPendingConnectionInTx(ctx, tx, existing.ID); err != nil {
			return nil, err
		}
		result.Status = model.ConnectionStatusConnected

		if r.notifWriter != nil {
			affected, mErr := r.notifWriter.MarkByReferenceReadInTx(
				ctx,
				tx,
				recipientID,
				notifModel.NotificationTypeConnectionRequest,
				existing.ID,
			)
			if mErr != nil {
				return nil, fmt.Errorf("mark request notification read on accept: %w", mErr)
			}
			if affected > 0 {
				syncUser := recipientID
				result.SyncRecipientID = &syncUser
				result.SyncReason = "connection_request_accepted"
			}

			notif, nErr := r.notifWriter.CreateInTx(ctx, tx, notifModel.CreateNotificationParams{
				UserID:      requesterID,
				ActorID:     &recipientID,
				Type:        notifModel.NotificationTypeConnectionAccepted,
				ReferenceID: &existing.ID,
				Title:       "Connection accepted",
				Body:        fmt.Sprintf("%s accepted your connection request", recipientName),
				Metadata:    marshalConnectionMetadata(existing.ID, existing.RequesterID, existing.RecipientID),
			})
			if nErr != nil {
				return nil, fmt.Errorf("create connection_accepted notification: %w", nErr)
			}
			result.CreatedNotification = notif
		}
	}

	if err := populateConnectionCounts(ctx, tx, requesterID, recipientID, &result); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit accept connection request: %w", err)
	}
	return &result, nil
}

func (r *pgxStudentProfileRepository) DeclineConnectionRequest(
	ctx context.Context,
	recipientID uuid.UUID,
	requesterID uuid.UUID,
) (*ConnectionMutationResult, error) {
	if recipientID == requesterID {
		return nil, ErrCannotConnectSelf
	}

	tx, err := r.db.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin decline connection tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	existing, err := lockConnectionPairForUpdate(ctx, tx, recipientID, requesterID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrConnectionRequestNotFound
		}
		return nil, err
	}

	if existing.Status == "accepted" {
		return nil, ErrConnectionAlreadyAccepted
	}
	if existing.RequesterID == recipientID {
		return nil, ErrCannotDeclineOwnRequest
	}

	tag, err := tx.Exec(ctx, `
		DELETE FROM connections
		WHERE id = $1 AND requester_id = $2 AND recipient_id = $3 AND status = 'pending'
	`, existing.ID, requesterID, recipientID)
	if err != nil {
		return nil, fmt.Errorf("delete pending connection on decline: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrConnectionRequestNotFound
	}

	result := ConnectionMutationResult{
		ConnectionID: existing.ID,
		Status:       model.ConnectionStatusNone,
		TargetUserID: requesterID,
	}

	if r.notifWriter != nil {
		removedID, dErr := r.notifWriter.DeleteByReferenceInTx(
			ctx,
			tx,
			recipientID,
			notifModel.NotificationTypeConnectionRequest,
			existing.ID,
		)
		if dErr != nil {
			return nil, fmt.Errorf("delete declined request notification: %w", dErr)
		}
		if removedID != nil {
			syncUser := recipientID
			result.SyncRecipientID = &syncUser
			result.SyncReason = "connection_request_declined"
			result.RemovedNotifID = removedID
		}
	}

	if err := populateConnectionCounts(ctx, tx, requesterID, recipientID, &result); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit decline connection request: %w", err)
	}
	return &result, nil
}

func (r *pgxStudentProfileRepository) CancelConnectionRequest(
	ctx context.Context,
	requesterID uuid.UUID,
	recipientID uuid.UUID,
) (*ConnectionMutationResult, error) {
	if requesterID == recipientID {
		return nil, ErrCannotConnectSelf
	}

	tx, err := r.db.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin cancel connection tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	existing, err := lockConnectionPairForUpdate(ctx, tx, requesterID, recipientID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrConnectionRequestNotFound
		}
		return nil, err
	}

	if existing.Status == "accepted" {
		return nil, ErrConnectionAlreadyAccepted
	}
	if existing.RequesterID != requesterID {
		return nil, ErrConnectionRequestNotFound
	}

	tag, err := tx.Exec(ctx, `
		DELETE FROM connections
		WHERE id = $1 AND requester_id = $2 AND recipient_id = $3 AND status = 'pending'
	`, existing.ID, requesterID, recipientID)
	if err != nil {
		return nil, fmt.Errorf("delete pending connection on cancel: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrConnectionRequestNotFound
	}

	result := ConnectionMutationResult{
		ConnectionID: existing.ID,
		Status:       model.ConnectionStatusNone,
		TargetUserID: recipientID,
	}

	if r.notifWriter != nil {
		removedID, dErr := r.notifWriter.DeleteByReferenceInTx(
			ctx,
			tx,
			recipientID,
			notifModel.NotificationTypeConnectionRequest,
			existing.ID,
		)
		if dErr != nil {
			return nil, fmt.Errorf("delete canceled request notification: %w", dErr)
		}
		if removedID != nil {
			syncUser := recipientID
			result.SyncRecipientID = &syncUser
			result.SyncReason = "connection_request_canceled"
			result.RemovedNotifID = removedID
		}
	}

	if err := populateConnectionCounts(ctx, tx, recipientID, requesterID, &result); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit cancel connection request: %w", err)
	}
	return &result, nil
}

func (r *pgxStudentProfileRepository) RemoveConnection(
	ctx context.Context,
	userID uuid.UUID,
	targetUserID uuid.UUID,
) (*ConnectionMutationResult, error) {
	if userID == targetUserID {
		return nil, ErrCannotConnectSelf
	}

	tx, err := r.db.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin remove connection tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	existing, err := lockConnectionPairForUpdate(ctx, tx, userID, targetUserID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrConnectionNotFound
		}
		return nil, err
	}
	if existing.Status != "accepted" {
		return nil, ErrConnectionNotFound
	}

	tag, err := tx.Exec(ctx, `
		DELETE FROM connections
		WHERE id = $1 AND status = 'accepted'
	`, existing.ID)
	if err != nil {
		return nil, fmt.Errorf("delete accepted connection: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrConnectionNotFound
	}

	result := ConnectionMutationResult{
		ConnectionID: existing.ID,
		Status:       model.ConnectionStatusNone,
		TargetUserID: targetUserID,
	}

	if err := populateConnectionCounts(ctx, tx, targetUserID, userID, &result); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit remove connection: %w", err)
	}
	return &result, nil
}

func (r *pgxStudentProfileRepository) ListConnections(
	ctx context.Context,
	userID uuid.UUID,
	limit, offset int,
) ([]dto.ConnectionUserItem, int64, error) {
	totalCount, err := r.GetConnectionsCount(ctx, userID)
	if err != nil {
		return nil, 0, err
	}

	rows, err := r.db.Query(ctx, `
		SELECT
			c.id,
			u.id,
			u.username,
			u.full_name,
			u.avatar_key,
			u.bio,
			u.is_verified,
			sp.institution_name,
			sp.department_name,
			sp.study_level,
			sp.academic_year,
			c.status,
			c.created_at,
			c.accepted_at
		FROM connections c
		JOIN users u
		  ON u.id = CASE WHEN c.requester_id = $1 THEN c.recipient_id ELSE c.requester_id END
		LEFT JOIN student_profiles sp ON sp.user_id = u.id
		WHERE c.status = 'accepted'
		  AND (c.requester_id = $1 OR c.recipient_id = $1)
		  AND u.account_status NOT IN ('suspended', 'banned', 'deactivated')
		ORDER BY COALESCE(c.accepted_at, c.created_at) DESC, c.id DESC
		LIMIT $2 OFFSET $3
	`, userID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("list connections: %w", err)
	}
	defer rows.Close()

	items := make([]dto.ConnectionUserItem, 0)
	for rows.Next() {
		item, scanErr := scanConnectionUserItem(rows, "connected")
		if scanErr != nil {
			return nil, 0, scanErr
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate connections: %w", err)
	}
	return items, totalCount, nil
}

func (r *pgxStudentProfileRepository) ListConnectionRequests(
	ctx context.Context,
	userID uuid.UUID,
	direction string,
	limit, offset int,
) ([]dto.ConnectionUserItem, int64, error) {
	var countQuery, listQuery string
	switch direction {
	case "incoming", "":
		direction = "incoming"
		countQuery = `
			SELECT COUNT(*)
			FROM connections c
			JOIN users u ON u.id = c.requester_id
			WHERE c.recipient_id = $1 AND c.status = 'pending' AND u.account_status NOT IN ('suspended', 'banned', 'deactivated')
		`
		listQuery = `
			SELECT
				c.id,
				u.id,
				u.username,
				u.full_name,
				u.avatar_key,
				u.bio,
				u.is_verified,
				sp.institution_name,
				sp.department_name,
				sp.study_level,
				sp.academic_year,
				c.status,
				c.created_at,
				c.accepted_at
			FROM connections c
			JOIN users u ON u.id = c.requester_id
			LEFT JOIN student_profiles sp ON sp.user_id = u.id
			WHERE c.recipient_id = $1 AND c.status = 'pending' AND u.account_status NOT IN ('suspended', 'banned', 'deactivated')
			ORDER BY c.created_at DESC, c.id DESC
			LIMIT $2 OFFSET $3
		`
	case "outgoing":
		countQuery = `
			SELECT COUNT(*)
			FROM connections c
			JOIN users u ON u.id = c.recipient_id
			WHERE c.requester_id = $1 AND c.status = 'pending' AND u.account_status NOT IN ('suspended', 'banned', 'deactivated')
		`
		listQuery = `
			SELECT
				c.id,
				u.id,
				u.username,
				u.full_name,
				u.avatar_key,
				u.bio,
				u.is_verified,
				sp.institution_name,
				sp.department_name,
				sp.study_level,
				sp.academic_year,
				c.status,
				c.created_at,
				c.accepted_at
			FROM connections c
			JOIN users u ON u.id = c.recipient_id
			LEFT JOIN student_profiles sp ON sp.user_id = u.id
			WHERE c.requester_id = $1 AND c.status = 'pending' AND u.account_status NOT IN ('suspended', 'banned', 'deactivated')
			ORDER BY c.created_at DESC, c.id DESC
			LIMIT $2 OFFSET $3
		`
	default:
		return nil, 0, ErrInvalidConnectionDirection
	}

	var totalCount int64
	if err := r.db.QueryRow(ctx, countQuery, userID).Scan(&totalCount); err != nil {
		return nil, 0, fmt.Errorf("count connection requests (%s): %w", direction, err)
	}

	rows, err := r.db.Query(ctx, listQuery, userID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("list connection requests (%s): %w", direction, err)
	}
	defer rows.Close()

	items := make([]dto.ConnectionUserItem, 0)
	for rows.Next() {
		item, scanErr := scanConnectionUserItem(rows, direction)
		if scanErr != nil {
			return nil, 0, scanErr
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate connection requests (%s): %w", direction, err)
	}
	return items, totalCount, nil
}

func scanConnectionUserItem(rows pgx.Rows, direction string) (dto.ConnectionUserItem, error) {
	var item dto.ConnectionUserItem
	item.Direction = direction
	err := rows.Scan(
		&item.ConnectionID,
		&item.UserID,
		&item.Username,
		&item.FullName,
		&item.AvatarKey,
		&item.Bio,
		&item.IsVerified,
		&item.InstitutionName,
		&item.DepartmentName,
		&item.StudyLevel,
		&item.AcademicYear,
		&item.Status,
		&item.CreatedAt,
		&item.AcceptedAt,
	)
	if err != nil {
		return dto.ConnectionUserItem{}, fmt.Errorf("scan connection user item: %w", err)
	}
	return item, nil
}

func verifyPairUsersAndGetActorName(ctx context.Context, tx pgx.Tx, actorID, targetID uuid.UUID) (string, error) {
	rows, err := tx.Query(ctx, `
		SELECT id, COALESCE(NULLIF(BTRIM(full_name), ''), NULLIF(BTRIM(username), ''), 'A student')
		FROM users
		WHERE id IN ($1, $2)
		  AND account_status NOT IN ('suspended', 'banned', 'deactivated')
	`, actorID, targetID)
	if err != nil {
		return "", fmt.Errorf("lookup connection users: %w", err)
	}
	defer rows.Close()

	names := make(map[uuid.UUID]string, 2)
	for rows.Next() {
		var id uuid.UUID
		var displayName string
		if err := rows.Scan(&id, &displayName); err != nil {
			return "", fmt.Errorf("scan connection user: %w", err)
		}
		names[id] = displayName
	}
	if err := rows.Err(); err != nil {
		return "", fmt.Errorf("iterate connection users: %w", err)
	}

	actorName, actorOK := names[actorID]
	_, targetOK := names[targetID]
	if !actorOK || !targetOK {
		return "", ErrUserNotFound
	}
	return actorName, nil
}

func insertPendingConnection(ctx context.Context, tx pgx.Tx, requesterID, recipientID uuid.UUID) (connectionRow, bool, error) {
	var row connectionRow
	err := tx.QueryRow(ctx, `
		INSERT INTO connections (requester_id, recipient_id, status)
		VALUES ($1, $2, 'pending')
		ON CONFLICT (LEAST(requester_id, recipient_id), GREATEST(requester_id, recipient_id)) DO NOTHING
		RETURNING id, requester_id, recipient_id, status, created_at, updated_at, accepted_at
	`, requesterID, recipientID).Scan(
		&row.ID,
		&row.RequesterID,
		&row.RecipientID,
		&row.Status,
		&row.CreatedAt,
		&row.UpdatedAt,
		&row.AcceptedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return connectionRow{}, false, nil
		}
		return connectionRow{}, false, fmt.Errorf("insert pending connection: %w", err)
	}
	return row, true, nil
}

func lockConnectionPairForUpdate(ctx context.Context, tx pgx.Tx, userA, userB uuid.UUID) (connectionRow, error) {
	var row connectionRow
	err := tx.QueryRow(ctx, `
		SELECT id, requester_id, recipient_id, status, created_at, updated_at, accepted_at
		FROM connections
		WHERE LEAST(requester_id, recipient_id) = LEAST($1::uuid, $2::uuid)
		  AND GREATEST(requester_id, recipient_id) = GREATEST($1::uuid, $2::uuid)
		FOR UPDATE
	`, userA, userB).Scan(
		&row.ID,
		&row.RequesterID,
		&row.RecipientID,
		&row.Status,
		&row.CreatedAt,
		&row.UpdatedAt,
		&row.AcceptedAt,
	)
	if err != nil {
		return connectionRow{}, err
	}
	return row, nil
}

func acceptPendingConnectionInTx(ctx context.Context, tx pgx.Tx, connectionID uuid.UUID) error {
	tag, err := tx.Exec(ctx, `
		UPDATE connections
		SET status = 'accepted', accepted_at = COALESCE(accepted_at, NOW())
		WHERE id = $1 AND status = 'pending'
	`, connectionID)
	if err != nil {
		return fmt.Errorf("accept pending connection: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrConnectionRequestNotFound
	}
	return nil
}

func countAcceptedConnectionsDB(ctx context.Context, db notifRepo.DBTX, userID uuid.UUID) (int64, error) {
	var count int64
	err := db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM connections c
		JOIN users u
		  ON u.id = CASE WHEN c.requester_id = $1 THEN c.recipient_id ELSE c.requester_id END
		WHERE c.status = 'accepted'
		  AND (c.requester_id = $1 OR c.recipient_id = $1)
		  AND u.account_status NOT IN ('suspended', 'banned', 'deactivated')
	`, userID).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("count accepted connections: %w", err)
	}
	return count, nil
}

func populateConnectionCounts(
	ctx context.Context,
	tx pgx.Tx,
	targetUserID uuid.UUID,
	actorUserID uuid.UUID,
	result *ConnectionMutationResult,
) error {
	targetCnt, err := countAcceptedConnectionsDB(ctx, tx, targetUserID)
	if err != nil {
		return err
	}
	actorCnt, err := countAcceptedConnectionsDB(ctx, tx, actorUserID)
	if err != nil {
		return err
	}
	result.TargetConnectionsCnt = targetCnt
	result.ActorConnectionsCnt = actorCnt
	return nil
}

func marshalConnectionMetadata(connID, requesterID, recipientID uuid.UUID) json.RawMessage {
	raw, _ := json.Marshal(map[string]string{
		"connection_id": connID.String(),
		"requester_id":  requesterID.String(),
		"recipient_id":  recipientID.String(),
	})
	return raw
}
