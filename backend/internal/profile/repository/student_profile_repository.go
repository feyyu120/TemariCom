package repository

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"TemariCom/internal/profile/dto"
	"TemariCom/internal/profile/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrUserNotFound      = errors.New("user does not exist")
	ErrInvalidStudyLevel = errors.New("invalid study level")
	ErrDuplicateUsername = errors.New("username is already taken")
	ErrDuplicatePhone    = errors.New("phone number is already registered")
)

type StudentProfileRepository interface {
	GetFullProfile(ctx context.Context, userID uuid.UUID) (*model.FullStudentProfileResponse, error)
	UpsertPartialProfile(ctx context.Context, userID uuid.UUID, req *dto.UpdateProfileRequest) (*model.FullStudentProfileResponse, error)
	ListByInstitution(ctx context.Context, institutionID uuid.UUID, departmentID *uuid.UUID, studyLevel *string, limit, offset int) ([]model.FullStudentProfileResponse, error)
	Delete(ctx context.Context, userID uuid.UUID) error
	DeleteAccount(ctx context.Context, userID uuid.UUID) error
	ToggleFollow(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, int64, error)
	IsFollowing(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, error)
	GetFollowersCount(ctx context.Context, userID uuid.UUID) (int64, error)
	GetConnectionStatus(ctx context.Context, viewerID, targetUserID uuid.UUID) (model.ConnectionStatus, error)
	GetConnectionsCount(ctx context.Context, userID uuid.UUID) (int64, error)
	GetPendingConnectionRequestsCount(ctx context.Context, userID uuid.UUID) (int64, error)
	SendConnectionRequest(ctx context.Context, requesterID, recipientID uuid.UUID) (*ConnectionMutationResult, error)
	AcceptConnectionRequest(ctx context.Context, recipientID, requesterID uuid.UUID) (*ConnectionMutationResult, error)
	DeclineConnectionRequest(ctx context.Context, recipientID, requesterID uuid.UUID) (*ConnectionMutationResult, error)
	CancelConnectionRequest(ctx context.Context, requesterID, recipientID uuid.UUID) (*ConnectionMutationResult, error)
	RemoveConnection(ctx context.Context, userID, targetUserID uuid.UUID) (*ConnectionMutationResult, error)
	ListConnections(ctx context.Context, userID uuid.UUID, limit, offset int) ([]dto.ConnectionUserItem, int64, error)
	ListConnectionRequests(ctx context.Context, userID uuid.UUID, direction string, limit, offset int) ([]dto.ConnectionUserItem, int64, error)
}

type pgxStudentProfileRepository struct {
	db          *pgxpool.Pool
	notifWriter NotificationTxWriter
}

func NewStudentProfileRepository(db *pgxpool.Pool) StudentProfileRepository {
	return NewStudentProfileRepositoryWithNotifications(db, nil)
}

func NewStudentProfileRepositoryWithNotifications(db *pgxpool.Pool, notifWriter NotificationTxWriter) StudentProfileRepository {
	// Auto-ensure institution_name and department_name columns exist in student_profiles
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_, _ = db.Exec(ctx, `
			ALTER TABLE student_profiles 
			ADD COLUMN IF NOT EXISTS institution_name VARCHAR(200),
			ADD COLUMN IF NOT EXISTS department_name VARCHAR(200);
		`)
	}()
	return &pgxStudentProfileRepository{
		db:          db,
		notifWriter: notifWriter,
	}
}

