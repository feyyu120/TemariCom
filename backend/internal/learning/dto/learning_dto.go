package dto

import (
	"time"

	"TemariCom/internal/learning/model"

	"github.com/google/uuid"
)

// CreateLearningMaterialRequest handles input payload when uploading/sharing a learning resource.
type CreateLearningMaterialRequest struct {
	PostType         string   `json:"post_type" validate:"required,oneof=pdf document photo video audio link other"`
	Title            string   `json:"title" validate:"required,min=1,max=250"`
	Description      *string  `json:"description" validate:"omitempty,max=5000"`
	Subject          *string  `json:"subject" validate:"omitempty,max=120"`
	MaterialCategory string   `json:"material_category" validate:"required,oneof=lecture_note past_exam textbook assignment summary reference lab_manual video_lecture other"`
	StudyLevel       *string  `json:"study_level" validate:"omitempty,oneof=freshman sophomore junior senior remedial postgraduate highschool other"`
	InstitutionID    *int64   `json:"institution_id" validate:"omitempty,gt=0"`
	DepartmentID     *int64   `json:"department_id" validate:"omitempty,gt=0"`
	MediaKey         *string  `json:"media_key" validate:"omitempty"`
	MediaName        *string  `json:"media_name" validate:"omitempty,max=255"`
	MediaType        *string  `json:"media_type" validate:"omitempty,max=100"`
	MediaSize        *int64   `json:"media_size" validate:"omitempty,gte=0"`
	ThumbnailKey     *string  `json:"thumbnail_key" validate:"omitempty"`
	PageCount        *int     `json:"page_count" validate:"omitempty,gte=0"`
	DurationSeconds  *int     `json:"duration_seconds" validate:"omitempty,gte=0"`
	ExternalURL      *string  `json:"external_url" validate:"omitempty,url"`
	Status           *string  `json:"status" validate:"omitempty,oneof=draft pending published rejected removed"`
	Tags             []string `json:"tags" validate:"omitempty,max=20"`
	IsPublic         *bool    `json:"is_public"`
}

// UpdateLearningMaterialRequest handles modifications to an existing material by its author.
type UpdateLearningMaterialRequest struct {
	Title            *string   `json:"title" validate:"omitempty,min=1,max=250"`
	Description      *string   `json:"description" validate:"omitempty,max=5000"`
	Subject          *string   `json:"subject" validate:"omitempty,max=120"`
	MaterialCategory *string   `json:"material_category" validate:"omitempty,oneof=lecture_note past_exam textbook assignment summary reference lab_manual video_lecture other"`
	StudyLevel       *string   `json:"study_level" validate:"omitempty,oneof=freshman sophomore junior senior remedial postgraduate highschool other"`
	InstitutionID    *int64    `json:"institution_id" validate:"omitempty,gt=0"`
	DepartmentID     *int64    `json:"department_id" validate:"omitempty,gt=0"`
	MediaKey         *string   `json:"media_key" validate:"omitempty"`
	MediaName        *string   `json:"media_name" validate:"omitempty,max=255"`
	MediaType        *string   `json:"media_type" validate:"omitempty,max=100"`
	MediaSize        *int64    `json:"media_size" validate:"omitempty,gte=0"`
	ThumbnailKey     *string   `json:"thumbnail_key" validate:"omitempty"`
	PageCount        *int      `json:"page_count" validate:"omitempty,gte=0"`
	DurationSeconds  *int      `json:"duration_seconds" validate:"omitempty,gte=0"`
	ExternalURL      *string   `json:"external_url" validate:"omitempty,url"`
	Status           *string   `json:"status" validate:"omitempty,oneof=draft pending published rejected removed"`
	Tags             *[]string `json:"tags" validate:"omitempty,max=20"`
	IsPublic         *bool     `json:"is_public"`
}

// ListLearningMaterialsFilter captures all query parameters for browsing, filtering, and full-text searching.
type ListLearningMaterialsFilter struct {
	Query            string     `query:"query"`
	PostType         string     `query:"post_type"`
	MaterialCategory string     `query:"material_category"`
	Subject          string     `query:"subject"`
	StudyLevel       string     `query:"study_level"`
	InstitutionID    *int64     `query:"institution_id"`
	DepartmentID     *int64     `query:"department_id"`
	UserID           *uuid.UUID `query:"user_id"`
	Status           string     `query:"status"` // "published", "draft", "pending", "all"
	BookmarkedOnly   bool       `query:"bookmarked_only"`
	LikedOnly        bool       `query:"liked_only"`
	SortBy           string     `query:"sort_by"` // "relevance", "newest", "popular", "likes"
	Page             int        `query:"page"`
	Limit            int        `query:"limit"`
}

