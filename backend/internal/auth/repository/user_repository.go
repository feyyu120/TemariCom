package repository

import (
	"context"
	"errors"
	"fmt"

	"TemariCom/internal/auth/model"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrDuplicateEmail    = errors.New("email is already registered")
	ErrDuplicateUsername = errors.New("username is already taken")
	ErrDuplicatePhone    = errors.New("phone number is already registered")
	ErrUserNotFound      = errors.New("user not found")
)

type UserRepository interface {
	Create(ctx context.Context, user *model.User) (*model.User, error)
	GetByEmail(ctx context.Context, email string) (*model.User, error)
	GetByUsername(ctx context.Context, username string) (*model.User, error)
}

type pgxUserRepository struct {
	db *pgxpool.Pool
}

func NewUserRepository(db *pgxpool.Pool) UserRepository {
	return &pgxUserRepository{db: db}
}

// Create inserts a new user record into PostgreSQL and returns the created record.
func (r *pgxUserRepository) Create(ctx context.Context, user *model.User) (*model.User, error) {
	query := `
		INSERT INTO users (
			email,
			username,
			phone,
			password_hash,
			account_status,
			email_verified
		) VALUES (
			$1, $2, $3, $4, $5, $6
		)
		RETURNING 
			id, email, username, phone, account_status, email_verified, 
			last_login_at, last_login_ip, created_at, updated_at
	`

	var created model.User
	err := r.db.QueryRow(
		ctx,
		query,
		user.Email,
		user.Username,
		user.Phone,
		user.PasswordHash,
		user.AccountStatus,
		user.EmailVerified,
	).Scan(
		&created.ID,
		&created.Email,
		&created.Username,
		&created.Phone,
		&created.AccountStatus,
		&created.EmailVerified,
		&created.LastLoginAt,
		&created.LastLoginIP,
		&created.CreatedAt,
		&created.UpdatedAt,
	)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			switch pgErr.ConstraintName {
			case "users_email_key":
				return nil, ErrDuplicateEmail
			case "users_username_key":
				return nil, ErrDuplicateUsername
			case "users_phone_key":
				return nil, ErrDuplicatePhone
			}
		}
		return nil, fmt.Errorf("failed to create user: %w", err)
	}

	return &created, nil
}

// GetByEmail retrieves a user by their email address.
func (r *pgxUserRepository) GetByEmail(ctx context.Context, email string) (*model.User, error) {
	query := `
		SELECT 
			id, email, username, phone, password_hash, account_status, 
			email_verified, last_login_at, last_login_ip, created_at, updated_at
		FROM users
		WHERE LOWER(email) = LOWER($1)
	`

	var user model.User
	err := r.db.QueryRow(ctx, query, email).Scan(
		&user.ID,
		&user.Email,
		&user.Username,
		&user.Phone,
		&user.PasswordHash,
		&user.AccountStatus,
		&user.EmailVerified,
		&user.LastLoginAt,
		&user.LastLoginIP,
		&user.CreatedAt,
		&user.UpdatedAt,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("failed to get user by email: %w", err)
	}

	return &user, nil
}

// GetByUsername retrieves a user by their username.
func (r *pgxUserRepository) GetByUsername(ctx context.Context, username string) (*model.User, error) {
	query := `
		SELECT 
			id, email, username, phone, password_hash, account_status, 
			email_verified, last_login_at, last_login_ip, created_at, updated_at
		FROM users
		WHERE LOWER(username) = LOWER($1)
	`

	var user model.User
	err := r.db.QueryRow(ctx, query, username).Scan(
		&user.ID,
		&user.Email,
		&user.Username,
		&user.Phone,
		&user.PasswordHash,
		&user.AccountStatus,
		&user.EmailVerified,
		&user.LastLoginAt,
		&user.LastLoginIP,
		&user.CreatedAt,
		&user.UpdatedAt,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("failed to get user by username: %w", err)
	}

	return &user, nil
}