// ----------------------------------------------------------------------------
// 1. GET FULL PROFILE (Single-Hop PK Join)
// ----------------------------------------------------------------------------
func (r *pgxStudentProfileRepository) GetFullProfile(ctx context.Context, userID uuid.UUID) (*model.FullStudentProfileResponse, error) {
	query := `
		SELECT 
			u.id,
			u.username,
			u.email,
			u.phone,
			u.full_name,
			u.avatar_key,
			u.bio,
			u.is_verified,
			sp.study_level,
			sp.academic_year,
			sp.institution_id,
			sp.department_id,
			sp.portfolio_url,
			sp.created_at,
			sp.updated_at,
			sp.institution_name,
			sp.department_name
		FROM users u
		LEFT JOIN student_profiles sp ON sp.user_id = u.id
		WHERE u.id = $1;
	`

	var (
		res             model.FullStudentProfileResponse
		studyLevel      *model.StudyLevel
		academicYear    *int
		institutionID   *uuid.UUID
		departmentID    *uuid.UUID
		portfolioURL    *string
		profileCreated  *timeNilCheck
		profileUpdated  *timeNilCheck
		institutionName *string
		departmentName  *string
	)

	err := r.db.QueryRow(ctx, query, userID).Scan(
		&res.User.ID,
		&res.User.Username,
		&res.User.Email,
		&res.User.Phone,
		&res.User.FullName,
		&res.User.AvatarKey,
		&res.User.Bio,
		&res.User.IsVerified,
		&studyLevel,
		&academicYear,
		&institutionID,
		&departmentID,
		&portfolioURL,
		&profileCreated,
		&profileUpdated,
		&institutionName,
		&departmentName,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("failed to get full profile: %w", err)
	}

	if profileCreated != nil {
		res.StudentProfile = &model.StudentProfile{
			UserID:          res.User.ID,
			StudyLevel:      studyLevel,
			AcademicYear:    academicYear,
			InstitutionID:   institutionID,
			InstitutionName: institutionName,
			DepartmentID:    departmentID,
			DepartmentName:  departmentName,
			PortfolioURL:    portfolioURL,
			CreatedAt:       profileCreated.Time,
			UpdatedAt:       profileUpdated.Time,
		}
	}

	res.SocialCounts = r.getSocialCounts(ctx, userID)
	return &res, nil
}

// ----------------------------------------------------------------------------
// 2. ATOMIC UPSERT PARTIAL PROFILE (CTE: Single Round-Trip)
// ----------------------------------------------------------------------------
func (r *pgxStudentProfileRepository) UpsertPartialProfile(
	ctx context.Context,
	userID uuid.UUID,
	req *dto.UpdateProfileRequest,
) (*model.FullStudentProfileResponse, error) {
	// 1. If institution or department name is provided, sync to institutions & departments tables
	if req.InstitutionName != nil && strings.TrimSpace(*req.InstitutionName) != "" {
		instName := strings.TrimSpace(*req.InstitutionName)
		slug := strings.ToLower(regexp.MustCompile(`[^a-z0-9]+`).ReplaceAllString(instName, "-"))
		slug = strings.Trim(slug, "-")
		if slug == "" {
			slug = "institution"
		}

		var instID int64
		err := r.db.QueryRow(ctx, `
			INSERT INTO institutions (name, slug, city, country_code, institution_type, is_active)
			VALUES ($1, $2, 'Addis Ababa', 'ET', 'university', true)
			ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
			RETURNING id
		`, instName, slug).Scan(&instID)
		if err == nil && req.DepartmentName != nil && strings.TrimSpace(*req.DepartmentName) != "" {
			deptName := strings.TrimSpace(*req.DepartmentName)
			_, _ = r.db.Exec(ctx, `
				INSERT INTO departments (institution_id, name, is_active)
				VALUES ($1, $2, true)
				ON CONFLICT (institution_id, name) DO NOTHING
			`, instID, deptName)
		}
	}

	query := `
		WITH updated_user AS (
			UPDATE users
			SET
				username   = COALESCE($2, username),
				phone      = COALESCE($3, phone),
				full_name  = COALESCE($4, full_name),
				avatar_key = COALESCE($5, avatar_key),
				bio        = COALESCE($6, bio)
			WHERE id = $1
			RETURNING id, username, email, phone, full_name, avatar_key, bio, is_verified
		),
		upserted_profile AS (
			INSERT INTO student_profiles (
				user_id,
				study_level,
				academic_year,
				institution_id,
				department_id,
				portfolio_url,
				institution_name,
				department_name
			) VALUES (
				$1,
				$7,
				$8,
				$9,
				$10,
				$11,
				$12,
				$13
			)
			ON CONFLICT (user_id) DO UPDATE SET
				study_level      = COALESCE(EXCLUDED.study_level, student_profiles.study_level),
				academic_year    = COALESCE(EXCLUDED.academic_year, student_profiles.academic_year),
				institution_id   = COALESCE(EXCLUDED.institution_id, student_profiles.institution_id),
				department_id    = COALESCE(EXCLUDED.department_id, student_profiles.department_id),
				portfolio_url    = COALESCE(EXCLUDED.portfolio_url, student_profiles.portfolio_url),
				institution_name = COALESCE(EXCLUDED.institution_name, student_profiles.institution_name),
				department_name  = COALESCE(EXCLUDED.department_name, student_profiles.department_name)
			RETURNING user_id, study_level, academic_year, institution_id, department_id, portfolio_url, created_at, updated_at, institution_name, department_name
		)
		SELECT 
			u.id, u.username, u.email, u.phone, u.full_name, u.avatar_key, u.bio, u.is_verified,
			p.study_level, p.academic_year, p.institution_id, p.department_id, p.portfolio_url, p.created_at, p.updated_at,
			p.institution_name, p.department_name
		FROM updated_user u
		CROSS JOIN upserted_profile p;
	`

	var (
		res model.FullStudentProfileResponse
		sp  model.StudentProfile
	)

	err := r.db.QueryRow(
		ctx,
		query,
		userID,
		req.Username,
		req.Phone,
		req.FullName,
		req.AvatarKey,
		req.Bio,
		req.StudyLevel,
		req.AcademicYear,
		req.InstitutionID,
		req.DepartmentID,
		req.PortfolioURL,
		req.InstitutionName,
		req.DepartmentName,
	).Scan(
		&res.User.ID,
		&res.User.Username,
		&res.User.Email,
		&res.User.Phone,
		&res.User.FullName,
		&res.User.AvatarKey,
		&res.User.Bio,
		&res.User.IsVerified,
		&sp.StudyLevel,
		&sp.AcademicYear,
		&sp.InstitutionID,
		&sp.DepartmentID,
		&sp.PortfolioURL,
		&sp.CreatedAt,
		&sp.UpdatedAt,
		&sp.InstitutionName,
		&sp.DepartmentName,
	)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) {
			if pgErr.Code == "23505" {
				switch pgErr.ConstraintName {
				case "users_username_key":
					return nil, ErrDuplicateUsername
				case "users_phone_key":
					return nil, ErrDuplicatePhone
				}
			}
			switch pgErr.Code {
			case "23503":
				return nil, fmt.Errorf("%w: invalid foreign key constraint (%s)", ErrInvalidStudyLevel, pgErr.Detail)
			case "23514":
				return nil, fmt.Errorf("%w: check constraint violation (%s)", ErrInvalidStudyLevel, pgErr.ConstraintName)
			}
		}
		return nil, fmt.Errorf("failed to upsert student profile: %w", err)
	}

	sp.UserID = res.User.ID
	res.StudentProfile = &sp
	res.SocialCounts = r.getSocialCounts(ctx, userID)
	return &res, nil
}

