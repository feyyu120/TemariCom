package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"TemariCom/internal/modules/tutor/dto"
	"TemariCom/internal/modules/tutor/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrNotFound      = errors.New("tutor record not found")
	ErrAlreadyExists = errors.New("tutor profile already exists for this user")
	ErrUnauthorized  = errors.New("unauthorized action on tutor resource")
)

type TutorRepository interface {
	CreateTutor(ctx context.Context, tutor *model.Tutor) error
	GetTutorByID(ctx context.Context, id uuid.UUID) (*model.TutorDetail, error)
	GetTutorByUserID(ctx context.Context, userID uuid.UUID) (*model.TutorDetail, error)
	UpdateTutor(ctx context.Context, tutor *model.Tutor) error
	SetTutorActiveStatus(ctx context.Context, tutorID uuid.UUID, isActive bool) error
	ListTutors(ctx context.Context, filter dto.ListTutorsFilter) ([]*model.TutorDetail, int64, error)

	CreateOrUpdateReview(ctx context.Context, review *model.TutorReview) error
	ListReviews(ctx context.Context, tutorID uuid.UUID, page, limit int) ([]*model.TutorReview, int64, error)

	CreateRequest(ctx context.Context, req *model.TutorRequest) error
	GetRequestByID(ctx context.Context, id uuid.UUID) (*model.TutorRequest, error)
	UpdateRequestStatus(ctx context.Context, id uuid.UUID, status model.RequestStatus) error
	ListRequestsByStudentID(ctx context.Context, studentID uuid.UUID, page, limit int) ([]*model.TutorRequest, int64, error)
	ListRequestsByTutorUserID(ctx context.Context, tutorUserID uuid.UUID, page, limit int) ([]*model.TutorRequest, int64, error)
}

type tutorRepository struct {
	db *pgxpool.Pool
}

func NewTutorRepository(db *pgxpool.Pool) TutorRepository {
	return &tutorRepository{db: db}
}

// ============================================================
// TUTOR PROFILE OPERATIONS
// ============================================================

func (r *tutorRepository) CreateTutor(ctx context.Context, t *model.Tutor) error {
	query := `
		INSERT INTO tutors (
			id, user_id, headline, bio, tutoring_type,
			subjects, locations, institution_id, department_id,
			pricing_type, hourly_rate, currency, experience_years,
			availability, phone, telegram_username, is_active,
			is_verified, rating_average, review_count, student_count,
			created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9,
			$10, $11, $12, $13,
			$14, $15, $16, $17,
			$18, $19, $20, $21,
			$22, $23
		)
		RETURNING created_at, updated_at
	`

	if t.ID == uuid.Nil {
		t.ID = uuid.New()
	}
	now := time.Now()
	t.CreatedAt = now
	t.UpdatedAt = now
	if t.Subjects == nil {
		t.Subjects = []string{}
	}
	if t.Locations == nil {
		t.Locations = []string{}
	}
	if t.Currency == "" {
		t.Currency = "ETB"
	}
	if t.TutoringType == "" {
		t.TutoringType = model.TutoringTypeHybrid
	}
	if t.PricingType == "" {
		t.PricingType = model.PricingTypeHourly
	}

	err := r.db.QueryRow(
		ctx,
		query,
		t.ID,
		t.UserID,
		t.Headline,
		t.Bio,
		string(t.TutoringType),
		t.Subjects,
		t.Locations,
		t.InstitutionID,
		t.DepartmentID,
		string(t.PricingType),
		t.HourlyRate,
		t.Currency,
		t.ExperienceYears,
		t.Availability,
		t.Phone,
		t.TelegramUsername,
		t.IsActive,
		t.IsVerified,
		t.RatingAverage,
		t.ReviewCount,
		t.StudentCount,
		t.CreatedAt,
		t.UpdatedAt,
	).Scan(&t.CreatedAt, &t.UpdatedAt)

	if err != nil {
		if strings.Contains(err.Error(), "tutors_user_id_key") || strings.Contains(err.Error(), "unique constraint") {
			return ErrAlreadyExists
		}
		return fmt.Errorf("insert tutor: %w", err)
	}

	return nil
}

