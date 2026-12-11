package model

import (
	"time"

	"github.com/google/uuid"
)

// PostType defines the medium format of the post.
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

// PostCategory classifies educational and campus post purposes.
type PostCategory string

const (
	CategoryLectureNote  PostCategory = "lecture_note"
	CategoryPastExam     PostCategory = "past_exam"
	CategoryTextbook     PostCategory = "textbook"
	CategoryAssignment   PostCategory = "assignment"
	CategorySummary      PostCategory = "summary"
	CategoryReference    PostCategory = "reference"
	CategoryLabManual    PostCategory = "lab_manual"
	CategoryVideoLecture PostCategory = "video_lecture"
	CategoryOther        PostCategory = "other"
)

// PostStatus represents publication and moderation state.
type PostStatus string

const (
	StatusDraft     PostStatus = "draft"
	StatusPending   PostStatus = "pending"
	StatusPublished PostStatus = "published"
	StatusRejected  PostStatus = "rejected"
	StatusRemoved   PostStatus = "removed"
)

// Post mirrors the posts PostgreSQL schema (migration 006).
type Post struct {
	ID              uuid.UUID    `json:"id" db:"id"`
	UserID          uuid.UUID    `json:"user_id" db:"user_id"`
	PostType        PostType     `json:"post_type" db:"post_type"`
	Title           string       `json:"title" db:"title"`
	Description     *string      `json:"description,omitempty" db:"description"`
	Subject         *string      `json:"subject,omitempty" db:"subject"`
	Category        PostCategory `json:"category" db:"category"`
	StudyLevel      *string      `json:"study_level,omitempty" db:"study_level"`
	InstitutionID   *int64       `json:"institution_id,omitempty" db:"institution_id"`
	DepartmentID    *int64       `json:"department_id,omitempty" db:"department_id"`
	MediaKey        *string      `json:"media_key,omitempty" db:"media_key"`
	MediaName       *string      `json:"media_name,omitempty" db:"media_name"`
	MediaType       *string      `json:"media_type,omitempty" db:"media_type"`
	MediaSize       *int64       `json:"media_size,omitempty" db:"media_size"`
	ThumbnailKey    *string      `json:"thumbnail_key,omitempty" db:"thumbnail_key"`
	PageCount       *int         `json:"page_count,omitempty" db:"page_count"`
	DurationSeconds *int         `json:"duration_seconds,omitempty" db:"duration_seconds"`
	ExternalURL     *string      `json:"external_url,omitempty" db:"external_url"`
	IsPublic        bool         `json:"is_public" db:"is_public"`
	IsVerified      bool         `json:"is_verified" db:"is_verified"`
	Status          PostStatus   `json:"status" db:"status"`
	LikeCount       int64        `json:"like_count" db:"like_count"`
	BookmarkCount   int64        `json:"bookmark_count" db:"bookmark_count"`
	ShareCount      int64        `json:"share_count" db:"share_count"`
	CommentCount    int64        `json:"comment_count" db:"comment_count"`
	Tags            []string     `json:"tags" db:"tags"`
	CreatedAt       time.Time    `json:"created_at" db:"created_at"`
	UpdatedAt       time.Time    `json:"updated_at" db:"updated_at"`
}

// AuthorInfo provides public identity information for the post author.
type AuthorInfo struct {
	ID              uuid.UUID `json:"id"`
	FullName        string    `json:"full_name"`
	Username        string    `json:"username"`
	AvatarURL       string    `json:"avatar_url"`
	DepartmentName  *string   `json:"department_name,omitempty"`
	InstitutionName *string   `json:"institution_name,omitempty"`
}

// PostDetail combines the core post with author details and caller interaction states.
type PostDetail struct {
	Post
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

// PostComment represents a comment or reply on a post.
type PostComment struct {
	ID         uuid.UUID  `json:"id" db:"id"`
	PostID     uuid.UUID  `json:"post_id" db:"post_id"`
	UserID     uuid.UUID  `json:"user_id" db:"user_id"`
	ParentID   *uuid.UUID `json:"parent_id,omitempty" db:"parent_id"`
	Content    string     `json:"content" db:"content"`
	LikesCount int64      `json:"likes_count" db:"likes_count"`
	IsLiked    bool       `json:"is_liked"`
	Author     AuthorInfo `json:"author"`
	CreatedAt  time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at" db:"updated_at"`
}
