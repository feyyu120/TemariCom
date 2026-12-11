package service

import (
	"context"
	"errors"
	"fmt"
	"io"
	"regexp"
	"strings"

	"TemariCom/internal/modules/institution/dto"
	"TemariCom/internal/modules/institution/model"
	"TemariCom/internal/modules/institution/repository"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

var (
	ErrStorageDisabled = errors.New("cloud logo storage is not configured")
	nonAlphaNumRegex   = regexp.MustCompile(`[^a-z0-9]+`)
)

type InstitutionService interface {
	// Institution operations
	CreateInstitution(ctx context.Context, req *dto.CreateInstitutionRequest) (*dto.InstitutionResponse, error)
	GetInstitutionByID(ctx context.Context, id int64, includeDepartments bool) (*dto.InstitutionResponse, error)
	GetInstitutionBySlug(ctx context.Context, slug string, includeDepartments bool) (*dto.InstitutionResponse, error)
	ListInstitutions(ctx context.Context, filter dto.InstitutionFilter) (*dto.InstitutionListResponse, error)
	UpdateInstitution(ctx context.Context, id int64, req *dto.UpdateInstitutionRequest) (*dto.InstitutionResponse, error)
	DeleteInstitution(ctx context.Context, id int64) error

	// Department operations
	CreateDepartment(ctx context.Context, institutionID int64, req *dto.CreateDepartmentRequest) (*dto.DepartmentResponse, error)
	GetDepartmentByID(ctx context.Context, id int64) (*dto.DepartmentResponse, error)
	ListDepartments(ctx context.Context, institutionID int64, activeOnly bool) ([]dto.DepartmentResponse, error)
	UpdateDepartment(ctx context.Context, id int64, req *dto.UpdateDepartmentRequest) (*dto.DepartmentResponse, error)
	DeleteDepartment(ctx context.Context, id int64) error

	// Storage operations
	GenerateLogoUploadURL(ctx context.Context, req *dto.PresignLogoRequest) (*dto.PresignLogoResponse, error)
	UploadLogo(ctx context.Context, extension string, contentType string, reader io.Reader, size int64) (*dto.PresignLogoResponse, error)
}

type institutionServiceImpl struct {
	repo      repository.InstitutionRepository
	r2Storage *storage.R2Client
}

func NewInstitutionService(
	repo repository.InstitutionRepository,
	r2Storage *storage.R2Client,
) InstitutionService {
	return &institutionServiceImpl{
		repo:      repo,
		r2Storage: r2Storage,
	}
}

// Slugify converts an institution name into a URL-friendly slug.
func Slugify(input string) string {
	lower := strings.ToLower(strings.TrimSpace(input))
	slug := nonAlphaNumRegex.ReplaceAllString(lower, "-")
	return strings.Trim(slug, "-")
}

// resolveLogoURL maps logo keys to CDN URLs if hosted on R2.
func (s *institutionServiceImpl) resolveLogoURL(logo *string) *string {
	if logo == nil || *logo == "" {
		return nil
	}
	if strings.HasPrefix(*logo, "http://") || strings.HasPrefix(*logo, "https://") {
		return logo
	}
	if s.r2Storage != nil {
		cdnURL := s.r2Storage.MediaURL(*logo)
		return &cdnURL
	}
	return logo
}

// mapToResponse transforms an institution model into an InstitutionResponse DTO.
func (s *institutionServiceImpl) mapToResponse(inst *model.InstitutionWithDepartmentCount, departments []model.Department) *dto.InstitutionResponse {
	resp := &dto.InstitutionResponse{
		ID:              inst.ID,
		Name:            inst.Name,
		Slug:            inst.Slug,
		City:            inst.City,
		Region:          inst.Region,
		CountryCode:     inst.CountryCode,
		InstitutionType: string(inst.InstitutionType),
		LogoURL:         s.resolveLogoURL(inst.LogoURL),
		Description:     inst.Description,
		WebsiteURL:      inst.WebsiteURL,
		Latitude:        inst.Latitude,
		Longitude:       inst.Longitude,
		GooglePlaceID:   inst.GooglePlaceID,
		IsFeatured:      inst.IsFeatured,
		IsActive:        inst.IsActive,
		DepartmentCount: inst.DepartmentCount,
		CreatedAt:       inst.CreatedAt,
		UpdatedAt:       inst.UpdatedAt,
	}

	if len(departments) > 0 {
		resp.Departments = make([]dto.DepartmentResponse, len(departments))
		for i, d := range departments {
			resp.Departments[i] = dto.ToDepartmentResponse(d)
		}
	}

	return resp
}

// ensureUniqueSlug verifies and generates an unused slug for the institution.
func (s *institutionServiceImpl) ensureUniqueSlug(ctx context.Context, baseSlug string, excludeID *int64) (string, error) {
	slug := baseSlug
	if slug == "" {
		slug = "institution"
	}

	exists, err := s.repo.CheckSlugExists(ctx, slug, excludeID)
	if err != nil {
		return "", err
	}
	if !exists {
		return slug, nil
	}

	for i := 1; i <= 50; i++ {
		candidate := fmt.Sprintf("%s-%d", slug, i)
		exists, err := s.repo.CheckSlugExists(ctx, candidate, excludeID)
		if err != nil {
			return "", err
		}
		if !exists {
			return candidate, nil
		}
	}

	return fmt.Sprintf("%s-%s", slug, uuid.New().String()[:8]), nil
}

// CreateInstitution validates and creates an institution record.
func (s *institutionServiceImpl) CreateInstitution(ctx context.Context, req *dto.CreateInstitutionRequest) (*dto.InstitutionResponse, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, errors.New("institution name is required")
	}

	city := strings.TrimSpace(req.City)
	if city == "" {
		return nil, errors.New("city is required")
	}

	baseSlug := Slugify(name)
	if req.Slug != nil && strings.TrimSpace(*req.Slug) != "" {
		baseSlug = Slugify(*req.Slug)
	}

	finalSlug, err := s.ensureUniqueSlug(ctx, baseSlug, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to generate unique slug: %w", err)
	}

	countryCode := "ET"
	if req.CountryCode != nil && strings.TrimSpace(*req.CountryCode) != "" {
		countryCode = strings.ToUpper(strings.TrimSpace(*req.CountryCode))
	}

	instType := model.InstitutionTypeUniversity
	if req.InstitutionType != nil && strings.TrimSpace(*req.InstitutionType) != "" {
		instType = model.InstitutionType(strings.ToLower(strings.TrimSpace(*req.InstitutionType)))
	}

	isFeatured := false
	if req.IsFeatured != nil {
		isFeatured = *req.IsFeatured
	}

	inst := &model.Institution{
		Name:            name,
		Slug:            finalSlug,
		City:            city,
		Region:          req.Region,
		CountryCode:     countryCode,
		InstitutionType: instType,
		LogoURL:         req.LogoURL,
		Description:     req.Description,
		WebsiteURL:      req.WebsiteURL,
		Latitude:        req.Latitude,
		Longitude:       req.Longitude,
		GooglePlaceID:   req.GooglePlaceID,
		IsFeatured:      isFeatured,
		IsActive:        true,
	}

	created, err := s.repo.CreateInstitution(ctx, inst)
	if err != nil {
		return nil, err
	}

	return s.mapToResponse(&model.InstitutionWithDepartmentCount{Institution: *created, DepartmentCount: 0}, nil), nil
}