// ----------------------------------------------------------------------------
// 3. CAMPUS FEED DISCOVERY (Institution Partitioned)
// ----------------------------------------------------------------------------
func (r *pgxStudentProfileRepository) ListByInstitution(
	ctx context.Context,
	institutionID uuid.UUID,
	departmentID *uuid.UUID,
	studyLevel *string,
	limit, offset int,
) ([]model.FullStudentProfileResponse, error) {
	query := `
		SELECT 
			u.id, u.username, u.email, u.phone, u.full_name, u.avatar_key, u.bio, u.is_verified,
			sp.study_level, sp.academic_year, sp.institution_id, sp.department_id, sp.portfolio_url, sp.created_at, sp.updated_at,
			sp.institution_name, sp.department_name
		FROM student_profiles sp
		INNER JOIN users u ON u.id = sp.user_id
		WHERE sp.institution_id = $1
		  AND ($2::uuid IS NULL OR sp.department_id = $2)
		  AND ($3::varchar IS NULL OR sp.study_level = $3)
		ORDER BY sp.created_at DESC
		LIMIT $4 OFFSET $5;
	`

	rows, err := r.db.Query(ctx, query, institutionID, departmentID, studyLevel, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to list student profiles: %w", err)
	}
	defer rows.Close()

	var results []model.FullStudentProfileResponse
	for rows.Next() {
		var (
			item model.FullStudentProfileResponse
			sp   model.StudentProfile
		)
		if err := rows.Scan(
			&item.User.ID,
			&item.User.Username,
			&item.User.Email,
			&item.User.Phone,
			&item.User.FullName,
			&item.User.AvatarKey,
			&item.User.Bio,
			&item.User.IsVerified,
			&sp.StudyLevel,
			&sp.AcademicYear,
			&sp.InstitutionID,
			&sp.DepartmentID,
			&sp.PortfolioURL,
			&sp.CreatedAt,
			&sp.UpdatedAt,
			&sp.InstitutionName,
			&sp.DepartmentName,
		); err != nil {
			return nil, fmt.Errorf("failed to scan row: %w", err)
		}
		sp.UserID = item.User.ID
		item.StudentProfile = &sp
		results = append(results, item)
	}

	return results, rows.Err()
}

