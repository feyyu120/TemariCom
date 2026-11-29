package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"TemariCom/internal/learning/dto"
	"TemariCom/internal/learning/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrNotFound     = errors.New("learning material not found")
	ErrUnauthorized = errors.New("unauthorized to modify this learning material")
	ErrInvalidInput = errors.New("invalid learning material input")
)

type LearningRepository interface {
	Create(ctx context.Context, item *model.LearningMaterial) error
	GetByID(ctx context.Context, id uuid.UUID, callerID *uuid.UUID) (*model.LearningMaterialDetail, error)
	List(ctx context.Context, filter dto.ListLearningMaterialsFilter, callerID *uuid.UUID) ([]*model.LearningMaterialDetail, int64, error)
	Update(ctx context.Context, item *model.LearningMaterial) error
	Delete(ctx context.Context, id uuid.UUID, userID uuid.UUID) error
	ToggleLike(ctx context.Context, materialID uuid.UUID, userID uuid.UUID) (bool, int64, error)
	ToggleBookmark(ctx context.Context, materialID uuid.UUID, userID uuid.UUID) (bool, int64, error)
	GetDistinctSubjects(ctx context.Context, limit int) ([]string, error)
	ListComments(ctx context.Context, materialID uuid.UUID, callerID *uuid.UUID, limit, offset int) ([]*model.LearningComment, int64, error)
	CreateComment(ctx context.Context, comment *model.LearningComment) error
	ToggleCommentLike(ctx context.Context, commentID uuid.UUID, userID uuid.UUID) (bool, int64, error)
}

type learningRepository struct {
	db *pgxpool.Pool
}

func NewLearningRepository(db *pgxpool.Pool) LearningRepository {
	// Auto-ensure share_count, comment_count, and comments tables exist
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		_, _ = db.Exec(ctx, `
			ALTER TABLE learning_materials
			    ADD COLUMN IF NOT EXISTS share_count BIGINT NOT NULL DEFAULT 0,
			    ADD COLUMN IF NOT EXISTS comment_count BIGINT NOT NULL DEFAULT 0;

			CREATE TABLE IF NOT EXISTS learning_comments (
			    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			    material_id UUID NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
			    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			    parent_id UUID REFERENCES learning_comments(id) ON DELETE CASCADE,
			    content TEXT NOT NULL CHECK (length(trim(content)) > 0),
			    likes_count BIGINT NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
			    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
			);

			CREATE TABLE IF NOT EXISTS learning_comment_likes (
			    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			    comment_id UUID NOT NULL REFERENCES learning_comments(id) ON DELETE CASCADE,
			    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			    PRIMARY KEY (user_id, comment_id)
			);
		`)
	}()
	return &learningRepository{db: db}
}

func (r *learningRepository) Create(ctx context.Context, item *model.LearningMaterial) error {
	query := `
		INSERT INTO learning_materials (
			id, user_id, post_type, title, description,
			subject, material_category, study_level,
			institution_id, department_id, media_key, media_name,
			media_type, media_size, thumbnail_key, page_count,
			duration_seconds, external_url, is_public, is_verified,
			status, tags, created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8,
			$9, $10, $11, $12,
			$13, $14, $15, $16,
			$17, $18, $19, $20,
			$21, $22, $23, $24
		)
		RETURNING created_at, updated_at
	`

	if item.ID == uuid.Nil {
		item.ID = uuid.New()
	}
	now := time.Now()
	item.CreatedAt = now
	item.UpdatedAt = now
	if item.Tags == nil {
		item.Tags = []string{}
	}
	if item.Status == "" {
		item.Status = model.StatusPublished
	}

	return r.db.QueryRow(
		ctx,
		query,
		item.ID,
		item.UserID,
		string(item.PostType),
		item.Title,
		item.Description,
		item.Subject,
		string(item.MaterialCategory),
		item.StudyLevel,
		item.InstitutionID,
		item.DepartmentID,
		item.MediaKey,
		item.MediaName,
		item.MediaType,
		item.MediaSize,
		item.ThumbnailKey,
		item.PageCount,
		item.DurationSeconds,
		item.ExternalURL,
		item.IsPublic,
		item.IsVerified,
		string(item.Status),
		item.Tags,
		item.CreatedAt,
		item.UpdatedAt,
	).Scan(&item.CreatedAt, &item.UpdatedAt)
}