// GetInstitutionByID retrieves an institution by its integer ID.
func (s *institutionServiceImpl) GetInstitutionByID(ctx context.Context, id int64, includeDepartments bool) (*dto.InstitutionResponse, error) {
	inst, err := s.repo.GetInstitutionByID(ctx, id)
	if err != nil {
		return nil, err
	}

	var depts []model.Department
	if includeDepartments {
		depts, err = s.repo.ListDepartmentsByInstitutionID(ctx, id, true)
		if err != nil {
			return nil, err
		}
	}

	return s.mapToResponse(inst, depts), nil
}

// GetInstitutionBySlug retrieves an institution by its slug string.
func (s *institutionServiceImpl) GetInstitutionBySlug(ctx context.Context, slug string, includeDepartments bool) (*dto.InstitutionResponse, error) {
	inst, err := s.repo.GetInstitutionBySlug(ctx, slug)
	if err != nil {
		return nil, err
	}

	var depts []model.Department
	if includeDepartments {
		depts, err = s.repo.ListDepartmentsByInstitutionID(ctx, inst.ID, true)
		if err != nil {
			return nil, err
		}
	}

	return s.mapToResponse(inst, depts), nil
}

// ListInstitutions queries institutions with pagination and filtering.
func (s *institutionServiceImpl) ListInstitutions(ctx context.Context, filter dto.InstitutionFilter) (*dto.InstitutionListResponse, error) {
	items, total, err := s.repo.ListInstitutions(ctx, filter)
	if err != nil {
		return nil, err
	}

	limit := filter.Limit
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	page := filter.Page
	if page <= 0 {
		page = 1
	}

	responses := make([]dto.InstitutionResponse, len(items))
	for i, item := range items {
		responses[i] = *s.mapToResponse(&item, nil)
	}

	return &dto.InstitutionListResponse{
		Institutions: responses,
		Pagination: dto.PaginationMeta{
			Total:   total,
			Page:    page,
			Limit:   limit,
			HasMore: int64(page*limit) < total,
		},
	}, nil
}

