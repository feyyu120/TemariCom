package repository

import (
	"context"
	"errors"
	"fmt"
	"net/netip"
	"strings"

	"TemariCom/internal/modules/auth/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrDuplicateEmail        = errors.New("email is already registered")
	ErrDuplicateGoogleID     = errors.New("google account is already registered")
	ErrDuplicateUsername     = errors.New("username is already taken")
	ErrDuplicatePhone        = errors.New("phone number is already registered")
	ErrGoogleAccountMismatch = errors.New("account is already linked to a different google account")
	ErrUserNotFound          = errors.New("user not found")
	ErrRoleNotFound          = errors.New("role not found")
)

type UserRepository interface {
	CreateWithRole(ctx context.Context, user *model.User, roleName string) (*model.User, error)
	GetByID(ctx context.Context, id uuid.UUID) (*model.User, error)
	GetByEmail(ctx context.Context, email string) (*model.User, error)
	GetByGoogleID(ctx context.Context, googleID string) (*model.User, error)
	GetUserRoles(ctx context.Context, userID uuid.UUID) ([]string, error)
	UpdateLastLogin(ctx context.Context, userID uuid.UUID, ip *netip.Addr) error
	LinkGoogleID(ctx context.Context, userID uuid.UUID, googleID string) error
	SetAvatarKeyIfEmpty(ctx context.Context, userID uuid.UUID, avatarKey string) (bool, error)
}

type pgxUserRepository struct {
	db *pgxpool.Pool
}

func NewUserRepository(db *pgxpool.Pool) UserRepository {
	return &pgxUserRepository{db: db}
}

// CreateWithRole inserts a user and assigns a system role in a single atomic query.
func (r *pgxUserRepository) CreateWithRole(ctx context.Context, user *model.User, roleName string) (*model.User, error) {
	cteQuery := `
		WITH new_user AS (
			INSERT INTO users (
				google_id,
				email,
				username,
				phone,
				full_name,
				is_verified,
				account_status
			) VALUES (
				$1, $2, $3, $4, $5, $6, $7
			)
			RETURNING 
				id, google_id, email, username, phone, full_name, avatar_key, bio, is_verified, account_status, 
				last_login_at, last_login_ip, created_at, updated_at
		),
		assigned_role AS (
			INSERT INTO user_roles (user_id, role_id)
			SELECT new_user.id, roles.id
			FROM new_user, roles
			WHERE roles.name = $8
		)
		SELECT 
			id, google_id, email, username, phone, full_name, avatar_key, bio, is_verified, account_status, 
			last_login_at, last_login_ip, created_at, updated_at
		FROM new_user
	`

	var created model.User
	err := r.db.QueryRow(
		ctx,
		cteQuery,
		user.GoogleID,
		user.Email,
		user.Username,
		user.Phone,
		user.FullName,
		user.IsVerified,
		user.AccountStatus,
		roleName,
	).Scan(
		&created.ID,
		&created.GoogleID,
		&created.Email,
		&created.Username,
		&created.Phone,
		&created.FullName,
		&created.AvatarKey,
		&created.Bio,
		&created.IsVerified,
		&created.AccountStatus,
		&created.LastLoginAt,
		&created.LastLoginIP,
		&created.CreatedAt,
		&created.UpdatedAt,
	)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			switch pgErr.ConstraintName {
			case "users_google_id_key":
				return nil, ErrDuplicateGoogleID
			case "users_email_key":
				return nil, ErrDuplicateEmail
			case "users_username_key":
				return nil, ErrDuplicateUsername
			case "users_phone_key":
				return nil, ErrDuplicatePhone
			default:
				if strings.Contains(pgErr.ConstraintName, "google_id") {
					return nil, ErrDuplicateGoogleID
				}
				if strings.Contains(pgErr.ConstraintName, "email") {
					return nil, ErrDuplicateEmail
				}
			}
		}
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("%w: '%s'", ErrRoleNotFound, roleName)
		}
		return nil, fmt.Errorf("failed to create user with role: %w", err)
	}

	return &created, nil
}

// GetByID retrieves a user by their UUID primary key.
func (r *pgxUserRepository) GetByID(ctx context.Context, id uuid.UUID) (*model.User, error) {
	query := `
		SELECT 
			id, google_id, email, username, phone, full_name, avatar_key, bio, is_verified, account_status, 
			last_login_at, last_login_ip, created_at, updated_at
		FROM users
		WHERE id = $1
	`

	var user model.User
	err := r.db.QueryRow(ctx, query, id).Scan(
		&user.ID,
		&user.GoogleID,
		&user.Email,
		&user.Username,
		&user.Phone,
		&user.FullName,
		&user.AvatarKey,
		&user.Bio,
		&user.IsVerified,
		&user.AccountStatus,
		&user.LastLoginAt,
		&user.LastLoginIP,
		&user.CreatedAt,
		&user.UpdatedAt,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("failed to get user by id: %w", err)
	}

	return &user, nil
}

