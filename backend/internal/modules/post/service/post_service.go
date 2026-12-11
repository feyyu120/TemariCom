package service

import (
	"context"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"strings"

	"TemariCom/internal/modules/post/dto"
	"TemariCom/internal/modules/post/model"
	"TemariCom/internal/modules/post/repository"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

var (
	ErrValidationFailed    = errors.New("validation failed")
	ErrPermissionDenied    = errors.New("you do not have permission to perform this action")
	ErrInvalidPostType     = errors.New("invalid post type")
	ErrInvalidCategory     = errors.New("invalid post category")
	ErrInvalidStatus       = errors.New("invalid post status")
	ErrMediaKeyRequired    = errors.New("media key is required for uploaded file posts")
	ErrExternalURLRequired = errors.New("external url is required for link posts")
	ErrTitleRequired       = errors.New("title is required (min 1 character)")
	ErrUnsupportedFile     = errors.New("unsupported file format or content type")
)

type PostService interface {
	CreatePost(ctx context.Context, userID uuid.UUID, req dto.CreatePostRequest) (*model.PostDetail, error)
	GetPost(ctx context.Context, id uuid.UUID, callerID *uuid.UUID) (*model.PostDetail, error)
	ListPosts(ctx context.Context, filter dto.ListPostsFilter, callerID *uuid.UUID) ([]*model.PostDetail, int64, error)
	UpdatePost(ctx context.Context, id uuid.UUID, userID uuid.UUID, req dto.UpdatePostRequest) (*model.PostDetail, error)
	DeletePost(ctx context.Context, id uuid.UUID, userID uuid.UUID) error
	ToggleLike(ctx context.Context, postID uuid.UUID, userID uuid.UUID) (*dto.ToggleInteractionResponse, error)
	ToggleBookmark(ctx context.Context, postID uuid.UUID, userID uuid.UUID) (*dto.ToggleInteractionResponse, error)
	GenerateUploadURL(ctx context.Context, userID uuid.UUID, req dto.GenerateUploadURLRequest) (*dto.GenerateUploadURLResponse, error)
	UploadDirect(ctx context.Context, userID uuid.UUID, filename string, contentType string, reader io.Reader, size int64) (string, string, error)
	GetPopularSubjects(ctx context.Context) ([]string, error)
	CreateComment(ctx context.Context, userID uuid.UUID, postID uuid.UUID, req dto.CreateCommentRequest) (*dto.CommentResponse, error)
	ListComments(ctx context.Context, postID uuid.UUID, callerID *uuid.UUID, page, limit int) (*dto.PaginatedCommentsResponse, error)
	ToggleCommentLike(ctx context.Context, commentID uuid.UUID, userID uuid.UUID) (*dto.ToggleInteractionResponse, error)
}

type postService struct {
	repo      repository.PostRepository
	r2Storage *storage.R2Client
}

func NewPostService(repo repository.PostRepository, r2Storage *storage.R2Client) PostService {
	return &postService{
		repo:      repo,
		r2Storage: r2Storage,
	}
}

func (s *postService) CreatePost(
	ctx context.Context,
	userID uuid.UUID,
	req dto.CreatePostRequest,
) (*model.PostDetail, error) {
	title := strings.TrimSpace(req.Title)
	if len(title) < 1 || len(title) > 250 {
		return nil, ErrTitleRequired
	}

	postType := model.PostType(strings.ToLower(strings.TrimSpace(req.PostType)))
	switch postType {
	case model.PostTypePDF, model.PostTypeDocument, model.PostTypePhoto,
		model.PostTypeVideo, model.PostTypeAudio, model.PostTypeLink, model.PostTypeOther:
	default:
		return nil, fmt.Errorf("%w: %s", ErrInvalidPostType, req.PostType)
	}

	category := model.PostCategory(strings.ToLower(strings.TrimSpace(req.Category)))
	switch category {
	case model.CategoryLectureNote, model.CategoryPastExam, model.CategoryTextbook,
		model.CategoryAssignment, model.CategorySummary, model.CategoryReference,
		model.CategoryLabManual, model.CategoryVideoLecture, model.CategoryOther:
	default:
		return nil, fmt.Errorf("%w: %s", ErrInvalidCategory, req.Category)
	}

	// Source handling: resource is optional
	var cleanMediaKey *string
	var cleanExternalURL *string

	if postType == model.PostTypeLink {
		if req.ExternalURL != nil && strings.TrimSpace(*req.ExternalURL) != "" {
			trimmed := strings.TrimSpace(*req.ExternalURL)
			cleanExternalURL = &trimmed
		}
	} else {
		if req.MediaKey != nil && strings.TrimSpace(*req.MediaKey) != "" {
			k := s.r2Storage.ExtractKey(*req.MediaKey)
			if k != "" {
				cleanMediaKey = &k
			}
		}
	}

	// Posts created without an uploaded media file or external link are notes.
	if cleanMediaKey == nil && cleanExternalURL == nil {
		if postType != model.PostTypeOther {
			postType = model.PostTypeOther
		}
		if category == model.CategoryOther {
			category = model.CategoryLectureNote
		}
	}

	status := model.StatusPublished
	if req.Status != nil && strings.TrimSpace(*req.Status) != "" {
		st := model.PostStatus(strings.ToLower(strings.TrimSpace(*req.Status)))
		switch st {
		case model.StatusDraft, model.StatusPending, model.StatusPublished, model.StatusRejected, model.StatusRemoved:
			status = st
		default:
			return nil, fmt.Errorf("%w: %s", ErrInvalidStatus, *req.Status)
		}
	}

	tags := s.normalizeTags(req.Tags)
	isPublic := true
	if req.IsPublic != nil {
		isPublic = *req.IsPublic
	}

	item := &model.Post{
		ID:              uuid.New(),
		UserID:          userID,
		PostType:        postType,
		Title:           title,
		Description:     s.trimStringPtr(req.Description),
		Subject:         s.trimStringPtr(req.Subject),
		Category:        category,
		StudyLevel:      s.trimLowerStringPtr(req.StudyLevel),
		InstitutionID:   req.InstitutionID,
		DepartmentID:    req.DepartmentID,
		MediaKey:        cleanMediaKey,
		MediaName:       s.trimStringPtr(req.MediaName),
		MediaType:       s.trimLowerStringPtr(req.MediaType),
		MediaSize:       req.MediaSize,
		ThumbnailKey:    s.extractKeyPtr(req.ThumbnailKey),
		PageCount:       req.PageCount,
		DurationSeconds: req.DurationSeconds,
		ExternalURL:     cleanExternalURL,
		IsPublic:        isPublic,
		IsVerified:      false,
		Status:          status,
		Tags:            tags,
	}

	if err := s.repo.Create(ctx, item); err != nil {
		return nil, fmt.Errorf("create post: %w", err)
	}

	return s.GetPost(ctx, item.ID, &userID)
}

func (s *postService) GetPost(
	ctx context.Context,
	id uuid.UUID,
	callerID *uuid.UUID,
) (*model.PostDetail, error) {
	detail, err := s.repo.GetByID(ctx, id, callerID)
	if err != nil {
		return nil, err
	}

	s.enrichDetail(detail)
	return detail, nil
}

func (s *postService) ListPosts(
	ctx context.Context,
	filter dto.ListPostsFilter,
	callerID *uuid.UUID,
) ([]*model.PostDetail, int64, error) {
	posts, total, err := s.repo.List(ctx, filter, callerID)
	if err != nil {
		return nil, 0, err
	}

	for _, p := range posts {
		s.enrichDetail(p)
	}

	return posts, total, nil
}

func (s *postService) UpdatePost(
	ctx context.Context,
	id uuid.UUID,
	userID uuid.UUID,
	req dto.UpdatePostRequest,
) (*model.PostDetail, error) {
	existing, err := s.repo.GetByID(ctx, id, &userID)
	if err != nil {
		return nil, err
	}

	if existing.UserID != userID {
		return nil, ErrPermissionDenied
	}

	item := &existing.Post

	if req.Title != nil {
		t := strings.TrimSpace(*req.Title)
		if len(t) < 1 || len(t) > 250 {
			return nil, ErrTitleRequired
		}
		item.Title = t
	}

	if req.Description != nil {
		item.Description = s.trimStringPtr(req.Description)
	}

	if req.Subject != nil {
		item.Subject = s.trimStringPtr(req.Subject)
	}

	if req.Category != nil {
		cat := model.PostCategory(strings.ToLower(strings.TrimSpace(*req.Category)))
		switch cat {
		case model.CategoryLectureNote, model.CategoryPastExam, model.CategoryTextbook,
			model.CategoryAssignment, model.CategorySummary, model.CategoryReference,
			model.CategoryLabManual, model.CategoryVideoLecture, model.CategoryOther:
			item.Category = cat
		default:
			return nil, fmt.Errorf("%w: %s", ErrInvalidCategory, *req.Category)
		}
	}

	if req.StudyLevel != nil {
		item.StudyLevel = s.trimLowerStringPtr(req.StudyLevel)
	}

	if req.InstitutionID != nil {
		item.InstitutionID = req.InstitutionID
	}

	if req.DepartmentID != nil {
		item.DepartmentID = req.DepartmentID
	}

	if item.PostType == model.PostTypeLink {
		if req.ExternalURL != nil {
			trimmed := strings.TrimSpace(*req.ExternalURL)
			if trimmed != "" {
				item.ExternalURL = &trimmed
			}
		}
		item.MediaKey = nil
	} else {
		if req.MediaKey != nil {
			k := s.r2Storage.ExtractKey(*req.MediaKey)
			if k != "" {
				item.MediaKey = &k
			}
		}
		item.ExternalURL = nil
	}

	if req.MediaName != nil {
		item.MediaName = s.trimStringPtr(req.MediaName)
	}

	if req.MediaType != nil {
		item.MediaType = s.trimLowerStringPtr(req.MediaType)
	}

	if req.MediaSize != nil {
		item.MediaSize = req.MediaSize
	}

	if req.ThumbnailKey != nil {
		item.ThumbnailKey = s.extractKeyPtr(req.ThumbnailKey)
	}

	if req.PageCount != nil {
		item.PageCount = req.PageCount
	}

	if req.DurationSeconds != nil {
		item.DurationSeconds = req.DurationSeconds
	}

	if req.Status != nil {
		st := model.PostStatus(strings.ToLower(strings.TrimSpace(*req.Status)))
		switch st {
		case model.StatusDraft, model.StatusPending, model.StatusPublished, model.StatusRejected, model.StatusRemoved:
			item.Status = st
		default:
			return nil, fmt.Errorf("%w: %s", ErrInvalidStatus, *req.Status)
		}
	}

	if req.IsPublic != nil {
		item.IsPublic = *req.IsPublic
	}

	if req.Tags != nil {
		item.Tags = s.normalizeTags(*req.Tags)
	}

	if err := s.repo.Update(ctx, item); err != nil {
		return nil, fmt.Errorf("update post: %w", err)
	}

	return s.GetPost(ctx, id, &userID)
}

func (s *postService) DeletePost(ctx context.Context, id uuid.UUID, userID uuid.UUID) error {
	existing, err := s.repo.GetByID(ctx, id, &userID)
	if err != nil {
		return err
	}

	if existing.UserID != userID {
		return ErrPermissionDenied
	}

	// Delete from database
	if err := s.repo.Delete(ctx, id, userID); err != nil {
		return err
	}

	// Clean up Cloudflare R2 files in background
	go func() {
		bgCtx := context.Background()
		if existing.MediaKey != nil && *existing.MediaKey != "" {
			_ = s.r2Storage.DeleteObject(bgCtx, *existing.MediaKey)
		}
		if existing.ThumbnailKey != nil && *existing.ThumbnailKey != "" {
			_ = s.r2Storage.DeleteObject(bgCtx, *existing.ThumbnailKey)
		}
	}()

	return nil
}

func (s *postService) ToggleLike(
	ctx context.Context,
	postID uuid.UUID,
	userID uuid.UUID,
) (*dto.ToggleInteractionResponse, error) {
	active, count, err := s.repo.ToggleLike(ctx, postID, userID)
	if err != nil {
		return nil, err
	}
	return &dto.ToggleInteractionResponse{
		Active:     active,
		TotalCount: count,
	}, nil
}

func (s *postService) ToggleBookmark(
	ctx context.Context,
	postID uuid.UUID,
	userID uuid.UUID,
) (*dto.ToggleInteractionResponse, error) {
	active, count, err := s.repo.ToggleBookmark(ctx, postID, userID)
	if err != nil {
		return nil, err
	}
	return &dto.ToggleInteractionResponse{
		Active:     active,
		TotalCount: count,
	}, nil
}

func (s *postService) GenerateUploadURL(
	ctx context.Context,
	userID uuid.UUID,
	req dto.GenerateUploadURLRequest,
) (*dto.GenerateUploadURLResponse, error) {
	ct := strings.ToLower(strings.TrimSpace(req.ContentType))
	if idx := strings.Index(ct, ";"); idx != -1 {
		ct = strings.TrimSpace(ct[:idx])
	}

	ext := strings.ToLower(filepath.Ext(req.FileName))
	ext = strings.TrimPrefix(ext, ".")

	// If content type is generic or empty, attempt inference from file extension
	if ct == "" || ct == "application/octet-stream" || ct == "image/*" || ct == "video/*" {
		for mime, mappedExt := range storage.AllowedPostMediaTypes {
			if mappedExt == ext {
				ct = mime
				break
			}
		}
	}
	if ct == "" {
		ct = "application/pdf"
	}

	if ext == "" {
		if mappedExt, ok := storage.AllowedPostMediaTypes[ct]; ok {
			ext = mappedExt
		} else {
			ext = "bin"
		}
	}

	key := s.r2Storage.GeneratePostKey(userID.String(), ext)
	uploadURL, err := s.r2Storage.GeneratePostUploadURL(ctx, key, ct)
	if err != nil {
		return nil, fmt.Errorf("%w: %s (%v)", ErrUnsupportedFile, ct, err)
	}

	publicURL := s.r2Storage.MediaURL(key)
	return &dto.GenerateUploadURLResponse{
		UploadURL:        uploadURL,
		MediaKey:         key,
		PublicURL:        publicURL,
		ExpiresInSeconds: 900, // 15 minutes
	}, nil
}

func (s *postService) UploadDirect(
	ctx context.Context,
	userID uuid.UUID,
	filename string,
	contentType string,
	reader io.Reader,
	size int64,
) (string, string, error) {
	ct := strings.ToLower(strings.TrimSpace(contentType))
	if idx := strings.Index(ct, ";"); idx != -1 {
		ct = strings.TrimSpace(ct[:idx])
	}

	ext := strings.ToLower(filepath.Ext(filename))
	ext = strings.TrimPrefix(ext, ".")

	if ct == "" || ct == "application/octet-stream" {
		for mime, mappedExt := range storage.AllowedPostMediaTypes {
			if mappedExt == ext {
				ct = mime
				break
			}
		}
	}
	if ct == "" {
		ct = "application/octet-stream"
	}

	if ext == "" {
		if mappedExt, ok := storage.AllowedPostMediaTypes[ct]; ok {
			ext = mappedExt
		} else {
			ext = "bin"
		}
	}

	key := s.r2Storage.GeneratePostKey(userID.String(), ext)
	if err := s.r2Storage.UploadObject(ctx, key, ct, reader, size); err != nil {
		return "", "", fmt.Errorf("upload to storage: %w", err)
	}

	publicURL := s.r2Storage.MediaURL(key)
	return key, publicURL, nil
}

func (s *postService) GetPopularSubjects(ctx context.Context) ([]string, error) {
	return s.repo.GetDistinctSubjects(ctx, 20)
}

func (s *postService) enrichDetail(detail *model.PostDetail) {
	if detail == nil {
		return
	}
	if detail.ConnectionStatus == "" {
		detail.ConnectionStatus = "none"
	}
	if detail.PostType == model.PostTypeLink && detail.ExternalURL != nil {
		detail.MediaURL = *detail.ExternalURL
	} else if detail.MediaKey != nil && *detail.MediaKey != "" {
		detail.MediaURL = s.r2Storage.MediaURL(*detail.MediaKey)
	}
	hasMediaSource := detail.MediaURL != "" ||
		(detail.MediaKey != nil && strings.TrimSpace(*detail.MediaKey) != "") ||
		(detail.ExternalURL != nil && strings.TrimSpace(*detail.ExternalURL) != "")
	if !hasMediaSource {
		detail.PostType = model.PostTypeOther
		if detail.Category == model.CategoryOther {
			detail.Category = model.CategoryLectureNote
		}
	}
	if detail.ThumbnailKey != nil && *detail.ThumbnailKey != "" {
		tURL := s.r2Storage.MediaURL(*detail.ThumbnailKey)
		detail.ThumbnailURL = &tURL
	}
	if detail.Author.AvatarURL != "" {
		detail.Author.AvatarURL = s.r2Storage.AvatarURL(detail.Author.AvatarURL)
	}
}

func (s *postService) normalizeTags(tags []string) []string {
	if len(tags) == 0 {
		return []string{}
	}
	seen := make(map[string]bool)
	var result []string
	for _, t := range tags {
		cleaned := strings.ToLower(strings.TrimSpace(t))
		cleaned = strings.TrimPrefix(cleaned, "#")
		if len(cleaned) > 0 && !seen[cleaned] {
			seen[cleaned] = true
			result = append(result, cleaned)
			if len(result) >= 20 {
				break
			}
		}
	}
	return result
}

func (s *postService) trimStringPtr(ptr *string) *string {
	if ptr == nil {
		return nil
	}
	v := strings.TrimSpace(*ptr)
	if v == "" {
		return nil
	}
	return &v
}

func (s *postService) trimLowerStringPtr(ptr *string) *string {
	if ptr == nil {
		return nil
	}
	v := strings.ToLower(strings.TrimSpace(*ptr))
	if v == "" {
		return nil
	}
	return &v
}

func (s *postService) extractKeyPtr(ptr *string) *string {
	if ptr == nil {
		return nil
	}
	k := s.r2Storage.ExtractKey(*ptr)
	if k == "" {
		return nil
	}
	return &k
}

func (s *postService) CreateComment(
	ctx context.Context,
	userID uuid.UUID,
	postID uuid.UUID,
	req dto.CreateCommentRequest,
) (*dto.CommentResponse, error) {
	content := strings.TrimSpace(req.Content)
	if content == "" {
		return nil, errors.New("comment content cannot be empty")
	}

	cm := &model.PostComment{
		PostID:   postID,
		UserID:   userID,
		ParentID: req.ParentID,
		Content:  content,
	}

	if err := s.repo.CreateComment(ctx, cm); err != nil {
		return nil, fmt.Errorf("create comment: %w", err)
	}

	if cm.Author.AvatarURL != "" {
		cm.Author.AvatarURL = s.r2Storage.AvatarURL(cm.Author.AvatarURL)
	}

	return &dto.CommentResponse{
		ID:         cm.ID,
		PostID:     cm.PostID,
		UserID:     cm.UserID,
		ParentID:   cm.ParentID,
		Content:    cm.Content,
		LikesCount: cm.LikesCount,
		IsLiked:    false,
		Author:     cm.Author,
		CreatedAt:  cm.CreatedAt,
		UpdatedAt:  cm.UpdatedAt,
	}, nil
}

func (s *postService) ListComments(
	ctx context.Context,
	postID uuid.UUID,
	callerID *uuid.UUID,
	page, limit int,
) (*dto.PaginatedCommentsResponse, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	offset := (page - 1) * limit

	comments, total, err := s.repo.ListComments(ctx, postID, callerID, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("list comments: %w", err)
	}

	data := make([]*dto.CommentResponse, len(comments))
	for i, c := range comments {
		if c.Author.AvatarURL != "" {
			c.Author.AvatarURL = s.r2Storage.AvatarURL(c.Author.AvatarURL)
		}
		data[i] = &dto.CommentResponse{
			ID:         c.ID,
			PostID:     c.PostID,
			UserID:     c.UserID,
			ParentID:   c.ParentID,
			Content:    c.Content,
			LikesCount: c.LikesCount,
			IsLiked:    c.IsLiked,
			Author:     c.Author,
			CreatedAt:  c.CreatedAt,
			UpdatedAt:  c.UpdatedAt,
		}
	}

	totalPages := 0
	if total > 0 {
		totalPages = int((total + int64(limit) - 1) / int64(limit))
	}

	return &dto.PaginatedCommentsResponse{
		Data:       data,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
	}, nil
}

func (s *postService) ToggleCommentLike(
	ctx context.Context,
	commentID uuid.UUID,
	userID uuid.UUID,
) (*dto.ToggleInteractionResponse, error) {
	active, count, err := s.repo.ToggleCommentLike(ctx, commentID, userID)
	if err != nil {
		return nil, fmt.Errorf("toggle comment like: %w", err)
	}
	return &dto.ToggleInteractionResponse{
		Active:     active,
		TotalCount: count,
	}, nil
}
