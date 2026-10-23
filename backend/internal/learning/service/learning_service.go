package service

import (
	"context"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"strings"

	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/learning/dto"
	"TemariCom/internal/learning/model"
	"TemariCom/internal/learning/repository"

	"github.com/google/uuid"
)

var (
	ErrValidationFailed = errors.New("validation failed")
	ErrPermissionDenied = errors.New("you do not have permission to perform this action")
	ErrInvalidPostType  = errors.New("invalid post type")
	ErrInvalidCategory  = errors.New("invalid material category")
	ErrInvalidStatus    = errors.New("invalid material status")
	ErrMediaKeyRequired = errors.New("media key is required for uploaded file posts")
	ErrExternalURLRequired = errors.New("external url is required for link posts")
	ErrTitleRequired    = errors.New("title is required (min 1 character)")
	ErrUnsupportedFile  = errors.New("unsupported file format or content type")
)

type LearningService interface {
	CreateMaterial(ctx context.Context, userID uuid.UUID, req dto.CreateLearningMaterialRequest) (*model.LearningMaterialDetail, error)
	GetMaterial(ctx context.Context, id uuid.UUID, callerID *uuid.UUID) (*model.LearningMaterialDetail, error)
	ListMaterials(ctx context.Context, filter dto.ListLearningMaterialsFilter, callerID *uuid.UUID) ([]*model.LearningMaterialDetail, int64, error)
	UpdateMaterial(ctx context.Context, id uuid.UUID, userID uuid.UUID, req dto.UpdateLearningMaterialRequest) (*model.LearningMaterialDetail, error)
	DeleteMaterial(ctx context.Context, id uuid.UUID, userID uuid.UUID) error
	ToggleLike(ctx context.Context, materialID uuid.UUID, userID uuid.UUID) (*dto.ToggleInteractionResponse, error)
	ToggleBookmark(ctx context.Context, materialID uuid.UUID, userID uuid.UUID) (*dto.ToggleInteractionResponse, error)
	GenerateUploadURL(ctx context.Context, userID uuid.UUID, req dto.GenerateUploadURLRequest) (*dto.GenerateUploadURLResponse, error)
	UploadDirect(ctx context.Context, userID uuid.UUID, filename string, contentType string, reader io.Reader, size int64) (string, string, error)
	GetPopularSubjects(ctx context.Context) ([]string, error)
}

type learningService struct {
	repo      repository.LearningRepository
	r2Storage *storage.R2Client
}

func NewLearningService(repo repository.LearningRepository, r2Storage *storage.R2Client) LearningService {
	return &learningService{
		repo:      repo,
		r2Storage: r2Storage,
	}
}