// UpdateInstitution updates an institution's attributes.
func (s *institutionServiceImpl) UpdateInstitution(ctx context.Context, id int64, req *dto.UpdateInstitutionRequest) (*dto.InstitutionResponse, error) {
	existing, err := s.repo.GetInstitutionByID(ctx, id)
	if err != nil {
		return nil, err
	}

	inst := existing.Institution

	if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
		inst.Name = strings.TrimSpace(*req.Name)
	}

	if req.Slug != nil && strings.TrimSpace(*req.Slug) != "" {
		newSlug := Slugify(*req.Slug)
		uniqueSlug, err := s.ensureUniqueSlug(ctx, newSlug, &id)
		if err != nil {
			return nil, err
		}
		inst.Slug = uniqueSlug
	}

	if req.City != nil && strings.TrimSpace(*req.City) != "" {
		inst.City = strings.TrimSpace(*req.City)
	}

	if req.Region != nil {
		inst.Region = req.Region
	}

	if req.CountryCode != nil && strings.TrimSpace(*req.CountryCode) != "" {
		inst.CountryCode = strings.ToUpper(strings.TrimSpace(*req.CountryCode))
	}

	if req.InstitutionType != nil && strings.TrimSpace(*req.InstitutionType) != "" {
		inst.InstitutionType = model.InstitutionType(strings.ToLower(strings.TrimSpace(*req.InstitutionType)))
	}

	if req.LogoURL != nil {
		inst.LogoURL = req.LogoURL
	}

	if req.Description != nil {
		inst.Description = req.Description
	}

	if req.WebsiteURL != nil {
		inst.WebsiteURL = req.WebsiteURL
	}

	if req.Latitude != nil {
		inst.Latitude = req.Latitude
	}

	if req.Longitude != nil {
		inst.Longitude = req.Longitude
	}

	if req.GooglePlaceID != nil {
		inst.GooglePlaceID = req.GooglePlaceID
	}

	if req.IsFeatured != nil {
		inst.IsFeatured = *req.IsFeatured
	}

	if req.IsActive != nil {
		inst.IsActive = *req.IsActive
	}

	updatedInst, err := s.repo.UpdateInstitution(ctx, &inst)
	if err != nil {
		return nil, err
	}

	return s.mapToResponse(&model.InstitutionWithDepartmentCount{Institution: *updatedInst, DepartmentCount: existing.DepartmentCount}, nil), nil
}

// DeleteInstitution removes an institution by ID.
func (s *institutionServiceImpl) DeleteInstitution(ctx context.Context, id int64) error {
	return s.repo.DeleteInstitution(ctx, id)
}

// CreateDepartment adds a department to an institution.
func (s *institutionServiceImpl) CreateDepartment(ctx context.Context, institutionID int64, req *dto.CreateDepartmentRequest) (*dto.DepartmentResponse, error) {
	// 1. Verify institution exists
	_, err := s.repo.GetInstitutionByID(ctx, institutionID)
	if err != nil {
		return nil, err
	}

	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, errors.New("department name is required")
	}

	dept := &model.Department{
		InstitutionID: institutionID,
		Name:          name,
		Code:          req.Code,
		Description:   req.Description,
		IsActive:      true,
	}

	created, err := s.repo.CreateDepartment(ctx, dept)
	if err != nil {
		return nil, err
	}

	resp := dto.ToDepartmentResponse(*created)
	return &resp, nil
}

