package repository

import (
	"context"
	"errors"

	"TemariCom/internal/modules/feedback/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// FeedbackRepository defines PostgreSQL persistence operations for app feedback.
type FeedbackRepository interface {
	Create(ctx context.Context, userID *uuid.UUID, text string) (*model.Feedback, error)
}

type postgresFeedbackRepository struct {
	db *pgxpool.Pool
}

// NewFeedbackRepository constructs a PostgreSQL-backed FeedbackRepository.
func NewFeedbackRepository(db *pgxpool.Pool) FeedbackRepository {
	return &postgresFeedbackRepository{db: db}
}

// Create inserts a new app feedback row and returns the persisted record.
func (r *postgresFeedbackRepository) Create(ctx context.Context, userID *uuid.UUID, text string) (*model.Feedback, error) {
	if r.db == nil {
		return nil, errors.New("database pool is not initialized")
	}

	const query = `
		INSERT INTO app_feedback (user_id, text)
		VALUES ($1, $2)
		RETURNING id, user_id, text, created_at
	`

	created := &model.Feedback{}
	err := r.db.QueryRow(ctx, query, userID, text).Scan(
		&created.ID,
		&created.UserID,
		&created.Text,
		&created.CreatedAt,
	)
	if err != nil {
		return nil, err
	}

	return created, nil
}
