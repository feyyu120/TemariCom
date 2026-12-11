package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"TemariCom/internal/modules/post/dto"
	"TemariCom/internal/modules/post/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrNotFound     = errors.New("post not found")
	ErrUnauthorized = errors.New("unauthorized to modify this post")
	ErrInvalidInput = errors.New("invalid post input")
)

type PostRepository interface {
	Create(ctx context.Context, item *model.Post) error
	GetByID(ctx context.Context, id uuid.UUID, callerID *uuid.UUID) (*model.PostDetail, error)
	List(ctx context.Context, filter dto.ListPostsFilter, callerID *uuid.UUID) ([]*model.PostDetail, int64, error)
	Update(ctx context.Context, item *model.Post) error
	Delete(ctx context.Context, id uuid.UUID, userID uuid.UUID) error
	ToggleLike(ctx context.Context, postID uuid.UUID, userID uuid.UUID) (bool, int64, error)
	ToggleBookmark(ctx context.Context, postID uuid.UUID, userID uuid.UUID) (bool, int64, error)
	GetDistinctSubjects(ctx context.Context, limit int) ([]string, error)
	ListComments(ctx context.Context, postID uuid.UUID, callerID *uuid.UUID, limit, offset int) ([]*model.PostComment, int64, error)
	CreateComment(ctx context.Context, comment *model.PostComment) error
	ToggleCommentLike(ctx context.Context, commentID uuid.UUID, userID uuid.UUID) (bool, int64, error)
}

type postRepository struct {
	db *pgxpool.Pool
}

func NewPostRepository(db *pgxpool.Pool) PostRepository {
	return &postRepository{db: db}
}