func (r *tutorRepository) GetTutorByID(ctx context.Context, id uuid.UUID) (*model.TutorDetail, error) {
	query := `
		SELECT
			t.id, t.user_id, t.headline, t.bio, t.tutoring_type,
			t.subjects, t.locations, t.institution_id, t.department_id,
			t.pricing_type, t.hourly_rate, t.currency, t.experience_years,
			t.availability, t.phone, t.telegram_username, t.is_active,
			t.is_verified, t.rating_average, t.review_count, t.student_count,
			t.created_at, t.updated_at,
			coalesce(u.full_name, '') AS author_full_name,
			coalesce(u.username, '') AS author_username,
			coalesce(u.avatar_key, '') AS author_avatar_key,
			inst.name AS institution_name,
			dept.name AS department_name
		FROM tutors t
		JOIN users u ON t.user_id = u.id
		LEFT JOIN institutions inst ON t.institution_id = inst.id
		LEFT JOIN departments dept ON t.department_id = dept.id
		WHERE t.id = $1
	`

	detail := &model.TutorDetail{}
	var tutoringTypeStr, pricingTypeStr string
	var authorFullName, authorUsername, authorAvatarKey string

	err := r.db.QueryRow(ctx, query, id).Scan(
		&detail.ID,
		&detail.UserID,
		&detail.Headline,
		&detail.Bio,
		&tutoringTypeStr,
		&detail.Subjects,
		&detail.Locations,
		&detail.InstitutionID,
		&detail.DepartmentID,
		&pricingTypeStr,
		&detail.HourlyRate,
		&detail.Currency,
		&detail.ExperienceYears,
		&detail.Availability,
		&detail.Phone,
		&detail.TelegramUsername,
		&detail.IsActive,
		&detail.IsVerified,
		&detail.RatingAverage,
		&detail.ReviewCount,
		&detail.StudentCount,
		&detail.CreatedAt,
		&detail.UpdatedAt,
		&authorFullName,
		&authorUsername,
		&authorAvatarKey,
		&detail.Author.InstitutionName,
		&detail.Author.DepartmentName,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("query tutor by id: %w", err)
	}

	detail.TutoringType = model.TutoringType(tutoringTypeStr)
	detail.PricingType = model.PricingType(pricingTypeStr)
	detail.Author.ID = detail.UserID
	detail.Author.FullName = authorFullName
	detail.Author.Username = authorUsername
	if authorAvatarKey != "" {
		detail.Author.AvatarURL = &authorAvatarKey
	}

	return detail, nil
}

func (r *tutorRepository) GetTutorByUserID(ctx context.Context, userID uuid.UUID) (*model.TutorDetail, error) {
	query := `
		SELECT
			t.id, t.user_id, t.headline, t.bio, t.tutoring_type,
			t.subjects, t.locations, t.institution_id, t.department_id,
			t.pricing_type, t.hourly_rate, t.currency, t.experience_years,
			t.availability, t.phone, t.telegram_username, t.is_active,
			t.is_verified, t.rating_average, t.review_count, t.student_count,
			t.created_at, t.updated_at,
			coalesce(u.full_name, '') AS author_full_name,
			coalesce(u.username, '') AS author_username,
			coalesce(u.avatar_key, '') AS author_avatar_key,
			inst.name AS institution_name,
			dept.name AS department_name
		FROM tutors t
		JOIN users u ON t.user_id = u.id
		LEFT JOIN institutions inst ON t.institution_id = inst.id
		LEFT JOIN departments dept ON t.department_id = dept.id
		WHERE t.user_id = $1
	`

	detail := &model.TutorDetail{}
	var tutoringTypeStr, pricingTypeStr string
	var authorFullName, authorUsername, authorAvatarKey string

	err := r.db.QueryRow(ctx, query, userID).Scan(
		&detail.ID,
		&detail.UserID,
		&detail.Headline,
		&detail.Bio,
		&tutoringTypeStr,
		&detail.Subjects,
		&detail.Locations,
		&detail.InstitutionID,
		&detail.DepartmentID,
		&pricingTypeStr,
		&detail.HourlyRate,
		&detail.Currency,
		&detail.ExperienceYears,
		&detail.Availability,
		&detail.Phone,
		&detail.TelegramUsername,
		&detail.IsActive,
		&detail.IsVerified,
		&detail.RatingAverage,
		&detail.ReviewCount,
		&detail.StudentCount,
		&detail.CreatedAt,
		&detail.UpdatedAt,
		&authorFullName,
		&authorUsername,
		&authorAvatarKey,
		&detail.Author.InstitutionName,
		&detail.Author.DepartmentName,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("query tutor by user id: %w", err)
	}

	detail.TutoringType = model.TutoringType(tutoringTypeStr)
	detail.PricingType = model.PricingType(pricingTypeStr)
	detail.Author.ID = detail.UserID
	detail.Author.FullName = authorFullName
	detail.Author.Username = authorUsername
	if authorAvatarKey != "" {
		detail.Author.AvatarURL = &authorAvatarKey
	}

	return detail, nil
}

