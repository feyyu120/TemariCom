package service

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"strings"
	"time"

	"TemariCom/internal/apperr"
	"TemariCom/internal/modules/marketplace/dto"
	"TemariCom/internal/modules/marketplace/model"
	"TemariCom/internal/modules/marketplace/repository"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

// MarketplaceService encapsulates marketplace listing business logic and media handling.
type MarketplaceService interface {
	CreateItem(ctx context.Context, userID uuid.UUID, req *dto.CreateItemRequest) (*model.MarketplaceItemDetail, error)
	GetItem(ctx context.Context, id uuid.UUID) (*model.MarketplaceItemDetail, error)
	ListItems(ctx context.Context, filter dto.ItemFilterQuery) (*dto.ItemListResponse, error)
	UpdateItem(ctx context.Context, userID uuid.UUID, id uuid.UUID, req *dto.UpdateItemRequest) (*model.MarketplaceItemDetail, error)
	DeleteItem(ctx context.Context, userID uuid.UUID, id uuid.UUID) error
	GenerateUploadURL(ctx context.Context, userID uuid.UUID, req *dto.PresignImageRequest) (*dto.PresignImageResponse, error)
	UploadImage(ctx context.Context, userID uuid.UUID, contentType string, reader io.Reader, size int64) (*dto.PresignImageResponse, error)
}

type marketplaceServiceImpl struct {
	repo      repository.MarketplaceRepository
	r2Storage *storage.R2Client
}

// NewMarketplaceService constructs a MarketplaceService.
func NewMarketplaceService(
	repo repository.MarketplaceRepository,
	r2Storage *storage.R2Client,
) MarketplaceService {
	return &marketplaceServiceImpl{
		repo:      repo,
		r2Storage: r2Storage,
	}
}

func (s *marketplaceServiceImpl) enrichItemURLs(item *model.MarketplaceItemDetail) {
	if item == nil {
		return
	}
	if s.r2Storage != nil {
		if item.ImageKey != "" {
			item.ImageURL = s.r2Storage.MediaURL(item.ImageKey)
		}
		if item.Seller.AvatarURL != "" {
			item.Seller.AvatarURL = s.r2Storage.AvatarURL(item.Seller.AvatarURL)
		}
	} else if item.ImageKey != "" {
		item.ImageURL = item.ImageKey
	}
}

func (s *marketplaceServiceImpl) normalizeAndValidateImageKey(rawKey string) (string, error) {
	key := strings.TrimSpace(rawKey)
	if s.r2Storage != nil {
		key = s.r2Storage.ExtractKey(key)
	}
	if key == "" || strings.ContainsRune(key, '\x00') || strings.Contains(key, "..") {
		return "", apperr.BadRequest("A valid product photo is required")
	}
	return key, nil
}

func normalizePrice(raw *float64) (float64, error) {
	if raw == nil {
		return 0, apperr.BadRequest("Price is required")
	}
	v := *raw
	if math.IsNaN(v) || math.IsInf(v, 0) || v < 0 || v > 100000000 {
		return 0, apperr.BadRequest("Price must be a valid amount between 0 and 100,000,000")
	}
	return math.Round(v*100) / 100, nil
}

func containsNUL(values ...string) bool {
	for _, v := range values {
		if strings.ContainsRune(v, '\x00') {
			return true
		}
	}
	return false
}

// CreateItem validates input, enforces required photo & fields, and stores a new listing.
func (s *marketplaceServiceImpl) CreateItem(
	ctx context.Context,
	userID uuid.UUID,
	req *dto.CreateItemRequest,
) (*model.MarketplaceItemDetail, error) {
	if req == nil {
		return nil, apperr.BadRequest("Request payload is required")
	}
	req.Normalize()

	if containsNUL(req.Title, req.Location, req.Phone, req.ImageKey, req.Currency) {
		return nil, apperr.BadRequest("Input contains invalid characters")
	}

	price, err := normalizePrice(req.Price)
	if err != nil {
		return nil, err
	}

	imageKey, err := s.normalizeAndValidateImageKey(req.ImageKey)
	if err != nil {
		return nil, err
	}

	itemToCreate := &model.MarketplaceItem{
		UserID:   userID,
		Title:    req.Title,
		Price:    price,
		Currency: req.Currency,
		Location: req.Location,
		Phone:    req.Phone,
		ImageKey: imageKey,
		Status:   model.StatusActive,
	}

	created, err := s.repo.Create(ctx, itemToCreate)
	if err != nil {
		return nil, apperr.FormatInternal("MarketplaceService.CreateItem", err, "Failed to create marketplace listing")
	}

	detail, err := s.repo.GetByID(ctx, created.ID)
	if err != nil {
		return nil, apperr.FormatInternal("MarketplaceService.GetCreatedItem", err, "Failed to load created marketplace listing")
	}

	s.enrichItemURLs(detail)
	return detail, nil
}