func (r *postRepository) Create(ctx context.Context, item *model.Post) error {
	query := `
		INSERT INTO posts (
			id, user_id, post_type, title, description,
			subject, category, study_level,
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
		string(item.Category),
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

func (r *postRepository) GetByID(ctx context.Context, id uuid.UUID, callerID *uuid.UUID) (*model.PostDetail, error) {
	query := `
		SELECT
			p.id, p.user_id, p.post_type, p.title, p.description,
			p.subject, p.category, p.study_level,
			p.institution_id, p.department_id, p.media_key, p.media_name,
			p.media_type, p.media_size, p.thumbnail_key, p.page_count,
			p.duration_seconds, p.external_url, p.is_public, p.is_verified,
			p.status, p.like_count, p.bookmark_count, p.share_count, p.comment_count,
			p.tags, p.created_at, p.updated_at,
			COALESCE(u.full_name, ''),
			COALESCE(u.username, ''),
			COALESCE(u.avatar_key, ''),
			inst.name AS institution_name,
			dept.name AS department_name,
			CASE WHEN $2::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = $2::uuid)
			ELSE FALSE END AS is_liked_by_caller,
			CASE WHEN $2::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM post_bookmarks pb WHERE pb.post_id = p.id AND pb.user_id = $2::uuid)
			ELSE FALSE END AS is_bookmarked_by_me,
			` + isFollowingAuthorSQL("$2::uuid") + `,
			` + connectionStatusSQL("$2::uuid") + `
		FROM posts p
		JOIN users u ON p.user_id = u.id
		LEFT JOIN institutions inst ON p.institution_id = inst.id
		LEFT JOIN departments dept ON p.department_id = dept.id
		WHERE p.id = $1
	`

	detail := &model.PostDetail{}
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
		return nil, fmt.Errorf("query post: %w", err)
	}

	detail.PostType = model.PostType(postTypeStr)
	detail.Category = model.PostCategory(categoryStr)
	detail.Status = model.PostStatus(statusStr)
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

func (r *postRepository) List(
	ctx context.Context,
	filter dto.ListPostsFilter,
	callerID *uuid.UUID,
) ([]*model.PostDetail, int64, error) {
	var conditions []string
	var whereArgs []any
	argIndex := 1

	// Status & Visibility filter:
	isQueryingOwn := filter.UserID != nil && callerID != nil && *filter.UserID == *callerID

	if filter.Status != "" && filter.Status != "all" {
		conditions = append(conditions, fmt.Sprintf("p.status = $%d", argIndex))
		whereArgs = append(whereArgs, filter.Status)
		argIndex++
	} else if isQueryingOwn {
		conditions = append(conditions, "p.status <> 'removed'")
	} else {
		// Public feeds only show published & public posts
		conditions = append(conditions, "p.status = 'published'", "p.is_public = TRUE")
	}

	if filter.UserID != nil {
		conditions = append(conditions, fmt.Sprintf("p.user_id = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.UserID)
		argIndex++
	}

	if filter.PostType != "" {
		conditions = append(conditions, fmt.Sprintf("p.post_type = $%d", argIndex))
		whereArgs = append(whereArgs, filter.PostType)
		argIndex++
	}

	if filter.Category != "" {
		conditions = append(conditions, fmt.Sprintf("p.category = $%d", argIndex))
		whereArgs = append(whereArgs, filter.Category)
		argIndex++
	}

	if filter.Subject != "" {
		conditions = append(conditions, fmt.Sprintf("p.subject ILIKE $%d", argIndex))
		whereArgs = append(whereArgs, "%"+strings.TrimSpace(filter.Subject)+"%")
		argIndex++
	}

	if filter.StudyLevel != "" {
		conditions = append(conditions, fmt.Sprintf("p.study_level = $%d", argIndex))
		whereArgs = append(whereArgs, filter.StudyLevel)
		argIndex++
	}

	if filter.InstitutionID != nil && *filter.InstitutionID > 0 {
		conditions = append(conditions, fmt.Sprintf("p.institution_id = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.InstitutionID)
		argIndex++
	}

	if filter.DepartmentID != nil && *filter.DepartmentID > 0 {
		conditions = append(conditions, fmt.Sprintf("p.department_id = $%d", argIndex))
		whereArgs = append(whereArgs, *filter.DepartmentID)
		argIndex++
	}

	if filter.BookmarkedOnly && callerID != nil {
		conditions = append(conditions, fmt.Sprintf("EXISTS (SELECT 1 FROM post_bookmarks pb WHERE pb.post_id = p.id AND pb.user_id = $%d)", argIndex))
		whereArgs = append(whereArgs, *callerID)
		argIndex++
	}

	if filter.LikedOnly && callerID != nil {
		conditions = append(conditions, fmt.Sprintf("EXISTS (SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = $%d)", argIndex))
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
			p.search_vector @@ websearch_to_tsquery('english', $%d)
			OR p.title ILIKE '%%' || $%d || '%%'
			OR p.subject ILIKE '%%' || $%d || '%%'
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
		FROM posts p
		%s
	`, whereClause)

	var total int64
	if err := r.db.QueryRow(ctx, countQuery, whereArgs...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count posts: %w", err)
	}

	if total == 0 {
		return []*model.PostDetail{}, 0, nil
	}

	// 2. Determine Sorting
	var orderByClause string
	switch filter.SortBy {
	case "popular":
		orderByClause = "ORDER BY (p.like_count * 2 + p.bookmark_count) DESC, p.created_at DESC"
	case "likes":
		orderByClause = "ORDER BY p.like_count DESC, p.created_at DESC"
	case "newest":
		orderByClause = "ORDER BY p.created_at DESC"
	case "relevance":
		if hasSearch {
			orderByClause = fmt.Sprintf("ORDER BY ts_rank_cd(p.search_vector, websearch_to_tsquery('english', $%d)) DESC, p.like_count DESC, p.created_at DESC", searchQueryParamIdx)
		} else {
			orderByClause = "ORDER BY p.created_at DESC"
		}
	default:
		if hasSearch {
			orderByClause = fmt.Sprintf("ORDER BY ts_rank_cd(p.search_vector, websearch_to_tsquery('english', $%d)) DESC, p.created_at DESC", searchQueryParamIdx)
		} else {
			orderByClause = "ORDER BY p.created_at DESC"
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
			p.id, p.user_id, p.post_type, p.title, p.description,
			p.subject, p.category, p.study_level,
			p.institution_id, p.department_id, p.media_key, p.media_name,
			p.media_type, p.media_size, p.thumbnail_key, p.page_count,
			p.duration_seconds, p.external_url, p.is_public, p.is_verified,
			p.status, p.like_count, p.bookmark_count, p.share_count, p.comment_count,
			p.tags, p.created_at, p.updated_at,
			COALESCE(u.full_name, ''),
			COALESCE(u.username, ''),
			COALESCE(u.avatar_key, ''),
			inst.name AS institution_name,
			dept.name AS department_name,
			CASE WHEN $%d::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = $%d::uuid)
			ELSE FALSE END AS is_liked_by_caller,
			CASE WHEN $%d::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM post_bookmarks pb WHERE pb.post_id = p.id AND pb.user_id = $%d::uuid)
			ELSE FALSE END AS is_bookmarked_by_me,
			%s,
			%s
		FROM posts p
		JOIN users u ON p.user_id = u.id
		LEFT JOIN institutions inst ON p.institution_id = inst.id
		LEFT JOIN departments dept ON p.department_id = dept.id
		%s
		%s
		LIMIT $%d OFFSET $%d
	`, callerParamIdx, callerParamIdx, callerParamIdx, callerParamIdx, isFollowingAuthorSQL(fmt.Sprintf("$%d::uuid", callerParamIdx)), connectionStatusSQL(fmt.Sprintf("$%d::uuid", callerParamIdx)), whereClause, orderByClause, limitParamIdx, offsetParamIdx)

	rows, err := r.db.Query(ctx, selectQuery, selectArgs...)
	if err != nil {
		return nil, 0, fmt.Errorf("list posts: %w", err)
	}
	defer rows.Close()

	var results []*model.PostDetail
	for rows.Next() {
		detail := &model.PostDetail{}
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
			return nil, 0, fmt.Errorf("scan post: %w", err)
		}

		detail.PostType = model.PostType(postTypeStr)
		detail.Category = model.PostCategory(categoryStr)
		detail.Status = model.PostStatus(statusStr)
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
		return nil, 0, fmt.Errorf("iterate posts: %w", err)
	}

	return results, total, nil
}

func (r *postRepository) Update(ctx context.Context, item *model.Post) error {
	query := `
		UPDATE posts SET
			title = $1,
			description = $2,
			subject = $3,
			category = $4,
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
		string(item.Category),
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
		return fmt.Errorf("update post: %w", err)
	}

	if result.RowsAffected() == 0 {
		return ErrNotFound
	}

	return nil
}