// GenerateUploadURLRequest handles pre-signing requests before direct Cloudflare R2 uploads.
type GenerateUploadURLRequest struct {
	FileName    string `json:"file_name" validate:"required,min=1,max=255"`
	ContentType string `json:"content_type" validate:"required"`
	FileSize    *int64 `json:"file_size" validate:"omitempty,gte=0"`
}

// GenerateUploadURLResponse returns the secure presigned upload endpoint and generated storage key.
type GenerateUploadURLResponse struct {
	UploadURL        string `json:"upload_url"`
	MediaKey         string `json:"media_key"`
	PublicURL        string `json:"public_url"`
	ExpiresInSeconds int    `json:"expires_in_seconds"`
}

// ToggleInteractionResponse represents like/bookmark toggle state.
type ToggleInteractionResponse struct {
	Active     bool  `json:"active"`
	TotalCount int64 `json:"total_count"`
}

// LearningMaterialResponse represents a single item response envelope.
type LearningMaterialResponse struct {
	ID                uuid.UUID              `json:"id"`
	UserID            uuid.UUID              `json:"user_id"`
	PostType          model.PostType         `json:"post_type"`
	Title             string                 `json:"title"`
	Description       *string                `json:"description,omitempty"`
	Subject           *string                `json:"subject,omitempty"`
	MaterialCategory  model.MaterialCategory `json:"material_category"`
	StudyLevel        *string                `json:"study_level,omitempty"`
	InstitutionID     *int64                 `json:"institution_id,omitempty"`
	InstitutionName   *string                `json:"institution_name,omitempty"`
	DepartmentID      *int64                 `json:"department_id,omitempty"`
	DepartmentName    *string                `json:"department_name,omitempty"`
	MediaKey          *string                `json:"media_key,omitempty"`
	MediaURL          string                 `json:"media_url"`
	MediaName         *string                `json:"media_name,omitempty"`
	MediaType         *string                `json:"media_type,omitempty"`
	MediaSize         *int64                 `json:"media_size,omitempty"`
	ThumbnailKey      *string                `json:"thumbnail_key,omitempty"`
	ThumbnailURL      *string                `json:"thumbnail_url,omitempty"`
	PageCount         *int                   `json:"page_count,omitempty"`
	DurationSeconds   *int                   `json:"duration_seconds,omitempty"`
	ExternalURL       *string                `json:"external_url,omitempty"`
	IsPublic          bool                   `json:"is_public"`
	IsVerified        bool                   `json:"is_verified"`
	Status            model.MaterialStatus   `json:"status"`
	LikeCount         int64                  `json:"like_count"`
	BookmarkCount     int64                  `json:"bookmark_count"`
	ShareCount        int64                  `json:"share_count"`
	CommentCount      int64                  `json:"comment_count"`
	Tags              []string               `json:"tags"`
	Author            model.AuthorInfo       `json:"author"`
	IsLikedByCaller   bool                   `json:"is_liked_by_caller"`
	IsBookmarkedByMe  bool                   `json:"is_bookmarked_by_me"`
	IsFollowingAuthor bool                   `json:"is_following_author"`
	ConnectionStatus  string                 `json:"connection_status"`
	CreatedAt         time.Time              `json:"created_at"`
	UpdatedAt         time.Time              `json:"updated_at"`
}

// PaginatedLearningMaterialsResponse envelopes list queries.
type PaginatedLearningMaterialsResponse struct {
	Data       []*LearningMaterialResponse `json:"data"`
	Total      int64                       `json:"total"`
	Page       int                         `json:"page"`
	Limit      int                         `json:"limit"`
	TotalPages int                         `json:"total_pages"`
}

// CreateCommentRequest represents the payload to post a comment on a learning material.
type CreateCommentRequest struct {
	Content  string     `json:"content" validate:"required,min=1,max=2000"`
	ParentID *uuid.UUID `json:"parent_id,omitempty"`
}

// CommentResponse represents a comment on a learning material.
type CommentResponse struct {
	ID         uuid.UUID        `json:"id"`
	MaterialID uuid.UUID        `json:"material_id"`
	UserID     uuid.UUID        `json:"user_id"`
	ParentID   *uuid.UUID       `json:"parent_id,omitempty"`
	Content    string           `json:"content"`
	LikesCount int64            `json:"likes_count"`
	IsLiked    bool             `json:"is_liked"`
	Author     model.AuthorInfo `json:"author"`
	CreatedAt  time.Time        `json:"created_at"`
	UpdatedAt  time.Time        `json:"updated_at"`
}

// PaginatedCommentsResponse envelopes comment list queries.
type PaginatedCommentsResponse struct {
	Data       []*CommentResponse `json:"data"`
	Total      int64              `json:"total"`
	Page       int                `json:"page"`
	Limit      int                `json:"limit"`
	TotalPages int                `json:"total_pages"`
}