// ----------------------------------------------------------------------------
// 4. CASCADE DELETE STUDENT PROFILE
// ----------------------------------------------------------------------------
func (r *pgxStudentProfileRepository) Delete(ctx context.Context, userID uuid.UUID) error {
	query := `DELETE FROM student_profiles WHERE user_id = $1;`
	cmd, err := r.db.Exec(ctx, query, userID)
	if err != nil {
		return fmt.Errorf("failed to delete student profile: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

// ----------------------------------------------------------------------------
// 5. HARD ACCOUNT DELETION (Full Cascading Delete)
// ----------------------------------------------------------------------------
func (r *pgxStudentProfileRepository) DeleteAccount(ctx context.Context, userID uuid.UUID) error {
	query := `DELETE FROM users WHERE id = $1;`
	cmd, err := r.db.Exec(ctx, query, userID)
	if err != nil {
		return fmt.Errorf("failed to delete user account: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

// ----------------------------------------------------------------------------
// 6. TOGGLE FOLLOW USER
// ----------------------------------------------------------------------------
func (r *pgxStudentProfileRepository) ToggleFollow(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, int64, error) {
	if followerID == followingID {
		return false, 0, errors.New("cannot follow yourself")
	}

	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM user_follows 
			WHERE follower_id = $1 AND following_id = $2
		)
	`, followerID, followingID).Scan(&exists)
	if err != nil {
		return false, 0, fmt.Errorf("check follow exists: %w", err)
	}

	var isFollowing bool
	if exists {
		_, err = r.db.Exec(ctx, `
			DELETE FROM user_follows 
			WHERE follower_id = $1 AND following_id = $2
		`, followerID, followingID)
		if err != nil {
			return false, 0, fmt.Errorf("unfollow error: %w", err)
		}
		isFollowing = false
	} else {
		_, err = r.db.Exec(ctx, `
			INSERT INTO user_follows (follower_id, following_id) 
			VALUES ($1, $2) 
			ON CONFLICT DO NOTHING
		`, followerID, followingID)
		if err != nil {
			return false, 0, fmt.Errorf("follow error: %w", err)
		}
		isFollowing = true
	}

	var totalFollowers int64
	_ = r.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM user_follows WHERE following_id = $1
	`, followingID).Scan(&totalFollowers)

	return isFollowing, totalFollowers, nil
}

func (r *pgxStudentProfileRepository) IsFollowing(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, error) {
	var isFollowing bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM user_follows 
			WHERE follower_id = $1 AND following_id = $2
		)
	`, followerID, followingID).Scan(&isFollowing)
	return isFollowing, err
}

func (r *pgxStudentProfileRepository) GetFollowersCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	err := r.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM user_follows WHERE following_id = $1
	`, userID).Scan(&total)
	return total, err
}

// Helper struct for scanning nullable time fields safely
type timeNilCheck struct {
	Time time.Time
}

func (t *timeNilCheck) Scan(value interface{}) error {
	if value == nil {
		return nil
	}
	if tm, ok := value.(time.Time); ok {
		t.Time = tm
		return nil
	}
	return fmt.Errorf("unable to scan %T into timeNilCheck", value)
}

func (r *pgxStudentProfileRepository) getSocialCounts(ctx context.Context, userID uuid.UUID) model.SocialCounts {
	var followersCount, followingCount int64
	_ = r.db.QueryRow(ctx, `
		SELECT 
			COALESCE(COUNT(*) FILTER (WHERE following_id = $1), 0) AS followers_count,
			COALESCE(COUNT(*) FILTER (WHERE follower_id = $1), 0) AS following_count
		FROM user_follows
		WHERE following_id = $1 OR follower_id = $1;
	`, userID).Scan(&followersCount, &followingCount)
	connectionsCount, _ := r.GetConnectionsCount(ctx, userID)

	return model.SocialCounts{
		FollowersCount:   followersCount,
		FollowingCount:   followingCount,
		ConnectionsCount: connectionsCount,
	}
}
