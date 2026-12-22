package dto

import (
	"strings"

	"TemariCom/internal/modules/marketplace/model"

	"github.com/google/uuid"
)

// CreateItemRequest validates creation of a new marketplace listing.
type CreateItemRequest struct {
	Title    string   `json:"title" validate:"required,min=2,max=150"`
	Location string   `json:"location" validate:"required,min=2,max=255"`
	Price    *float64 `json:"price" validate:"required,gte=0,lte=100000000"`
	Phone    string   `json:"phone" validate:"required,phone,max=30"`
	ImageKey string   `json:"image_key" validate:"required,min=3,max=500"`
	Currency string   `json:"currency" validate:"omitempty,max=10"`
}

// Normalize trims user-supplied whitespace before validation and persistence.
func (r *CreateItemRequest) Normalize() {
	if r == nil {
		return
	}
	r.Title = strings.TrimSpace(r.Title)
	r.Location = strings.TrimSpace(r.Location)
	r.Phone = strings.TrimSpace(r.Phone)
	r.ImageKey = strings.TrimSpace(r.ImageKey)
	r.Currency = strings.ToUpper(strings.TrimSpace(r.Currency))
	if r.Currency == "" {
		r.Currency = "ETB"
	}
}

// UpdateItemRequest supports partial updates by the listing owner.
type UpdateItemRequest struct {
	Title    *string  `json:"title" validate:"omitempty,min=2,max=150"`
	Location *string  `json:"location" validate:"omitempty,min=2,max=255"`
	Price    *float64 `json:"price" validate:"omitempty,gte=0,lte=100000000"`
	Phone    *string  `json:"phone" validate:"omitempty,phone,max=30"`
	Status   *string  `json:"status" validate:"omitempty,oneof=active sold closed"`
	ImageKey *string  `json:"image_key" validate:"omitempty,min=3,max=500"`
}

// Normalize trims optional string fields when present.
func (r *UpdateItemRequest) Normalize() {
	if r == nil {
		return
	}
	if r.Title != nil {
		trimmed := strings.TrimSpace(*r.Title)
		r.Title = &trimmed
	}
	if r.Location != nil {
		trimmed := strings.TrimSpace(*r.Location)
		r.Location = &trimmed
	}
	if r.Phone != nil {
		trimmed := strings.TrimSpace(*r.Phone)
		r.Phone = &trimmed
	}
	if r.Status != nil {
		trimmed := strings.ToLower(strings.TrimSpace(*r.Status))
		r.Status = &trimmed
	}
	if r.ImageKey != nil {
		trimmed := strings.TrimSpace(*r.ImageKey)
		r.ImageKey = &trimmed
	}
}

// PresignImageRequest requests a presigned Cloudflare R2 PUT URL for product photos.
type PresignImageRequest struct {
	Extension   string `json:"extension" validate:"omitempty,max=10"`
	ContentType string `json:"content_type" validate:"required,max=50"`
}

// PresignImageResponse returns upload target URL, storage key, and CDN URL.
type PresignImageResponse struct {
	UploadURL string `json:"upload_url,omitempty"`
	Key       string `json:"key"`
	PublicURL string `json:"public_url"`
}

// ItemFilterQuery defines list query filters and pagination bounds.
type ItemFilterQuery struct {
	Status string
	Search string
	UserID *uuid.UUID
	Page   int
	Limit  int
}

// PaginationMeta standardizes list pagination metadata.
type PaginationMeta struct {
	Total   int64 `json:"total"`
	Page    int   `json:"page"`
	Limit   int   `json:"limit"`
	HasMore bool  `json:"has_more"`
}

// ItemListResponse wraps paginated marketplace listings.
type ItemListResponse struct {
	Items      []model.MarketplaceItemDetail `json:"items"`
	Pagination PaginationMeta                `json:"pagination"`
}