func (s *learningService) CreateMaterial(
	ctx context.Context,
	userID uuid.UUID,
	req dto.CreateLearningMaterialRequest,
) (*model.LearningMaterialDetail, error) {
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

	category := model.MaterialCategory(strings.ToLower(strings.TrimSpace(req.MaterialCategory)))
	switch category {
	case model.CategoryLectureNote, model.CategoryPastExam, model.CategoryTextbook,
		model.CategoryAssignment, model.CategorySummary, model.CategoryReference,
		model.CategoryLabManual, model.CategoryVideoLecture, model.CategoryOther:
	default:
		return nil, fmt.Errorf("%w: %s", ErrInvalidCategory, req.MaterialCategory)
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

	status := model.StatusPublished
	if req.Status != nil && strings.TrimSpace(*req.Status) != "" {
		st := model.MaterialStatus(strings.ToLower(strings.TrimSpace(*req.Status)))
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

	item := &model.LearningMaterial{
		ID:               uuid.New(),
		UserID:           userID,
		PostType:         postType,
		Title:            title,
		Description:      s.trimStringPtr(req.Description),
		Subject:          s.trimStringPtr(req.Subject),
		MaterialCategory: category,
		StudyLevel:       s.trimLowerStringPtr(req.StudyLevel),
		InstitutionID:    req.InstitutionID,
		DepartmentID:     req.DepartmentID,
		MediaKey:         cleanMediaKey,
		MediaName:        s.trimStringPtr(req.MediaName),
		MediaType:        s.trimLowerStringPtr(req.MediaType),
		MediaSize:        req.MediaSize,
		ThumbnailKey:     s.extractKeyPtr(req.ThumbnailKey),
		PageCount:        req.PageCount,
		DurationSeconds:  req.DurationSeconds,
		ExternalURL:      cleanExternalURL,
		IsPublic:         isPublic,
		IsVerified:       false,
		Status:           status,
		Tags:             tags,
	}

	if err := s.repo.Create(ctx, item); err != nil {
		return nil, fmt.Errorf("create learning material: %w", err)
	}

	return s.GetMaterial(ctx, item.ID, &userID)
}

func (s *learningService) GetMaterial(
	ctx context.Context,
	id uuid.UUID,
	callerID *uuid.UUID,
) (*model.LearningMaterialDetail, error) {
	detail, err := s.repo.GetByID(ctx, id, callerID)
	if err != nil {
		return nil, err
	}

	s.enrichDetail(detail)
	return detail, nil
}

func (s *learningService) ListMaterials(
	ctx context.Context,
	filter dto.ListLearningMaterialsFilter,
	callerID *uuid.UUID,
) ([]*model.LearningMaterialDetail, int64, error) {
	materials, total, err := s.repo.List(ctx, filter, callerID)
	if err != nil {
		return nil, 0, err
	}

	for _, m := range materials {
		s.enrichDetail(m)
	}

	return materials, total, nil
}

func (s *learningService) UpdateMaterial(
	ctx context.Context,
	id uuid.UUID,
	userID uuid.UUID,
	req dto.UpdateLearningMaterialRequest,
) (*model.LearningMaterialDetail, error) {
	existing, err := s.repo.GetByID(ctx, id, &userID)
	if err != nil {
		return nil, err
	}

	if existing.UserID != userID {
		return nil, ErrPermissionDenied
	}

	item := &existing.LearningMaterial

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

	if req.MaterialCategory != nil {
		cat := model.MaterialCategory(strings.ToLower(strings.TrimSpace(*req.MaterialCategory)))
		switch cat {
		case model.CategoryLectureNote, model.CategoryPastExam, model.CategoryTextbook,
			model.CategoryAssignment, model.CategorySummary, model.CategoryReference,
			model.CategoryLabManual, model.CategoryVideoLecture, model.CategoryOther:
			item.MaterialCategory = cat
		default:
			return nil, fmt.Errorf("%w: %s", ErrInvalidCategory, *req.MaterialCategory)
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
		st := model.MaterialStatus(strings.ToLower(strings.TrimSpace(*req.Status)))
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
		return nil, fmt.Errorf("update learning material: %w", err)
	}

	return s.GetMaterial(ctx, id, &userID)
}

func (s *learningService) DeleteMaterial(ctx context.Context, id uuid.UUID, userID uuid.UUID) error {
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

func (s *learningService) ToggleLike(
	ctx context.Context,
	materialID uuid.UUID,
	userID uuid.UUID,
) (*dto.ToggleInteractionResponse, error) {
	active, count, err := s.repo.ToggleLike(ctx, materialID, userID)
	if err != nil {
		return nil, err
	}
	return &dto.ToggleInteractionResponse{
		Active:     active,
		TotalCount: count,
	}, nil
}

func (s *learningService) ToggleBookmark(
	ctx context.Context,
	materialID uuid.UUID,
	userID uuid.UUID,
) (*dto.ToggleInteractionResponse, error) {
	active, count, err := s.repo.ToggleBookmark(ctx, materialID, userID)
	if err != nil {
		return nil, err
	}
	return &dto.ToggleInteractionResponse{
		Active:     active,
		TotalCount: count,
	}, nil
}

func (s *learningService) GenerateUploadURL(
	ctx context.Context,
	userID uuid.UUID,
	req dto.GenerateUploadURLRequest,
) (*dto.GenerateUploadURLResponse, error) {
	ct := strings.ToLower(strings.TrimSpace(req.ContentType))
	if ct == "" {
		ct = "application/pdf"
	}

	ext := filepath.Ext(req.FileName)
	if ext == "" {
		if mappedExt, ok := storage.AllowedLearningMediaTypes[ct]; ok {
			ext = mappedExt
		} else {
			ext = "bin"
		}
	}

	key := s.r2Storage.GenerateLearningKey(userID.String(), ext)
	uploadURL, err := s.r2Storage.GenerateLearningUploadURL(ctx, key, ct)
	if err != nil {
		return nil, fmt.Errorf("%w: %s", ErrUnsupportedFile, ct)
	}

	publicURL := s.r2Storage.MediaURL(key)
	return &dto.GenerateUploadURLResponse{
		UploadURL:        uploadURL,
		MediaKey:         key,
		PublicURL:        publicURL,
		ExpiresInSeconds: 900, // 15 minutes
	}, nil
}

func (s *learningService) UploadDirect(
	ctx context.Context,
	userID uuid.UUID,
	filename string,
	contentType string,
	reader io.Reader,
	size int64,
) (string, string, error) {
	ct := strings.ToLower(strings.TrimSpace(contentType))
	ext := filepath.Ext(filename)
	if ext == "" {
		if mappedExt, ok := storage.AllowedLearningMediaTypes[ct]; ok {
			ext = mappedExt
		} else {
			ext = "bin"
		}
	}

	key := s.r2Storage.GenerateLearningKey(userID.String(), ext)
	if err := s.r2Storage.UploadObject(ctx, key, ct, reader, size); err != nil {
		return "", "", fmt.Errorf("upload to storage: %w", err)
	}

	publicURL := s.r2Storage.MediaURL(key)
	return key, publicURL, nil
}

func (s *learningService) GetPopularSubjects(ctx context.Context) ([]string, error) {
	return s.repo.GetDistinctSubjects(ctx, 20)
}

func (s *learningService) enrichDetail(detail *model.LearningMaterialDetail) {
	if detail == nil {
		return
	}
	if detail.PostType == model.PostTypeLink && detail.ExternalURL != nil {
		detail.MediaURL = *detail.ExternalURL
	} else if detail.MediaKey != nil && *detail.MediaKey != "" {
		detail.MediaURL = s.r2Storage.MediaURL(*detail.MediaKey)
	}
	if detail.ThumbnailKey != nil && *detail.ThumbnailKey != "" {
		tURL := s.r2Storage.MediaURL(*detail.ThumbnailKey)
		detail.ThumbnailURL = &tURL
	}
	if detail.Author.AvatarURL != "" {
		detail.Author.AvatarURL = s.r2Storage.AvatarURL(detail.Author.AvatarURL)
	}
}

func (s *learningService) normalizeTags(tags []string) []string {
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

func (s *learningService) trimStringPtr(ptr *string) *string {
	if ptr == nil {
		return nil
	}
	v := strings.TrimSpace(*ptr)
	if v == "" {
		return nil
	}
	return &v
}

func (s *learningService) trimLowerStringPtr(ptr *string) *string {
	if ptr == nil {
		return nil
	}
	v := strings.ToLower(strings.TrimSpace(*ptr))
	if v == "" {
		return nil
	}
	return &v
}

func (s *learningService) extractKeyPtr(ptr *string) *string {
	if ptr == nil {
		return nil
	}
	k := s.r2Storage.ExtractKey(*ptr)
	if k == "" {
		return nil
	}
	return &k
}
