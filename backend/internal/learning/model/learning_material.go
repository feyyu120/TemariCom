package model

import (
	"time"

	"github.com/google/uuid"
)

// PostType defines the medium format of the learning material.
type PostType string

const (
	PostTypePDF      PostType = "pdf"
	PostTypeDocument PostType = "document"
	PostTypePhoto    PostType = "photo"
	PostTypeVideo    PostType = "video"
	PostTypeAudio    PostType = "audio"
	PostTypeLink     PostType = "link"
	PostTypeOther    PostType = "other"
)

// MaterialCategory classifies educational purposes.
type MaterialCategory string

const (
	CategoryLectureNote  MaterialCategory = "lecture_note"
	CategoryPastExam     MaterialCategory = "past_exam"
	CategoryTextbook     MaterialCategory = "textbook"
	CategoryAssignment   MaterialCategory = "assignment"
	CategorySummary      MaterialCategory = "summary"
	CategoryReference    MaterialCategory = "reference"
	CategoryLabManual    MaterialCategory = "lab_manual"
	CategoryVideoLecture MaterialCategory = "video_lecture"
	CategoryOther        MaterialCategory = "other"
)

// MaterialStatus represents publication and moderation state.
type MaterialStatus string

const (
	StatusDraft     MaterialStatus = "draft"
	StatusPending   MaterialStatus = "pending"
	StatusPublished MaterialStatus = "published"
	StatusRejected  MaterialStatus = "rejected"
	StatusRemoved   MaterialStatus = "removed"
)

// LearningMaterial mirrors the updated learning_materials PostgreSQL schema (migration 006).
type LearningMaterial struct {
	ID               uuid.UUID        `json:"id" db:"id"`
	UserID           uuid.UUID        `json:"user_id" db:"user_id"`
	PostType         PostType         `json:"post_type" db:"post_type"`
	Title            string           `json:"title" db:"title"`
	Description      *string          `json:"description,omitempty" db:"description"`
	Subject          *string          `json:"subject,omitempty" db:"subject"`
	MaterialCategory MaterialCategory `json:"material_category" db:"material_category"`
	StudyLevel       *string          `json:"study_level,omitempty" db:"study_level"`
	InstitutionID    *int64           `json:"institution_id,omitempty" db:"institution_id"`
	DepartmentID     *int64           `json:"department_id,omitempty" db:"department_id"`
	MediaKey         *string          `json:"media_key,omitempty" db:"media_key"`
	MediaName        *string          `json:"media_name,omitempty" db:"media_name"`
	MediaType        *string          `json:"media_type,omitempty" db:"media_type"`
	MediaSize        *int64           `json:"media_size,omitempty" db:"media_size"`
	ThumbnailKey     *string          `json:"thumbnail_key,omitempty" db:"thumbnail_key"`
	PageCount        *int             `json:"page_count,omitempty" db:"page_count"`
	DurationSeconds  *int             `json:"duration_seconds,omitempty" db:"duration_seconds"`
	ExternalURL      *string          `json:"external_url,omitempty" db:"external_url"`
	IsPublic         bool             `json:"is_public" db:"is_public"`
	IsVerified       bool             `json:"is_verified" db:"is_verified"`
	Status           MaterialStatus   `json:"status" db:"status"`
	LikeCount        int64            `json:"like_count" db:"like_count"`
	BookmarkCount    int64            `json:"bookmark_count" db:"bookmark_count"`
	ShareCount       int64            `json:"share_count" db:"share_count"`
	CommentCount     int64            `json:"comment_count" db:"comment_count"`
	Tags             []string         `json:"tags" db:"tags"`
	CreatedAt        time.Time        `json:"created_at" db:"created_at"`
	UpdatedAt        time.Time        `json:"updated_at" db:"updated_at"`
}

// AuthorInfo provides public identity information for the student/tutor who uploaded the material.
type AuthorInfo struct {
	ID              uuid.UUID `json:"id"`
	FullName        string    `json:"full_name"`
	Username        string    `json:"username"`
	AvatarURL       string    `json:"avatar_url"`
	DepartmentName  *string   `json:"department_name,omitempty"`
	InstitutionName *string   `json:"institution_name,omitempty"`
}

// LearningMaterialDetail combines the core material with author details and caller interaction states.
type LearningMaterialDetail struct {
	LearningMaterial
	MediaURL          string     `json:"media_url"`
	ThumbnailURL      *string    `json:"thumbnail_url,omitempty"`
	Author            AuthorInfo `json:"author"`
	InstitutionName   *string    `json:"institution_name,omitempty"`
	DepartmentName    *string    `json:"department_name,omitempty"`
	IsLikedByCaller   bool       `json:"is_liked_by_caller"`
	IsBookmarkedByMe  bool       `json:"is_bookmarked_by_me"`
	IsFollowingAuthor bool       `json:"is_following_author"`
	ConnectionStatus  string     `json:"connection_status"`
}

// LearningComment represents a comment or reply on a learning material.
type LearningComment struct {
	ID         uuid.UUID  `json:"id" db:"id"`
	MaterialID uuid.UUID  `json:"material_id" db:"material_id"`
	UserID     uuid.UUID  `json:"user_id" db:"user_id"`
	ParentID   *uuid.UUID `json:"parent_id,omitempty" db:"parent_id"`
	Content    string     `json:"content" db:"content"`
	LikesCount int64      `json:"likes_count" db:"likes_count"`
	IsLiked    bool       `json:"is_liked"`
	Author     AuthorInfo `json:"author"`
	CreatedAt  time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at" db:"updated_at"`
}