// GetDepartmentByID retrieves a department by ID.
func (s *institutionServiceImpl) GetDepartmentByID(ctx context.Context, id int64) (*dto.DepartmentResponse, error) {
	dept, err := s.repo.GetDepartmentByID(ctx, id)
	if err != nil {
		return nil, err
	}
	resp := dto.ToDepartmentResponse(*dept)
	return &resp, nil
}

// ListDepartments lists departments belonging to an institution.
func (s *institutionServiceImpl) ListDepartments(ctx context.Context, institutionID int64, activeOnly bool) ([]dto.DepartmentResponse, error) {
	// Verify institution exists
	_, err := s.repo.GetInstitutionByID(ctx, institutionID)
	if err != nil {
		return nil, err
	}

	depts, err := s.repo.ListDepartmentsByInstitutionID(ctx, institutionID, activeOnly)
	if err != nil {
		return nil, err
	}

	responses := make([]dto.DepartmentResponse, len(depts))
	for i, d := range depts {
		responses[i] = dto.ToDepartmentResponse(d)
	}

	return responses, nil
}

// UpdateDepartment modifies department details.
func (s *institutionServiceImpl) UpdateDepartment(ctx context.Context, id int64, req *dto.UpdateDepartmentRequest) (*dto.DepartmentResponse, error) {
	existing, err := s.repo.GetDepartmentByID(ctx, id)
	if err != nil {
		return nil, err
	}

	if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
		existing.Name = strings.TrimSpace(*req.Name)
	}
	if req.Code != nil {
		existing.Code = req.Code
	}
	if req.Description != nil {
		existing.Description = req.Description
	}
	if req.IsActive != nil {
		existing.IsActive = *req.IsActive
	}

	updated, err := s.repo.UpdateDepartment(ctx, existing)
	if err != nil {
		return nil, err
	}

	resp := dto.ToDepartmentResponse(*updated)
	return &resp, nil
}

// DeleteDepartment removes a department record.
func (s *institutionServiceImpl) DeleteDepartment(ctx context.Context, id int64) error {
	return s.repo.DeleteDepartment(ctx, id)
}

// GenerateLogoUploadURL returns a Cloudflare R2 presigned URL for direct logo upload.
func (s *institutionServiceImpl) GenerateLogoUploadURL(ctx context.Context, req *dto.PresignLogoRequest) (*dto.PresignLogoResponse, error) {
	if s.r2Storage == nil {
		return nil, ErrStorageDisabled
	}

	ext := strings.TrimPrefix(req.Extension, ".")
	if ext == "" {
		ext = "png"
	}

	key := fmt.Sprintf("institutions/logos/%s.%s", uuid.New().String(), ext)
	uploadURL, err := s.r2Storage.GenerateAvatarUploadURL(ctx, key, req.ContentType)
	if err != nil {
		return nil, fmt.Errorf("failed to generate logo upload url: %w", err)
	}

	return &dto.PresignLogoResponse{
		UploadURL: uploadURL,
		Key:       key,
		PublicURL: s.r2Storage.MediaURL(key),
	}, nil
}

// UploadLogo streams logo bytes directly to Cloudflare R2.
func (s *institutionServiceImpl) UploadLogo(ctx context.Context, extension string, contentType string, reader io.Reader, size int64) (*dto.PresignLogoResponse, error) {
	if s.r2Storage == nil {
		return nil, ErrStorageDisabled
	}

	ext := strings.TrimPrefix(extension, ".")
	if ext == "" {
		ext = "png"
	}

	key := fmt.Sprintf("institutions/logos/%s.%s", uuid.New().String(), ext)
	err := s.r2Storage.UploadObject(ctx, key, contentType, reader, size)
	if err != nil {
		return nil, fmt.Errorf("failed to upload logo: %w", err)
	}

	return &dto.PresignLogoResponse{
		Key:       key,
		PublicURL: s.r2Storage.MediaURL(key),
	}, nil
}