func (r *tutorRepository) UpdateTutor(ctx context.Context, t *model.Tutor) error {
	query := `
		UPDATE tutors
		SET
			headline = $2,
			bio = $3,
			tutoring_type = $4,
			subjects = $5,
			locations = $6,
			institution_id = $7,
			department_id = $8,
			pricing_type = $9,
			hourly_rate = $10,
			currency = $11,
			experience_years = $12,
			availability = $13,
			phone = $14,
			telegram_username = $15,
			is_active = $16,
			updated_at = NOW()
		WHERE id = $1
		RETURNING updated_at
	`

	if t.Subjects == nil {
		t.Subjects = []string{}
	}
	if t.Locations == nil {
		t.Locations = []string{}
	}

	err := r.db.QueryRow(
		ctx,
		query,
		t.ID,
		t.Headline,
		t.Bio,
		string(t.TutoringType),
		t.Subjects,
		t.Locations,
		t.InstitutionID,
		t.DepartmentID,
		string(t.PricingType),
		t.HourlyRate,
		t.Currency,
		t.ExperienceYears,
		t.Availability,
		t.Phone,
		t.TelegramUsername,
		t.IsActive,
	).Scan(&t.UpdatedAt)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("update tutor: %w", err)
	}

	return nil
}

func (r *tutorRepository) SetTutorActiveStatus(ctx context.Context, tutorID uuid.UUID, isActive bool) error {
	query := `UPDATE tutors SET is_active = $2, updated_at = NOW() WHERE id = $1`
	cmd, err := r.db.Exec(ctx, query, tutorID, isActive)
	if err != nil {
		return fmt.Errorf("set tutor active status: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *tutorRepository) ListTutors(
	ctx context.Context,
	filter dto.ListTutorsFilter,
) ([]*model.TutorDetail, int64, error) {
	var conditions []string
	var whereArgs []any
	argIndex := 1

	// Active status filter (default to active tutors for public listing)
	if filter.IsActive != nil {
		conditions = append(conditions, fmt.Sprintf("t.is_active = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.IsActive)
		argIndex++
	} else {
		conditions = append(conditions, "t.is_active = TRUE")
	}

	// Tutoring Type: online, in_person, hybrid
	if filter.TutoringType != "" && filter.TutoringType != "all" {
		conditions = append(conditions, fmt.Sprintf("t.tutoring_type = $%d", argIndex))
		whereArgs = append(whereArgs, filter.TutoringType)
		argIndex++
	}

	// Institution filter
	if filter.InstitutionID != nil {
		conditions = append(conditions, fmt.Sprintf("t.institution_id = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.InstitutionID)
		argIndex++
	}

	// Department filter
	if filter.DepartmentID != nil {
		conditions = append(conditions, fmt.Sprintf("t.department_id = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.DepartmentID)
		argIndex++
	}

	// Pricing Type filter
	if filter.PricingType != "" && filter.PricingType != "all" {
		conditions = append(conditions, fmt.Sprintf("t.pricing_type = $%d", argIndex))
		whereArgs = append(whereArgs, filter.PricingType)
		argIndex++
	}

	// Rate ranges
	if filter.MinRate != nil {
		conditions = append(conditions, fmt.Sprintf("t.hourly_rate >= $%d", argIndex))
		whereArgs = append(whereArgs, *filter.MinRate)
		argIndex++
	}
	if filter.MaxRate != nil {
		conditions = append(conditions, fmt.Sprintf("t.hourly_rate <= $%d", argIndex))
		whereArgs = append(whereArgs, *filter.MaxRate)
		argIndex++
	}

	// Rating filter
	if filter.MinRating != nil && *filter.MinRating > 0 {
		conditions = append(conditions, fmt.Sprintf("t.rating_average >= $%d", argIndex))
		whereArgs = append(whereArgs, *filter.MinRating)
		argIndex++
	}

	// Subject array match: case-insensitive check in array
	if filter.Subject != "" && filter.Subject != "all" {
		conditions = append(conditions, fmt.Sprintf("EXISTS (SELECT 1 FROM unnest(t.subjects) s WHERE s ILIKE $%d)", argIndex))
		whereArgs = append(whereArgs, "%"+filter.Subject+"%")
		argIndex++
	}

	// Location array match
	if filter.Location != "" && filter.Location != "all" {
		conditions = append(conditions, fmt.Sprintf("EXISTS (SELECT 1 FROM unnest(t.locations) l WHERE l ILIKE $%d)", argIndex))
		whereArgs = append(whereArgs, "%"+filter.Location+"%")
		argIndex++
	}

	// Optimized full text search against search_vector
	var searchQueryParamIdx int
	hasSearch := strings.TrimSpace(filter.Query) != ""
	if hasSearch {
		searchQueryParamIdx = argIndex
		conditions = append(conditions, fmt.Sprintf("t.search_vector @@ websearch_to_tsquery('english', $%d)", argIndex))
		whereArgs = append(whereArgs, filter.Query)
		argIndex++
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	// 1. Count total matching rows
	countQuery := fmt.Sprintf(`
		SELECT count(*)
		FROM tutors t
		%s
	`, whereClause)

	var total int64
	if err := r.db.QueryRow(ctx, countQuery, whereArgs...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count tutors: %w", err)
	}

	if total == 0 {
		return []*model.TutorDetail{}, 0, nil
	}

	// 2. Sorting clause
	var orderByClause string
	switch filter.SortBy {
	case "rating":
		orderByClause = "ORDER BY t.rating_average DESC, t.review_count DESC, t.created_at DESC"
	case "price_low":
		orderByClause = "ORDER BY coalesce(t.hourly_rate, 0) ASC, t.rating_average DESC"
	case "price_high":
		orderByClause = "ORDER BY coalesce(t.hourly_rate, 0) DESC, t.rating_average DESC"
	case "newest":
		orderByClause = "ORDER BY t.created_at DESC"
	case "relevance":
		if hasSearch {
			orderByClause = fmt.Sprintf("ORDER BY ts_rank_cd(t.search_vector, websearch_to_tsquery('english', $%d)) DESC, t.rating_average DESC, t.created_at DESC", searchQueryParamIdx)
		} else {
			orderByClause = "ORDER BY t.rating_average DESC, t.created_at DESC"
		}
	default:
		if hasSearch {
			orderByClause = fmt.Sprintf("ORDER BY ts_rank_cd(t.search_vector, websearch_to_tsquery('english', $%d)) DESC, t.rating_average DESC, t.created_at DESC", searchQueryParamIdx)
		} else {
			orderByClause = "ORDER BY t.rating_average DESC, t.review_count DESC, t.created_at DESC"
		}
	}

	// 3. Pagination
	limit := filter.Limit
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	page := filter.Page
	if page <= 0 {
		page = 1
	}
	offset := (page - 1) * limit

	selectArgs := make([]any, len(whereArgs))
	copy(selectArgs, whereArgs)

	selectArgs = append(selectArgs, limit, offset)
	limitParamIdx := argIndex
	offsetParamIdx := argIndex + 1

	selectQuery := fmt.Sprintf(`
		SELECT
			t.id, t.user_id, t.headline, t.bio, t.tutoring_type,
			t.subjects, t.locations, t.institution_id, t.department_id,
			t.pricing_type, t.hourly_rate, t.currency, t.experience_years,
			t.availability, t.phone, t.telegram_username, t.is_active,
			t.is_verified, t.rating_average, t.review_count, t.student_count,
			t.created_at, t.updated_at,
			coalesce(u.full_name, '') AS author_full_name,
			coalesce(u.username, '') AS author_username,
			coalesce(u.avatar_key, '') AS author_avatar_key,
			inst.name AS institution_name,
			dept.name AS department_name
		FROM tutors t
		JOIN users u ON t.user_id = u.id
		LEFT JOIN institutions inst ON t.institution_id = inst.id
		LEFT JOIN departments dept ON t.department_id = dept.id
		%s
		%s
		LIMIT $%d OFFSET $%d
	`, whereClause, orderByClause, limitParamIdx, offsetParamIdx)

	rows, err := r.db.Query(ctx, selectQuery, selectArgs...)
	if err != nil {
		return nil, 0, fmt.Errorf("select tutors: %w", err)
	}
	defer rows.Close()

	items := make([]*model.TutorDetail, 0, limit)
	for rows.Next() {
		item := &model.TutorDetail{}
		var tutoringTypeStr, pricingTypeStr string
		var authorFullName, authorUsername, authorAvatarKey string

		err := rows.Scan(
			&item.ID,
			&item.UserID,
			&item.Headline,
			&item.Bio,
			&tutoringTypeStr,
			&item.Subjects,
			&item.Locations,
			&item.InstitutionID,
			&item.DepartmentID,
			&pricingTypeStr,
			&item.HourlyRate,
			&item.Currency,
			&item.ExperienceYears,
			&item.Availability,
			&item.Phone,
			&item.TelegramUsername,
			&item.IsActive,
			&item.IsVerified,
			&item.RatingAverage,
			&item.ReviewCount,
			&item.StudentCount,
			&item.CreatedAt,
			&item.UpdatedAt,
			&authorFullName,
			&authorUsername,
			&authorAvatarKey,
			&item.Author.InstitutionName,
			&item.Author.DepartmentName,
		)
		if err != nil {
			return nil, 0, fmt.Errorf("scan tutor row: %w", err)
		}

		item.TutoringType = model.TutoringType(tutoringTypeStr)
		item.PricingType = model.PricingType(pricingTypeStr)
		item.Author.ID = item.UserID
		item.Author.FullName = authorFullName
		item.Author.Username = authorUsername
		if authorAvatarKey != "" {
			item.Author.AvatarURL = &authorAvatarKey
		}

		items = append(items, item)
	}

	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("rows error: %w", err)
	}

	return items, total, nil
}

// ============================================================
// TUTOR REVIEWS
// ============================================================

func (r *tutorRepository) CreateOrUpdateReview(ctx context.Context, rev *model.TutorReview) error {
	query := `
		INSERT INTO tutor_reviews (
			id, tutor_id, student_id, rating, comment, created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7
		)
		ON CONFLICT (tutor_id, student_id)
		DO UPDATE SET
			rating = EXCLUDED.rating,
			comment = EXCLUDED.comment,
			updated_at = NOW()
		RETURNING id, created_at, updated_at
	`

	if rev.ID == uuid.Nil {
		rev.ID = uuid.New()
	}
	now := time.Now()
	rev.CreatedAt = now
	rev.UpdatedAt = now

	err := r.db.QueryRow(
		ctx,
		query,
		rev.ID,
		rev.TutorID,
		rev.StudentID,
		rev.Rating,
		rev.Comment,
		rev.CreatedAt,
		rev.UpdatedAt,
	).Scan(&rev.ID, &rev.CreatedAt, &rev.UpdatedAt)

	if err != nil {
		return fmt.Errorf("insert review: %w", err)
	}

	return nil
}

func (r *tutorRepository) ListReviews(
	ctx context.Context,
	tutorID uuid.UUID,
	page, limit int,
) ([]*model.TutorReview, int64, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if page <= 0 {
		page = 1
	}
	offset := (page - 1) * limit

	var total int64
	countQuery := `SELECT count(*) FROM tutor_reviews WHERE tutor_id = $1`
	if err := r.db.QueryRow(ctx, countQuery, tutorID).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count reviews: %w", err)
	}

	if total == 0 {
		return []*model.TutorReview{}, 0, nil
	}

	selectQuery := `
		SELECT
			tr.id, tr.tutor_id, tr.student_id, tr.rating, tr.comment,
			tr.created_at, tr.updated_at,
			coalesce(u.full_name, '') AS student_full_name,
			coalesce(u.username, '') AS student_username,
			coalesce(u.avatar_key, '') AS student_avatar_key
		FROM tutor_reviews tr
		JOIN users u ON tr.student_id = u.id
		WHERE tr.tutor_id = $1
		ORDER BY tr.created_at DESC
		LIMIT $2 OFFSET $3
	`

	rows, err := r.db.Query(ctx, selectQuery, tutorID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("query reviews: %w", err)
	}
	defer rows.Close()

	reviews := make([]*model.TutorReview, 0, limit)
	for rows.Next() {
		rev := &model.TutorReview{}
		var studentAvatarKey string

		err := rows.Scan(
			&rev.ID,
			&rev.TutorID,
			&rev.StudentID,
			&rev.Rating,
			&rev.Comment,
			&rev.CreatedAt,
			&rev.UpdatedAt,
			&rev.Student.FullName,
			&rev.Student.Username,
			&studentAvatarKey,
		)
		if err != nil {
			return nil, 0, fmt.Errorf("scan review row: %w", err)
		}

		rev.Student.ID = rev.StudentID
		if studentAvatarKey != "" {
			rev.Student.AvatarURL = &studentAvatarKey
		}

		reviews = append(reviews, rev)
	}

	return reviews, total, nil
}

// ============================================================
// TUTOR REQUESTS
// ============================================================

func (r *tutorRepository) CreateRequest(ctx context.Context, req *model.TutorRequest) error {
	query := `
		INSERT INTO tutor_requests (
			id, tutor_id, student_id, subject, message,
			tutoring_type, preferred_schedule, status, created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9, $10
		)
		RETURNING created_at, updated_at
	`

	if req.ID == uuid.Nil {
		req.ID = uuid.New()
	}
	now := time.Now()
	req.CreatedAt = now
	req.UpdatedAt = now
	if req.Status == "" {
		req.Status = model.RequestStatusPending
	}
	if req.TutoringType == "" {
		req.TutoringType = model.TutoringTypeHybrid
	}

	err := r.db.QueryRow(
		ctx,
		query,
		req.ID,
		req.TutorID,
		req.StudentID,
		req.Subject,
		req.Message,
		string(req.TutoringType),
		req.PreferredSchedule,
		string(req.Status),
		req.CreatedAt,
		req.UpdatedAt,
	).Scan(&req.CreatedAt, &req.UpdatedAt)

	if err != nil {
		return fmt.Errorf("insert tutor request: %w", err)
	}

	return nil
}

func (r *tutorRepository) GetRequestByID(ctx context.Context, id uuid.UUID) (*model.TutorRequest, error) {
	query := `
		SELECT
			tr.id, tr.tutor_id, tr.student_id, tr.subject, tr.message,
			tr.tutoring_type, tr.preferred_schedule, tr.status,
			tr.created_at, tr.updated_at,
			coalesce(u.full_name, '') AS student_full_name,
			coalesce(u.username, '') AS student_username,
			coalesce(u.avatar_key, '') AS student_avatar_key,
			t.headline AS tutor_headline
		FROM tutor_requests tr
		JOIN users u ON tr.student_id = u.id
		JOIN tutors t ON tr.tutor_id = t.id
		WHERE tr.id = $1
	`

	req := &model.TutorRequest{}
	var tutoringTypeStr, statusStr, studentAvatarKey string

	err := r.db.QueryRow(ctx, query, id).Scan(
		&req.ID,
		&req.TutorID,
		&req.StudentID,
		&req.Subject,
		&req.Message,
		&tutoringTypeStr,
		&req.PreferredSchedule,
		&statusStr,
		&req.CreatedAt,
		&req.UpdatedAt,
		&req.Student.FullName,
		&req.Student.Username,
		&studentAvatarKey,
		&req.TutorHeadline,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("query tutor request: %w", err)
	}

	req.TutoringType = model.TutoringType(tutoringTypeStr)
	req.Status = model.RequestStatus(statusStr)
	req.Student.ID = req.StudentID
	if studentAvatarKey != "" {
		req.Student.AvatarURL = &studentAvatarKey
	}

	return req, nil
}

func (r *tutorRepository) UpdateRequestStatus(ctx context.Context, id uuid.UUID, status model.RequestStatus) error {
	query := `UPDATE tutor_requests SET status = $2, updated_at = NOW() WHERE id = $1`
	cmd, err := r.db.Exec(ctx, query, id, string(status))
	if err != nil {
		return fmt.Errorf("update request status: %w", err)
	}
	if cmd.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *tutorRepository) ListRequestsByStudentID(
	ctx context.Context,
	studentID uuid.UUID,
	page, limit int,
) ([]*model.TutorRequest, int64, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if page <= 0 {
		page = 1
	}
	offset := (page - 1) * limit

	var total int64
	countQuery := `SELECT count(*) FROM tutor_requests WHERE student_id = $1`
	if err := r.db.QueryRow(ctx, countQuery, studentID).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count student requests: %w", err)
	}

	if total == 0 {
		return []*model.TutorRequest{}, 0, nil
	}

	selectQuery := `
		SELECT
			tr.id, tr.tutor_id, tr.student_id, tr.subject, tr.message,
			tr.tutoring_type, tr.preferred_schedule, tr.status,
			tr.created_at, tr.updated_at,
			coalesce(u.full_name, '') AS student_full_name,
			coalesce(u.username, '') AS student_username,
			coalesce(u.avatar_key, '') AS student_avatar_key,
			t.headline AS tutor_headline
		FROM tutor_requests tr
		JOIN users u ON tr.student_id = u.id
		JOIN tutors t ON tr.tutor_id = t.id
		WHERE tr.student_id = $1
		ORDER BY tr.created_at DESC
		LIMIT $2 OFFSET $3
	`

	rows, err := r.db.Query(ctx, selectQuery, studentID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("select student requests: %w", err)
	}
	defer rows.Close()

	requests := make([]*model.TutorRequest, 0, limit)
	for rows.Next() {
		req := &model.TutorRequest{}
		var tutoringTypeStr, statusStr, studentAvatarKey string

		err := rows.Scan(
			&req.ID,
			&req.TutorID,
			&req.StudentID,
			&req.Subject,
			&req.Message,
			&tutoringTypeStr,
			&req.PreferredSchedule,
			&statusStr,
			&req.CreatedAt,
			&req.UpdatedAt,
			&req.Student.FullName,
			&req.Student.Username,
			&studentAvatarKey,
			&req.TutorHeadline,
		)
		if err != nil {
			return nil, 0, fmt.Errorf("scan student request: %w", err)
		}

		req.TutoringType = model.TutoringType(tutoringTypeStr)
		req.Status = model.RequestStatus(statusStr)
		req.Student.ID = req.StudentID
		if studentAvatarKey != "" {
			req.Student.AvatarURL = &studentAvatarKey
		}

		requests = append(requests, req)
	}

	return requests, total, nil
}

func (r *tutorRepository) ListRequestsByTutorUserID(
	ctx context.Context,
	tutorUserID uuid.UUID,
	page, limit int,
) ([]*model.TutorRequest, int64, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if page <= 0 {
		page = 1
	}
	offset := (page - 1) * limit

	var total int64
	countQuery := `
		SELECT count(*)
		FROM tutor_requests tr
		JOIN tutors t ON tr.tutor_id = t.id
		WHERE t.user_id = $1
	`
	if err := r.db.QueryRow(ctx, countQuery, tutorUserID).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count tutor incoming requests: %w", err)
	}

	if total == 0 {
		return []*model.TutorRequest{}, 0, nil
	}

	selectQuery := `
		SELECT
			tr.id, tr.tutor_id, tr.student_id, tr.subject, tr.message,
			tr.tutoring_type, tr.preferred_schedule, tr.status,
			tr.created_at, tr.updated_at,
			coalesce(u.full_name, '') AS student_full_name,
			coalesce(u.username, '') AS student_username,
			coalesce(u.avatar_key, '') AS student_avatar_key,
			t.headline AS tutor_headline
		FROM tutor_requests tr
		JOIN tutors t ON tr.tutor_id = t.id
		JOIN users u ON tr.student_id = u.id
		WHERE t.user_id = $1
		ORDER BY tr.created_at DESC
		LIMIT $2 OFFSET $3
	`

	rows, err := r.db.Query(ctx, selectQuery, tutorUserID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("select tutor incoming requests: %w", err)
	}
	defer rows.Close()

	requests := make([]*model.TutorRequest, 0, limit)
	for rows.Next() {
		req := &model.TutorRequest{}
		var tutoringTypeStr, statusStr, studentAvatarKey string

		err := rows.Scan(
			&req.ID,
			&req.TutorID,
			&req.StudentID,
			&req.Subject,
			&req.Message,
			&tutoringTypeStr,
			&req.PreferredSchedule,
			&statusStr,
			&req.CreatedAt,
			&req.UpdatedAt,
			&req.Student.FullName,
			&req.Student.Username,
			&studentAvatarKey,
			&req.TutorHeadline,
		)
		if err != nil {
			return nil, 0, fmt.Errorf("scan tutor incoming request: %w", err)
		}

		req.TutoringType = model.TutoringType(tutoringTypeStr)
		req.Status = model.RequestStatus(statusStr)
		req.Student.ID = req.StudentID
		if studentAvatarKey != "" {
			req.Student.AvatarURL = &studentAvatarKey
		}

		requests = append(requests, req)
	}

	return requests, total, nil
}
