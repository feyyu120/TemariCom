package dto

import (
	"time"

	"TemariCom/internal/modules/institution/model"
)

// CreateInstitutionRequest defines the payload for creating an institution.
type CreateInstitutionRequest struct {
	Name            string   `json:"name" validate:"required,min=2,max=200"`
	Slug            *string  `json:"slug,omitempty" validate:"omitempty,max=220"`
	City            string   `json:"city" validate:"required,min=2,max=120"`
	Region          *string  `json:"region,omitempty" validate:"omitempty,max=120"`
	CountryCode     *string  `json:"country_code,omitempty" validate:"omitempty,len=2"`
	InstitutionType *string  `json:"institution_type,omitempty" validate:"omitempty,oneof=school college university other"`
	LogoURL         *string  `json:"logo_url,omitempty" validate:"omitempty,max=500"`
	Description     *string  `json:"description,omitempty" validate:"omitempty,max=5000"`
	WebsiteURL      *string  `json:"website_url,omitempty" validate:"omitempty,max=500"`
	Latitude        *float64 `json:"latitude,omitempty" validate:"omitempty,latitude"`
	Longitude       *float64 `json:"longitude,omitempty" validate:"omitempty,longitude"`
	GooglePlaceID   *string  `json:"google_place_id,omitempty" validate:"omitempty,max=255"`
	IsFeatured      *bool    `json:"is_featured,omitempty"`
}

// UpdateInstitutionRequest defines partial updates for an institution.
type UpdateInstitutionRequest struct {
	Name            *string  `json:"name,omitempty" validate:"omitempty,min=2,max=200"`
	Slug            *string  `json:"slug,omitempty" validate:"omitempty,max=220"`
	City            *string  `json:"city,omitempty" validate:"omitempty,min=2,max=120"`
	Region          *string  `json:"region,omitempty" validate:"omitempty,max=120"`
	CountryCode     *string  `json:"country_code,omitempty" validate:"omitempty,len=2"`
	InstitutionType *string  `json:"institution_type,omitempty" validate:"omitempty,oneof=school college university other"`
	LogoURL         *string  `json:"logo_url,omitempty" validate:"omitempty,max=500"`
	Description     *string  `json:"description,omitempty" validate:"omitempty,max=5000"`
	WebsiteURL      *string  `json:"website_url,omitempty" validate:"omitempty,max=500"`
	Latitude        *float64 `json:"latitude,omitempty" validate:"omitempty,latitude"`
	Longitude       *float64 `json:"longitude,omitempty" validate:"omitempty,longitude"`
	GooglePlaceID   *string  `json:"google_place_id,omitempty" validate:"omitempty,max=255"`
	IsFeatured      *bool    `json:"is_featured,omitempty"`
	IsActive        *bool    `json:"is_active,omitempty"`
}

// InstitutionFilter defines query parameters for searching and listing institutions.
type InstitutionFilter struct {
	City            string `query:"city"`
	Region          string `query:"region"`
	CountryCode     string `query:"country_code"`
	InstitutionType string `query:"institution_type"`
	IsFeatured      *bool  `query:"is_featured"`
	IsActive        *bool  `query:"is_active"`
	Search          string `query:"search"`
	Page            int    `query:"page"`
	Limit           int    `query:"limit"`
}

// CreateDepartmentRequest defines payload for creating a department within an institution.
type CreateDepartmentRequest struct {
	Name        string  `json:"name" validate:"required,min=2,max=200"`
	Code        *string `json:"code,omitempty" validate:"omitempty,max=50"`
	Description *string `json:"description,omitempty" validate:"omitempty,max=2000"`
}

// UpdateDepartmentRequest defines partial updates for a department.
type UpdateDepartmentRequest struct {
	Name        *string `json:"name,omitempty" validate:"omitempty,min=2,max=200"`
	Code        *string `json:"code,omitempty" validate:"omitempty,max=50"`
	Description *string `json:"description,omitempty" validate:"omitempty,max=2000"`
	IsActive    *bool   `json:"is_active,omitempty"`
}

// DepartmentResponse represents serialized department data for clients.
type DepartmentResponse struct {
	ID            int64     `json:"id"`
	InstitutionID int64     `json:"institution_id"`
	Name          string    `json:"name"`
	Code          *string   `json:"code,omitempty"`
	Description   *string   `json:"description,omitempty"`
	IsActive      bool      `json:"is_active"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// InstitutionResponse represents serialized institution data for clients.
type InstitutionResponse struct {
	ID              int64                `json:"id"`
	Name            string               `json:"name"`
	Slug            string               `json:"slug"`
	City            string               `json:"city"`
	Region          *string              `json:"region,omitempty"`
	CountryCode     string               `json:"country_code"`
	InstitutionType string               `json:"institution_type"`
	LogoURL         *string              `json:"logo_url,omitempty"`
	Description     *string              `json:"description,omitempty"`
	WebsiteURL      *string              `json:"website_url,omitempty"`
	Latitude        *float64             `json:"latitude,omitempty"`
	Longitude       *float64             `json:"longitude,omitempty"`
	GooglePlaceID   *string              `json:"google_place_id,omitempty"`
	IsFeatured      bool                 `json:"is_featured"`
	IsActive        bool                 `json:"is_active"`
	DepartmentCount int64                `json:"department_count"`
	Departments     []DepartmentResponse `json:"departments,omitempty"`
	CreatedAt       time.Time            `json:"created_at"`
	UpdatedAt       time.Time            `json:"updated_at"`
}

// PaginationMeta standardizes pagination metadata across responses.
type PaginationMeta struct {
	Total   int64 `json:"total"`
	Page    int   `json:"page"`
	Limit   int   `json:"limit"`
	HasMore bool  `json:"has_more"`
}

// InstitutionListResponse formats the paginated response for listing institutions.
type InstitutionListResponse struct {
	Institutions []InstitutionResponse `json:"institutions"`
	Pagination   PaginationMeta        `json:"pagination"`
}

// PresignLogoRequest requests a Cloudflare R2 presigned upload URL for institution logos.
type PresignLogoRequest struct {
	Extension   string `json:"extension" validate:"omitempty,max=10"`
	ContentType string `json:"content_type" validate:"required,max=50"`
}

// PresignLogoResponse returns upload URL and public URL.
type PresignLogoResponse struct {
	UploadURL string `json:"upload_url"`
	Key       string `json:"key"`
	PublicURL string `json:"public_url"`
}

// ToDepartmentResponse converts model.Department to DepartmentResponse.
func ToDepartmentResponse(d model.Department) DepartmentResponse {
	return DepartmentResponse{
		ID:            d.ID,
		InstitutionID: d.InstitutionID,
		Name:          d.Name,
		Code:          d.Code,
		Description:   d.Description,
		IsActive:      d.IsActive,
		CreatedAt:     d.CreatedAt,
		UpdatedAt:     d.UpdatedAt,
	}
}