func (r *postRepository) Delete(ctx context.Context, id uuid.UUID, userID uuid.UUID) error {
	query := `DELETE FROM posts WHERE id = $1 AND user_id = $2`
	result, err := r.db.Exec(ctx, query, id, userID)
	if err != nil {
		return fmt.Errorf("delete post: %w", err)
	}
	if result.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *postRepository) ToggleLike(ctx context.Context, postID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return false, 0, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists bool
	checkQuery := `SELECT EXISTS(SELECT 1 FROM post_likes WHERE post_id = $1 AND user_id = $2)`
	if err := tx.QueryRow(ctx, checkQuery, postID, userID).Scan(&exists); err != nil {
		return false, 0, fmt.Errorf("check like: %w", err)
	}

	var active bool
	if exists {
		if _, err := tx.Exec(ctx, `DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2`, postID, userID); err != nil {
			return false, 0, fmt.Errorf("delete like: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE posts SET like_count = GREATEST(like_count - 1, 0) WHERE id = $1`, postID); err != nil {
			return false, 0, fmt.Errorf("decrement like_count: %w", err)
		}
		active = false
	} else {
		if _, err := tx.Exec(ctx, `INSERT INTO post_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, postID, userID); err != nil {
			return false, 0, fmt.Errorf("insert like: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE posts SET like_count = like_count + 1 WHERE id = $1`, postID); err != nil {
			return false, 0, fmt.Errorf("increment like_count: %w", err)
		}
		active = true
	}

	var newCount int64
	if err := tx.QueryRow(ctx, `SELECT like_count FROM posts WHERE id = $1`, postID).Scan(&newCount); err != nil {
		return false, 0, fmt.Errorf("fetch like_count: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return false, 0, fmt.Errorf("commit tx: %w", err)
	}

	return active, newCount, nil
}

func (r *postRepository) ToggleBookmark(ctx context.Context, postID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return false, 0, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists bool
	checkQuery := `SELECT EXISTS(SELECT 1 FROM post_bookmarks WHERE post_id = $1 AND user_id = $2)`
	if err := tx.QueryRow(ctx, checkQuery, postID, userID).Scan(&exists); err != nil {
		return false, 0, fmt.Errorf("check bookmark: %w", err)
	}

	var active bool
	if exists {
		if _, err := tx.Exec(ctx, `DELETE FROM post_bookmarks WHERE post_id = $1 AND user_id = $2`, postID, userID); err != nil {
			return false, 0, fmt.Errorf("delete bookmark: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE posts SET bookmark_count = GREATEST(bookmark_count - 1, 0) WHERE id = $1`, postID); err != nil {
			return false, 0, fmt.Errorf("decrement bookmark_count: %w", err)
		}
		active = false
	} else {
		if _, err := tx.Exec(ctx, `INSERT INTO post_bookmarks (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, postID, userID); err != nil {
			return false, 0, fmt.Errorf("insert bookmark: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE posts SET bookmark_count = bookmark_count + 1 WHERE id = $1`, postID); err != nil {
			return false, 0, fmt.Errorf("increment bookmark_count: %w", err)
		}
		active = true
	}

	var newCount int64
	if err := tx.QueryRow(ctx, `SELECT bookmark_count FROM posts WHERE id = $1`, postID).Scan(&newCount); err != nil {
		return false, 0, fmt.Errorf("fetch bookmark_count: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return false, 0, fmt.Errorf("commit tx: %w", err)
	}

	return active, newCount, nil
}

func (r *postRepository) GetDistinctSubjects(ctx context.Context, limit int) ([]string, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}

	query := `
		SELECT subject, COUNT(*) AS count
		FROM posts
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

func (r *postRepository) CreateComment(ctx context.Context, comment *model.PostComment) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	insertQuery := `
		INSERT INTO post_comments (id, post_id, user_id, parent_id, content, likes_count, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, 0, NOW(), NOW())
		RETURNING created_at, updated_at
	`
	if comment.ID == uuid.Nil {
		comment.ID = uuid.New()
	}
	err = tx.QueryRow(ctx, insertQuery, comment.ID, comment.PostID, comment.UserID, comment.ParentID, comment.Content).
		Scan(&comment.CreatedAt, &comment.UpdatedAt)
	if err != nil {
		return fmt.Errorf("insert comment: %w", err)
	}

	// Note: posts.comment_count is automatically incremented
	// by the PostgreSQL trigger 'trigger_post_comment_count'.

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

func (r *postRepository) ListComments(ctx context.Context, postID uuid.UUID, callerID *uuid.UUID, limit, offset int) ([]*model.PostComment, int64, error) {
	var total int64
	err := r.db.QueryRow(ctx, `SELECT COUNT(*) FROM post_comments WHERE post_id = $1`, postID).Scan(&total)
	if err != nil {
		return nil, 0, fmt.Errorf("count comments: %w", err)
	}
	if total == 0 {
		return []*model.PostComment{}, 0, nil
	}

	query := `
		SELECT
			c.id, c.post_id, c.user_id, c.parent_id, c.content, c.likes_count, c.created_at, c.updated_at,
			COALESCE(u.full_name, ''), COALESCE(u.username, ''), COALESCE(u.avatar_key, ''),
			p.institution_name, p.department_name,
			CASE WHEN $2::uuid IS NOT NULL THEN
				EXISTS(SELECT 1 FROM post_comment_likes pcl WHERE pcl.comment_id = c.id AND pcl.user_id = $2::uuid)
			ELSE FALSE END AS is_liked
		FROM post_comments c
		JOIN users u ON c.user_id = u.id
		LEFT JOIN student_profiles p ON u.id = p.user_id
		WHERE c.post_id = $1
		ORDER BY c.created_at ASC
		LIMIT $3 OFFSET $4
	`
	rows, err := r.db.Query(ctx, query, postID, callerID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("list comments query: %w", err)
	}
	defer rows.Close()

	var comments []*model.PostComment
	for rows.Next() {
		cm := &model.PostComment{}
		var authorFullName, authorUsername, authorAvatarKey string
		if err := rows.Scan(
			&cm.ID, &cm.PostID, &cm.UserID, &cm.ParentID, &cm.Content, &cm.LikesCount, &cm.CreatedAt, &cm.UpdatedAt,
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

func (r *postRepository) ToggleCommentLike(ctx context.Context, commentID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return false, 0, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists bool
	err = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM post_comment_likes WHERE comment_id = $1 AND user_id = $2)`, commentID, userID).Scan(&exists)
	if err != nil {
		return false, 0, fmt.Errorf("check comment like: %w", err)
	}

	var active bool
	if exists {
		_, err = tx.Exec(ctx, `DELETE FROM post_comment_likes WHERE comment_id = $1 AND user_id = $2`, commentID, userID)
		if err != nil {
			return false, 0, fmt.Errorf("delete comment like: %w", err)
		}
		active = false
	} else {
		_, err = tx.Exec(ctx, `INSERT INTO post_comment_likes (comment_id, user_id, created_at) VALUES ($1, $2, NOW())`, commentID, userID)
		if err != nil {
			return false, 0, fmt.Errorf("insert comment like: %w", err)
		}
		active = true
	}

	var totalCount int64
	err = tx.QueryRow(ctx, `SELECT likes_count FROM post_comments WHERE id = $1`, commentID).Scan(&totalCount)
	if err != nil {
		return false, 0, fmt.Errorf("get new likes count: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return false, 0, fmt.Errorf("commit tx: %w", err)
	}

	return active, totalCount, nil
}

func isFollowingAuthorSQL(callerExpr string) string {
	return fmt.Sprintf(`
			CASE WHEN %[1]s IS NOT NULL AND %[1]s <> p.user_id THEN
				EXISTS(
					SELECT 1 FROM connections c
					WHERE LEAST(c.requester_id, c.recipient_id) = LEAST(%[1]s, p.user_id)
					  AND GREATEST(c.requester_id, c.recipient_id) = GREATEST(%[1]s, p.user_id)
					  AND (c.status = 'accepted' OR (c.status = 'pending' AND c.requester_id = %[1]s))
				)
			ELSE FALSE END AS is_following_author`, callerExpr)
}

func connectionStatusSQL(callerExpr string) string {
	return fmt.Sprintf(`
			CASE WHEN %[1]s IS NOT NULL AND %[1]s <> p.user_id THEN
				COALESCE((
					SELECT CASE
						WHEN c.status = 'accepted' THEN 'connected'
						WHEN c.requester_id = %[1]s THEN 'pending_sent'
						ELSE 'pending_received'
					END
					FROM connections c
					WHERE LEAST(c.requester_id, c.recipient_id) = LEAST(%[1]s, p.user_id)
					  AND GREATEST(c.requester_id, c.recipient_id) = GREATEST(%[1]s, p.user_id)
					LIMIT 1
				), 'none')
			ELSE 'none' END AS connection_status`, callerExpr)
}