// GetItem fetches a single marketplace listing by ID.
func (s *marketplaceServiceImpl) GetItem(ctx context.Context, id uuid.UUID) (*model.MarketplaceItemDetail, error) {
	detail, err := s.repo.GetByID(ctx, id)
	if err != nil {
		if errors.Is(err, repository.ErrItemNotFound) {
			return nil, apperr.NotFound("Marketplace listing not found")
		}
		return nil, apperr.FormatInternal("MarketplaceService.GetItem", err, "Failed to retrieve marketplace listing")
	}

	s.enrichItemURLs(detail)
	return detail, nil
}

// ListItems returns filtered, paginated marketplace listings.
func (s *marketplaceServiceImpl) ListItems(ctx context.Context, filter dto.ItemFilterQuery) (*dto.ItemListResponse, error) {
	filter.Status = strings.ToLower(strings.TrimSpace(filter.Status))
	if filter.Status != "" &&
		filter.Status != "all" &&
		filter.Status != string(model.StatusActive) &&
		filter.Status != string(model.StatusSold) &&
		filter.Status != string(model.StatusClosed) {
		return nil, apperr.BadRequest("Invalid status filter")
	}

	if filter.Limit <= 0 || filter.Limit > 100 {
		filter.Limit = 20
	}
	if filter.Page < 0 {
		filter.Page = 0
	}

	items, total, err := s.repo.List(ctx, filter)
	if err != nil {
		return nil, apperr.FormatInternal("MarketplaceService.ListItems", err, "Failed to load marketplace listings")
	}

	for i := range items {
		s.enrichItemURLs(&items[i])
	}

	hasMore := int64((filter.Page+1)*filter.Limit) < total
	return &dto.ItemListResponse{
		Items: items,
		Pagination: dto.PaginationMeta{
			Total:   total,
			Page:    filter.Page,
			Limit:   filter.Limit,
			HasMore: hasMore,
		},
	}, nil
}

// UpdateItem authorizes ownership and updates allowed fields on a marketplace listing.
func (s *marketplaceServiceImpl) UpdateItem(
	ctx context.Context,
	userID uuid.UUID,
	id uuid.UUID,
	req *dto.UpdateItemRequest,
) (*model.MarketplaceItemDetail, error) {
	if req == nil {
		return nil, apperr.BadRequest("Request payload is required")
	}
	req.Normalize()

	raw, err := s.repo.GetRawByID(ctx, id)
	if err != nil {
		if errors.Is(err, repository.ErrItemNotFound) {
			return nil, apperr.NotFound("Marketplace listing not found")
		}
		return nil, apperr.FormatInternal("MarketplaceService.GetRawByID", err, "Failed to retrieve marketplace listing")
	}

	if raw.UserID != userID {
		return nil, apperr.Forbidden("You do not have permission to modify this listing")
	}

	if req.Title != nil {
		if containsNUL(*req.Title) || len(*req.Title) < 2 {
			return nil, apperr.BadRequest("Title must be at least 2 characters")
		}
		raw.Title = *req.Title
	}
	if req.Location != nil {
		if containsNUL(*req.Location) || len(*req.Location) < 2 {
			return nil, apperr.BadRequest("Location must be at least 2 characters")
		}
		raw.Location = *req.Location
	}
	if req.Phone != nil {
		if containsNUL(*req.Phone) {
			return nil, apperr.BadRequest("Phone number contains invalid characters")
		}
		raw.Phone = *req.Phone
	}
	if req.Price != nil {
		price, err := normalizePrice(req.Price)
		if err != nil {
			return nil, err
		}
		raw.Price = price
	}
	if req.Status != nil && *req.Status != "" {
		raw.Status = model.ItemStatus(*req.Status)
	}
	if req.ImageKey != nil {
		imageKey, err := s.normalizeAndValidateImageKey(*req.ImageKey)
		if err != nil {
			return nil, err
		}
		raw.ImageKey = imageKey
	}

	if _, err := s.repo.Update(ctx, raw); err != nil {
		if errors.Is(err, repository.ErrItemNotFound) {
			return nil, apperr.NotFound("Marketplace listing not found")
		}
		return nil, apperr.FormatInternal("MarketplaceService.UpdateItem", err, "Failed to update marketplace listing")
	}

	detail, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return nil, apperr.FormatInternal("MarketplaceService.GetUpdatedItem", err, "Failed to retrieve updated marketplace listing")
	}

	s.enrichItemURLs(detail)
	return detail, nil
}

