package model

import "time"

// InstitutionType represents the categorization of an educational institution.
type InstitutionType string

const (
	InstitutionTypeSchool     InstitutionType = "school"
	InstitutionTypeCollege    InstitutionType = "college"
	InstitutionTypeUniversity InstitutionType = "university"
	InstitutionTypeOther      InstitutionType = "other"
)

// Institution represents the PostgreSQL database entity for the institutions table.
type Institution struct {
	ID              int64           `json:"id" db:"id"`
	Name            string          `json:"name" db:"name"`
	Slug            string          `json:"slug" db:"slug"`
	City            string          `json:"city" db:"city"`
	Region          *string         `json:"region,omitempty" db:"region"`
	CountryCode     string          `json:"country_code" db:"country_code"`
	InstitutionType InstitutionType `json:"institution_type" db:"institution_type"`
	LogoURL         *string         `json:"logo_url,omitempty" db:"logo_url"`
	Description     *string         `json:"description,omitempty" db:"description"`
	WebsiteURL      *string         `json:"website_url,omitempty" db:"website_url"`
	Latitude        *float64        `json:"latitude,omitempty" db:"latitude"`
	Longitude       *float64        `json:"longitude,omitempty" db:"longitude"`
	GooglePlaceID   *string         `json:"google_place_id,omitempty" db:"google_place_id"`
	IsFeatured      bool            `json:"is_featured" db:"is_featured"`
	IsActive        bool            `json:"is_active" db:"is_active"`
	CreatedAt       time.Time       `json:"created_at" db:"created_at"`
	UpdatedAt       time.Time       `json:"updated_at" db:"updated_at"`
}

// Department represents an academic department within an institution.
type Department struct {
	ID            int64     `json:"id" db:"id"`
	InstitutionID int64     `json:"institution_id" db:"institution_id"`
	Name          string    `json:"name" db:"name"`
	Code          *string   `json:"code,omitempty" db:"code"`
	Description   *string   `json:"description,omitempty" db:"description"`
	IsActive      bool      `json:"is_active" db:"is_active"`
	CreatedAt     time.Time `json:"created_at" db:"created_at"`
	UpdatedAt     time.Time `json:"updated_at" db:"updated_at"`
}

// InstitutionWithDepartmentCount combines institution data with an aggregated department count.
type InstitutionWithDepartmentCount struct {
	Institution
	DepartmentCount int64 `json:"department_count" db:"department_count"`
}