func (r *learningRepository) GetByID(ctx context.Context, id uuid.UUID, callerID *uuid.UUID) (*model.LearningMaterialDetail, error) {
	query := `
		SELECT
			m.id, m.user_id, m.post_type, m.title, m.description,
			m.subject, m.material_category, m.study_level,
			m.institution_id, m.department_id, m.media_key, m.media_name,
			m.media_type, m.media_size, m.thumbnail_key, m.page_count,
			m.duration_seconds, m.external_url, m.is_public, m.is_verified,
			m.status, m.like_count, m.bookmark_count, m.share_count, m.comment_count,
			m.tags, m.created_at, m.updated_at,
			COALESCE(u.full_name, ''),
			COALESCE(u.username, ''),
			COALESCE(u.avatar_key, ''),
			inst.name AS institution_name,
			dept.name AS department_name,
			CASE WHEN $2::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM learning_likes ll WHERE ll.material_id = m.id AND ll.user_id = $2::uuid)
			ELSE FALSE END AS is_liked_by_caller,
			CASE WHEN $2::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM learning_bookmarks lb WHERE lb.material_id = m.id AND lb.user_id = $2::uuid)
			ELSE FALSE END AS is_bookmarked_by_me,
			CASE WHEN $2::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM user_follows uf WHERE uf.follower_id = $2::uuid AND uf.following_id = m.user_id)
			ELSE FALSE END AS is_following_author,
			` + connectionStatusSQL("$2::uuid") + `
		FROM learning_materials m
		JOIN users u ON m.user_id = u.id
		LEFT JOIN institutions inst ON m.institution_id = inst.id
		LEFT JOIN departments dept ON m.department_id = dept.id
		WHERE m.id = $1
	`

	detail := &model.LearningMaterialDetail{}
	var postTypeStr, categoryStr, statusStr string
	var authorFullName, authorUsername, authorAvatarKey string

	err := r.db.QueryRow(ctx, query, id, callerID).Scan(
		&detail.ID,
		&detail.UserID,
		&postTypeStr,
		&detail.Title,
		&detail.Description,
		&detail.Subject,
		&categoryStr,
		&detail.StudyLevel,
		&detail.InstitutionID,
		&detail.DepartmentID,
		&detail.MediaKey,
		&detail.MediaName,
		&detail.MediaType,
		&detail.MediaSize,
		&detail.ThumbnailKey,
		&detail.PageCount,
		&detail.DurationSeconds,
		&detail.ExternalURL,
		&detail.IsPublic,
		&detail.IsVerified,
		&statusStr,
		&detail.LikeCount,
		&detail.BookmarkCount,
		&detail.ShareCount,
		&detail.CommentCount,
		&detail.Tags,
		&detail.CreatedAt,
		&detail.UpdatedAt,
		&authorFullName,
		&authorUsername,
		&authorAvatarKey,
		&detail.InstitutionName,
		&detail.DepartmentName,
		&detail.IsLikedByCaller,
		&detail.IsBookmarkedByMe,
		&detail.IsFollowingAuthor,
		&detail.ConnectionStatus,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("query learning material: %w", err)
	}

	detail.PostType = model.PostType(postTypeStr)
	detail.MaterialCategory = model.MaterialCategory(categoryStr)
	detail.Status = model.MaterialStatus(statusStr)
	detail.Author = model.AuthorInfo{
		ID:              detail.UserID,
		FullName:        authorFullName,
		Username:        authorUsername,
		AvatarURL:       authorAvatarKey,
		InstitutionName: detail.InstitutionName,
		DepartmentName:  detail.DepartmentName,
	}

	return detail, nil
}