// DeleteItem verifies ownership, deletes the listing from PostgreSQL, and cleans up the R2 photo.
func (s *marketplaceServiceImpl) DeleteItem(ctx context.Context, userID uuid.UUID, id uuid.UUID) error {
	raw, err := s.repo.GetRawByID(ctx, id)
	if err != nil {
		if errors.Is(err, repository.ErrItemNotFound) {
			return apperr.NotFound("Marketplace listing not found")
		}
		return apperr.FormatInternal("MarketplaceService.DeleteItem", err, "Failed to retrieve marketplace listing")
	}

	if raw.UserID != userID {
		return apperr.Forbidden("You do not have permission to delete this listing")
	}

	if err := s.repo.Delete(ctx, id); err != nil {
		if errors.Is(err, repository.ErrItemNotFound) {
			return apperr.NotFound("Marketplace listing not found")
		}
		return apperr.FormatInternal("MarketplaceService.DeleteItem", err, "Failed to delete marketplace listing")
	}

	if raw.ImageKey != "" && s.r2Storage != nil {
		imageKey := raw.ImageKey
		go func() {
			delCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			defer cancel()
			if err := s.r2Storage.DeleteObject(delCtx, imageKey); err != nil {
				log.Printf("[Warning] Failed to delete marketplace R2 image key '%s': %v", imageKey, err)
			}
		}()
	}

	return nil
}

// GenerateUploadURL validates an image MIME type and returns a short-lived R2 presigned PUT URL.
func (s *marketplaceServiceImpl) GenerateUploadURL(
	ctx context.Context,
	userID uuid.UUID,
	req *dto.PresignImageRequest,
) (*dto.PresignImageResponse, error) {
	if s.r2Storage == nil {
		return nil, apperr.ServiceUnavailable("Cloud image storage is not configured")
	}
	if req == nil {
		return nil, apperr.BadRequest("Request payload is required")
	}

	ext, ok := storage.ImageExtensionForContentType(req.ContentType)
	if !ok {
		return nil, apperr.BadRequest("Unsupported image content type")
	}
	if strings.TrimSpace(req.Extension) != "" {
		ext = req.Extension
	}

	cleanContentType := strings.ToLower(strings.TrimSpace(req.ContentType))
	if idx := strings.Index(cleanContentType, ";"); idx != -1 {
		cleanContentType = strings.TrimSpace(cleanContentType[:idx])
	}

	key := s.r2Storage.GenerateMarketplaceKey(userID.String(), ext)
	uploadURL, err := s.r2Storage.GenerateAvatarUploadURL(ctx, key, cleanContentType)
	if err != nil {
		return nil, apperr.FormatInternal("MarketplaceService.GenerateUploadURL", err, "Failed to authorize photo upload")
	}

	return &dto.PresignImageResponse{
		UploadURL: uploadURL,
		Key:       key,
		PublicURL: s.r2Storage.MediaURL(key),
	}, nil
}

// UploadImage uploads verified image bytes directly to R2 on the server side.
func (s *marketplaceServiceImpl) UploadImage(
	ctx context.Context,
	userID uuid.UUID,
	contentType string,
	reader io.Reader,
	size int64,
) (*dto.PresignImageResponse, error) {
	if s.r2Storage == nil {
		return nil, apperr.ServiceUnavailable("Cloud image storage is not configured")
	}

	ext, ok := storage.ImageExtensionForContentType(contentType)
	if !ok {
		return nil, apperr.BadRequest("Unsupported image file type")
	}

	key := s.r2Storage.GenerateMarketplaceKey(userID.String(), ext)
	if err := s.r2Storage.UploadObject(ctx, key, contentType, reader, size); err != nil {
		return nil, apperr.FormatInternal("MarketplaceService.UploadImage", err, fmt.Sprintf("Failed to upload image (%s)", ext))
	}

	return &dto.PresignImageResponse{
		Key:       key,
		PublicURL: s.r2Storage.MediaURL(key),
	}, nil
}