// GetByGoogleID retrieves a user by their Google Subject ID.
func (r *pgxUserRepository) GetByGoogleID(ctx context.Context, googleID string) (*model.User, error) {
	query := `
		SELECT 
			id, google_id, email, username, phone, full_name, avatar_key, bio, is_verified, account_status, 
			last_login_at, last_login_ip, created_at, updated_at
		FROM users
		WHERE google_id = $1
	`

	var user model.User
	err := r.db.QueryRow(ctx, query, strings.TrimSpace(googleID)).Scan(
		&user.ID,
		&user.GoogleID,
		&user.Email,
		&user.Username,
		&user.Phone,
		&user.FullName,
		&user.AvatarKey,
		&user.Bio,
		&user.IsVerified,
		&user.AccountStatus,
		&user.LastLoginAt,
		&user.LastLoginIP,
		&user.CreatedAt,
		&user.UpdatedAt,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("failed to get user by google id: %w", err)
	}

	return &user, nil
}

// GetByEmail retrieves a user by their normalized lowercase email address.
func (r *pgxUserRepository) GetByEmail(ctx context.Context, email string) (*model.User, error) {
	query := `
		SELECT 
			id, google_id, email, username, phone, full_name, avatar_key, bio, is_verified, account_status, 
			last_login_at, last_login_ip, created_at, updated_at
		FROM users
		WHERE email = $1
	`

	var user model.User
	err := r.db.QueryRow(ctx, query, strings.ToLower(strings.TrimSpace(email))).Scan(
		&user.ID,
		&user.GoogleID,
		&user.Email,
		&user.Username,
		&user.Phone,
		&user.FullName,
		&user.AvatarKey,
		&user.Bio,
		&user.IsVerified,
		&user.AccountStatus,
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

// LinkGoogleID updates an existing user account by linking their verified Google Subject ID.
// Fails with ErrGoogleAccountMismatch if the user is already linked to a different Google ID,
// or ErrDuplicateGoogleID if the Google ID already belongs to another user.
func (r *pgxUserRepository) LinkGoogleID(ctx context.Context, userID uuid.UUID, googleID string) error {
	cleanGoogleID := strings.TrimSpace(googleID)
	query := `
		UPDATE users
		SET google_id = $1,
		    updated_at = NOW()
		WHERE id = $2 AND (google_id IS NULL OR google_id = '' OR google_id = $1)
	`
	cmdTag, err := r.db.Exec(ctx, query, cleanGoogleID, userID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return ErrDuplicateGoogleID
		}
		return fmt.Errorf("failed to link google id: %w", err)
	}
	if cmdTag.RowsAffected() == 0 {
		return ErrGoogleAccountMismatch
	}
	return nil
}

// SetAvatarKeyIfEmpty atomically persists avatar_key only if the user currently has no avatar set.
func (r *pgxUserRepository) SetAvatarKeyIfEmpty(ctx context.Context, userID uuid.UUID, avatarKey string) (bool, error) {
	query := `
		UPDATE users
		SET avatar_key = $1,
		    updated_at = NOW()
		WHERE id = $2 AND (avatar_key IS NULL OR avatar_key = '')
	`
	cmdTag, err := r.db.Exec(ctx, query, strings.TrimSpace(avatarKey), userID)
	if err != nil {
		return false, fmt.Errorf("failed to set initial avatar key: %w", err)
	}
	return cmdTag.RowsAffected() > 0, nil
}

// GetUserRoles retrieves all assigned role names for a user.
func (r *pgxUserRepository) GetUserRoles(ctx context.Context, userID uuid.UUID) ([]string, error) {
	query := `
		SELECT r.name 
		FROM roles r
		JOIN user_roles ur ON ur.role_id = r.id
		WHERE ur.user_id = $1
		ORDER BY r.name ASC
	`

	rows, err := r.db.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get user roles: %w", err)
	}
	defer rows.Close()

	var roles []string
	for rows.Next() {
		var roleName string
		if err := rows.Scan(&roleName); err != nil {
			return nil, fmt.Errorf("failed to scan role name: %w", err)
		}
		roles = append(roles, roleName)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error reading user roles: %w", err)
	}

	return roles, nil
}

// UpdateLastLogin records the timestamp and IP address using *netip.Addr.
func (r *pgxUserRepository) UpdateLastLogin(ctx context.Context, userID uuid.UUID, ip *netip.Addr) error {
	query := `
		UPDATE users
		SET last_login_at = NOW(),
		    last_login_ip = $1,
		    updated_at = NOW()
		WHERE id = $2
	`

	_, err := r.db.Exec(ctx, query, ip, userID)
	if err != nil {
		return fmt.Errorf("failed to update last login: %w", err)
	}

	return nil
}