func (r *learningRepository) List(
	ctx context.Context,
	filter dto.ListLearningMaterialsFilter,
	callerID *uuid.UUID,
) ([]*model.LearningMaterialDetail, int64, error) {
	var conditions []string
	var whereArgs []any
	argIndex := 1

	// Status & Visibility filter:
	isQueryingOwn := filter.UserID != nil && callerID != nil && *filter.UserID == *callerID

	if filter.Status != "" && filter.Status != "all" {
		conditions = append(conditions, fmt.Sprintf("m.status = $%d", argIndex))
		whereArgs = append(whereArgs, filter.Status)
		argIndex++
	} else if isQueryingOwn {
		conditions = append(conditions, "m.status <> 'removed'")
	} else {
		// Public feeds only show published & public materials
		conditions = append(conditions, "m.status = 'published'", "m.is_public = TRUE")
	}

	if filter.UserID != nil {
		conditions = append(conditions, fmt.Sprintf("m.user_id = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.UserID)
		argIndex++
	}

	if filter.PostType != "" {
		conditions = append(conditions, fmt.Sprintf("m.post_type = $%d", argIndex))
		whereArgs = append(whereArgs, filter.PostType)
		argIndex++
	}

	if filter.MaterialCategory != "" {
		conditions = append(conditions, fmt.Sprintf("m.material_category = $%d", argIndex))
		whereArgs = append(whereArgs, filter.MaterialCategory)
		argIndex++
	}

	if filter.Subject != "" {
		conditions = append(conditions, fmt.Sprintf("m.subject ILIKE $%d", argIndex))
		whereArgs = append(whereArgs, "%"+strings.TrimSpace(filter.Subject)+"%")
		argIndex++
	}

	if filter.StudyLevel != "" {
		conditions = append(conditions, fmt.Sprintf("m.study_level = $%d", argIndex))
		whereArgs = append(whereArgs, filter.StudyLevel)
		argIndex++
	}

	if filter.InstitutionID != nil && *filter.InstitutionID > 0 {
		conditions = append(conditions, fmt.Sprintf("m.institution_id = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.InstitutionID)
		argIndex++
	}

	if filter.DepartmentID != nil && *filter.DepartmentID > 0 {
		conditions = append(conditions, fmt.Sprintf("m.department_id = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.DepartmentID)
		argIndex++
	}

	if filter.BookmarkedOnly && callerID != nil {
		conditions = append(conditions, fmt.Sprintf("EXISTS (SELECT 1 FROM learning_bookmarks lb WHERE lb.material_id = m.id AND lb.user_id = $%d)", argIndex))
		whereArgs = append(whereArgs, *callerID)
		argIndex++
	}

	if filter.LikedOnly && callerID != nil {
		conditions = append(conditions, fmt.Sprintf("EXISTS (SELECT 1 FROM learning_likes ll WHERE ll.material_id = m.id AND ll.user_id = $%d)", argIndex))
		whereArgs = append(whereArgs, *callerID)
		argIndex++
	}

	// Optimized PostgreSQL Search Clause: Full-Text Search + Trigram Fuzzy
	var searchQueryParamIdx int
	hasSearch := strings.TrimSpace(filter.Query) != ""
	if hasSearch {
		searchQuery := strings.TrimSpace(filter.Query)
		searchQueryParamIdx = argIndex
		whereArgs = append(whereArgs, searchQuery)
		argIndex++

		// Matches PostgreSQL full-text search vector with websearch syntax OR ILIKE fallback for abbreviations
		searchClause := fmt.Sprintf(`(
			m.search_vector @@ websearch_to_tsquery('english', $%d)
			OR m.title ILIKE '%%' || $%d || '%%'
			OR m.subject ILIKE '%%' || $%d || '%%'
		)`, searchQueryParamIdx, searchQueryParamIdx, searchQueryParamIdx)

		conditions = append(conditions, searchClause)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	// 1. Get Total Count
	countQuery := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM learning_materials m
		%s
	`, whereClause)

	var total int64
	if err := r.db.QueryRow(ctx, countQuery, whereArgs...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count learning materials: %w", err)
	}

	if total == 0 {
		return []*model.LearningMaterialDetail{}, 0, nil
	}

	// 2. Determine Sorting
	var orderByClause string
	switch filter.SortBy {
	case "popular":
		orderByClause = "ORDER BY (m.like_count * 2 + m.bookmark_count) DESC, m.created_at DESC"
	case "likes":
		orderByClause = "ORDER BY m.like_count DESC, m.created_at DESC"
	case "newest":
		orderByClause = "ORDER BY m.created_at DESC"
	case "relevance":
		if hasSearch {
			orderByClause = fmt.Sprintf("ORDER BY ts_rank_cd(m.search_vector, websearch_to_tsquery('english', $%d)) DESC, m.like_count DESC, m.created_at DESC", searchQueryParamIdx)
		} else {
			orderByClause = "ORDER BY m.created_at DESC"
		}
	default:
		if hasSearch {
			orderByClause = fmt.Sprintf("ORDER BY ts_rank_cd(m.search_vector, websearch_to_tsquery('english', $%d)) DESC, m.created_at DESC", searchQueryParamIdx)
		} else {
			orderByClause = "ORDER BY m.created_at DESC"
		}
	}

	// 3. Pagination & Select Query Arguments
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

	// Caller param for liked/bookmarked/following calculation
	selectArgs = append(selectArgs, callerID)
	callerParamIdx := argIndex
	argIndex++

	selectArgs = append(selectArgs, limit, offset)
	limitParamIdx := argIndex
	offsetParamIdx := argIndex + 1

	selectQuery := fmt.Sprintf(`
		SELECT
			m.id, m.user_id, m.post_type, m.title, m.description,
			m.subject, m.material_category, m.study_level,
			m.institution_id, m.department_id, m.media_key, m.media_name,
			m.media_type, m.media_size, m.thumbnail_key, m.page_count,
			m.duration_seconds, m.external_url, m.is_public, m.is_verified,
			m.status, m.like_count, m.bookmark_count, m.share_count, m.comment_count,
			m.tags, m.created_at, m.updated_at,
			COALESCE(u.full_name, ''),
			COALESCE(u.username, ''),
			COALESCE(u.avatar_key, ''),
			inst.name AS institution_name,
			dept.name AS department_name,
			CASE WHEN $%d::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM learning_likes ll WHERE ll.material_id = m.id AND ll.user_id = $%d::uuid)
			ELSE FALSE END AS is_liked_by_caller,
			CASE WHEN $%d::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM learning_bookmarks lb WHERE lb.material_id = m.id AND lb.user_id = $%d::uuid)
			ELSE FALSE END AS is_bookmarked_by_me,
			CASE WHEN $%d::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM user_follows uf WHERE uf.follower_id = $%d::uuid AND uf.following_id = m.user_id)
			ELSE FALSE END AS is_following_author,
			%s
		FROM learning_materials m
		JOIN users u ON m.user_id = u.id
		LEFT JOIN institutions inst ON m.institution_id = inst.id
		LEFT JOIN departments dept ON m.department_id = dept.id
		%s
		%s
		LIMIT $%d OFFSET $%d
	`, callerParamIdx, callerParamIdx, callerParamIdx, callerParamIdx, callerParamIdx, callerParamIdx, connectionStatusSQL(fmt.Sprintf("$%d::uuid", callerParamIdx)), whereClause, orderByClause, limitParamIdx, offsetParamIdx)

	rows, err := r.db.Query(ctx, selectQuery, selectArgs...)
	if err != nil {
		return nil, 0, fmt.Errorf("list learning materials: %w", err)
	}
	defer rows.Close()

	var results []*model.LearningMaterialDetail
	for rows.Next() {
		detail := &model.LearningMaterialDetail{}
		var postTypeStr, categoryStr, statusStr string
		var authorFullName, authorUsername, authorAvatarKey string

		if err := rows.Scan(
			&detail.ID,
			&detail.UserID,
			&postTypeStr,
			&detail.Title,
			&detail.Description,
			&detail.Subject,
			&categoryStr,
			&detail.StudyLevel,
			&detail.InstitutionID,
			&detail.DepartmentID,
			&detail.MediaKey,
			&detail.MediaName,
			&detail.MediaType,
			&detail.MediaSize,
			&detail.ThumbnailKey,
			&detail.PageCount,
			&detail.DurationSeconds,
			&detail.ExternalURL,
			&detail.IsPublic,
			&detail.IsVerified,
			&statusStr,
			&detail.LikeCount,
			&detail.BookmarkCount,
			&detail.ShareCount,
			&detail.CommentCount,
			&detail.Tags,
			&detail.CreatedAt,
			&detail.UpdatedAt,
			&authorFullName,
			&authorUsername,
			&authorAvatarKey,
			&detail.InstitutionName,
			&detail.DepartmentName,
			&detail.IsLikedByCaller,
			&detail.IsBookmarkedByMe,
			&detail.IsFollowingAuthor,
			&detail.ConnectionStatus,
		); err != nil {
			return nil, 0, fmt.Errorf("scan learning material: %w", err)
		}

		detail.PostType = model.PostType(postTypeStr)
		detail.MaterialCategory = model.MaterialCategory(categoryStr)
		detail.Status = model.MaterialStatus(statusStr)
		detail.Author = model.AuthorInfo{
			ID:              detail.UserID,
			FullName:        authorFullName,
			Username:        authorUsername,
			AvatarURL:       authorAvatarKey,
			InstitutionName: detail.InstitutionName,
			DepartmentName:  detail.DepartmentName,
		}

		results = append(results, detail)
	}

	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate learning materials: %w", err)
	}

	return results, total, nil
}

func (r *learningRepository) Update(ctx context.Context, item *model.LearningMaterial) error {
	query := `
		UPDATE learning_materials SET
			title = $1,
			description = $2,
			subject = $3,
			material_category = $4,
			study_level = $5,
			institution_id = $6,
			department_id = $7,
			media_key = $8,
			media_name = $9,
			media_type = $10,
			media_size = $11,
			thumbnail_key = $12,
			page_count = $13,
			duration_seconds = $14,
			external_url = $15,
			is_public = $16,
			status = $17,
			tags = $18,
			updated_at = NOW()
		WHERE id = $19 AND user_id = $20
		RETURNING updated_at
	`

	if item.Tags == nil {
		item.Tags = []string{}
	}

	result, err := r.db.Exec(
		ctx,
		query,
		item.Title,
		item.Description,
		item.Subject,
		string(item.MaterialCategory),
		item.StudyLevel,
		item.InstitutionID,
		item.DepartmentID,
		item.MediaKey,
		item.MediaName,
		item.MediaType,
		item.MediaSize,
		item.ThumbnailKey,
		item.PageCount,
		item.DurationSeconds,
		item.ExternalURL,
		item.IsPublic,
		string(item.Status),
		item.Tags,
		item.ID,
		item.UserID,
	)

	if err != nil {
		return fmt.Errorf("update learning material: %w", err)
	}

	if result.RowsAffected() == 0 {
		return ErrNotFound
	}

	return nil
}

func (r *learningRepository) Delete(ctx context.Context, id uuid.UUID, userID uuid.UUID) error {
	query := `DELETE FROM learning_materials WHERE id = $1 AND user_id = $2`
	result, err := r.db.Exec(ctx, query, id, userID)
	if err != nil {
		return fmt.Errorf("delete learning material: %w", err)
	}
	if result.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *learningRepository) ToggleLike(ctx context.Context, materialID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return false, 0, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists bool
	checkQuery := `SELECT EXISTS(SELECT 1 FROM learning_likes WHERE material_id = $1 AND user_id = $2)`
	if err := tx.QueryRow(ctx, checkQuery, materialID, userID).Scan(&exists); err != nil {
		return false, 0, fmt.Errorf("check like: %w", err)
	}

	var active bool
	if exists {
		if _, err := tx.Exec(ctx, `DELETE FROM learning_likes WHERE material_id = $1 AND user_id = $2`, materialID, userID); err != nil {
			return false, 0, fmt.Errorf("delete like: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE learning_materials SET like_count = GREATEST(like_count - 1, 0) WHERE id = $1`, materialID); err != nil {
			return false, 0, fmt.Errorf("decrement like_count: %w", err)
		}
		active = false
	} else {
		if _, err := tx.Exec(ctx, `INSERT INTO learning_likes (material_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, materialID, userID); err != nil {
			return false, 0, fmt.Errorf("insert like: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE learning_materials SET like_count = like_count + 1 WHERE id = $1`, materialID); err != nil {
			return false, 0, fmt.Errorf("increment like_count: %w", err)
		}
		active = true
	}

	var newCount int64
	if err := tx.QueryRow(ctx, `SELECT like_count FROM learning_materials WHERE id = $1`, materialID).Scan(&newCount); err != nil {
		return false, 0, fmt.Errorf("fetch like_count: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return false, 0, fmt.Errorf("commit tx: %w", err)
	}

	return active, newCount, nil
}

func (r *learningRepository) ToggleBookmark(ctx context.Context, materialID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return false, 0, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists bool
	checkQuery := `SELECT EXISTS(SELECT 1 FROM learning_bookmarks WHERE material_id = $1 AND user_id = $2)`
	if err := tx.QueryRow(ctx, checkQuery, materialID, userID).Scan(&exists); err != nil {
		return false, 0, fmt.Errorf("check bookmark: %w", err)
	}

	var active bool
	if exists {
		if _, err := tx.Exec(ctx, `DELETE FROM learning_bookmarks WHERE material_id = $1 AND user_id = $2`, materialID, userID); err != nil {
			return false, 0, fmt.Errorf("delete bookmark: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE learning_materials SET bookmark_count = GREATEST(bookmark_count - 1, 0) WHERE id = $1`, materialID); err != nil {
			return false, 0, fmt.Errorf("decrement bookmark_count: %w", err)
		}
		active = false
	} else {
		if _, err := tx.Exec(ctx, `INSERT INTO learning_bookmarks (material_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, materialID, userID); err != nil {
			return false, 0, fmt.Errorf("insert bookmark: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE learning_materials SET bookmark_count = bookmark_count + 1 WHERE id = $1`, materialID); err != nil {
			return false, 0, fmt.Errorf("increment bookmark_count: %w", err)
		}
		active = true
	}

	var newCount int64
	if err := tx.QueryRow(ctx, `SELECT bookmark_count FROM learning_materials WHERE id = $1`, materialID).Scan(&newCount); err != nil {
		return false, 0, fmt.Errorf("fetch bookmark_count: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return false, 0, fmt.Errorf("commit tx: %w", err)
	}

	return active, newCount, nil
}

func (r *learningRepository) GetDistinctSubjects(ctx context.Context, limit int) ([]string, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}

	query := `
		SELECT subject, COUNT(*) AS count
		FROM learning_materials
		WHERE subject IS NOT NULL AND TRIM(subject) != '' AND status = 'published' AND is_public = TRUE
		GROUP BY subject
		ORDER BY count DESC, subject ASC
		LIMIT $1
	`

	rows, err := r.db.Query(ctx, query, limit)
	if err != nil {
		return nil, fmt.Errorf("query distinct subjects: %w", err)
	}
	defer rows.Close()

	var subjects []string
	for rows.Next() {
		var s string
		var count int64
		if err := rows.Scan(&s, &count); err != nil {
			return nil, fmt.Errorf("scan subject: %w", err)
		}
		subjects = append(subjects, s)
	}

	return subjects, nil
}

func (r *learningRepository) CreateComment(ctx context.Context, comment *model.LearningComment) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	insertQuery := `
		INSERT INTO learning_comments (id, material_id, user_id, parent_id, content, likes_count, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, 0, NOW(), NOW())
		RETURNING created_at, updated_at
	`
	if comment.ID == uuid.Nil {
		comment.ID = uuid.New()
	}
	err = tx.QueryRow(ctx, insertQuery, comment.ID, comment.MaterialID, comment.UserID, comment.ParentID, comment.Content).
		Scan(&comment.CreatedAt, &comment.UpdatedAt)
	if err != nil {
		return fmt.Errorf("insert comment: %w", err)
	}

	// Note: learning_materials.comment_count is automatically incremented
	// by the PostgreSQL trigger 'trigger_learning_material_comment_count'.

	// Fetch author details
	authorQuery := `
		SELECT COALESCE(u.full_name, ''), COALESCE(u.username, ''), COALESCE(u.avatar_key, ''),
		       p.institution_name, p.department_name
		FROM users u
		LEFT JOIN student_profiles p ON u.id = p.user_id
		WHERE u.id = $1
	`
	_ = tx.QueryRow(ctx, authorQuery, comment.UserID).Scan(
		&comment.Author.FullName,
		&comment.Author.Username,
		&comment.Author.AvatarURL,
		&comment.Author.InstitutionName,
		&comment.Author.DepartmentName,
	)
	comment.Author.ID = comment.UserID

	return tx.Commit(ctx)
}

func (r *learningRepository) ListComments(ctx context.Context, materialID uuid.UUID, callerID *uuid.UUID, limit, offset int) ([]*model.LearningComment, int64, error) {
	var total int64
	err := r.db.QueryRow(ctx, `SELECT COUNT(*) FROM learning_comments WHERE material_id = $1`, materialID).Scan(&total)
	if err != nil {
		return nil, 0, fmt.Errorf("count comments: %w", err)
	}
	if total == 0 {
		return []*model.LearningComment{}, 0, nil
	}

	query := `
		SELECT
			c.id, c.material_id, c.user_id, c.parent_id, c.content, c.likes_count, c.created_at, c.updated_at,
			COALESCE(u.full_name, ''), COALESCE(u.username, ''), COALESCE(u.avatar_key, ''),
			p.institution_name, p.department_name,
			CASE WHEN $2::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM learning_comment_likes lcl WHERE lcl.comment_id = c.id AND lcl.user_id = $2::uuid)
			ELSE FALSE END AS is_liked
		FROM learning_comments c
		JOIN users u ON c.user_id = u.id
		LEFT JOIN student_profiles p ON u.id = p.user_id
		WHERE c.material_id = $1
		ORDER BY c.created_at ASC
		LIMIT $3 OFFSET $4
	`
	rows, err := r.db.Query(ctx, query, materialID, callerID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("list comments query: %w", err)
	}
	defer rows.Close()

	var comments []*model.LearningComment
	for rows.Next() {
		cm := &model.LearningComment{}
		var authorFullName, authorUsername, authorAvatarKey string
		if err := rows.Scan(
			&cm.ID, &cm.MaterialID, &cm.UserID, &cm.ParentID, &cm.Content, &cm.LikesCount, &cm.CreatedAt, &cm.UpdatedAt,
			&authorFullName, &authorUsername, &authorAvatarKey,
			&cm.Author.InstitutionName, &cm.Author.DepartmentName,
			&cm.IsLiked,
		); err != nil {
			return nil, 0, fmt.Errorf("scan comment: %w", err)
		}
		cm.Author.ID = cm.UserID
		cm.Author.FullName = authorFullName
		cm.Author.Username = authorUsername
		cm.Author.AvatarURL = authorAvatarKey
		comments = append(comments, cm)
	}

	return comments, total, nil
}

func (r *learningRepository) ToggleCommentLike(ctx context.Context, commentID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return false, 0, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists bool
	err = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM learning_comment_likes WHERE comment_id = $1 AND user_id = $2)`, commentID, userID).Scan(&exists)
	if err != nil {
		return false, 0, fmt.Errorf("check comment like: %w", err)
	}

	var active bool
	if exists {
		_, err = tx.Exec(ctx, `DELETE FROM learning_comment_likes WHERE comment_id = $1 AND user_id = $2`, commentID, userID)
		if err != nil {
			return false, 0, fmt.Errorf("delete comment like: %w", err)
		}
		active = false
	} else {
		_, err = tx.Exec(ctx, `INSERT INTO learning_comment_likes (comment_id, user_id, created_at) VALUES ($1, $2, NOW())`, commentID, userID)
		if err != nil {
			return false, 0, fmt.Errorf("insert comment like: %w", err)
		}
		active = true
	}

	var totalCount int64
	err = tx.QueryRow(ctx, `SELECT likes_count FROM learning_comments WHERE id = $1`, commentID).Scan(&totalCount)
	if err != nil {
		return false, 0, fmt.Errorf("get new likes count: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return false, 0, fmt.Errorf("commit tx: %w", err)
	}

	return active, totalCount, nil
}

func connectionStatusSQL(callerExpr string) string {
	return fmt.Sprintf(`
			CASE WHEN %[1]s IS NOT NULL AND %[1]s <> m.user_id THEN
				COALESCE((
					SELECT CASE
						WHEN c.status = 'accepted' THEN 'connected'
						WHEN c.requester_id = %[1]s THEN 'pending_sent'
						ELSE 'pending_received'
					END
					FROM connections c
					WHERE LEAST(c.requester_id, c.recipient_id) = LEAST(%[1]s, m.user_id)
					  AND GREATEST(c.requester_id, c.recipient_id) = GREATEST(%[1]s, m.user_id)
					LIMIT 1
				), 'none')
			ELSE 'none' END AS connection_status`, callerExpr)
}
