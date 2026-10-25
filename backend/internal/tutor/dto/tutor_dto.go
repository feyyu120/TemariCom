package dto

import "github.com/google/uuid"

// CreateTutorProfileRequest represents the payload to register as a tutor
type CreateTutorProfileRequest struct {
	Headline         string     `json:"headline" validate:"required,min=5,max=255"`
	Bio              string     `json:"bio" validate:"required,min=10,max=3000"`
	TutoringType     string     `json:"tutoring_type" validate:"required,oneof=in_person online hybrid"`
	Subjects         []string   `json:"subjects" validate:"required,min=1,max=20"`
	Locations        []string   `json:"locations" validate:"max=20"`
	InstitutionID    *int64     `json:"institution_id,omitempty"`
	DepartmentID     *int64     `json:"department_id,omitempty"`
	PricingType      string     `json:"pricing_type" validate:"required,oneof=hourly per_session negotiable free"`
	HourlyRate       *float64   `json:"hourly_rate,omitempty" validate:"omitempty,gte=0"`
	Currency         string     `json:"currency" validate:"omitempty,max=10"`
	ExperienceYears  int        `json:"experience_years" validate:"gte=0,lte=50"`
	Availability     *string    `json:"availability,omitempty" validate:"omitempty,max=1000"`
	Phone            *string    `json:"phone,omitempty" validate:"omitempty,max=50"`
	TelegramUsername *string    `json:"telegram_username,omitempty" validate:"omitempty,max=100"`
}

// UpdateTutorProfileRequest represents the payload to update an existing tutor profile
type UpdateTutorProfileRequest struct {
	Headline         *string    `json:"headline,omitempty" validate:"omitempty,min=5,max=255"`
	Bio              *string    `json:"bio,omitempty" validate:"omitempty,min=10,max=3000"`
	TutoringType     *string    `json:"tutoring_type,omitempty" validate:"omitempty,oneof=in_person online hybrid"`
	Subjects         []string   `json:"subjects,omitempty" validate:"omitempty,min=1,max=20"`
	Locations        []string   `json:"locations,omitempty" validate:"omitempty,max=20"`
	InstitutionID    *int64     `json:"institution_id,omitempty"`
	DepartmentID     *int64     `json:"department_id,omitempty"`
	PricingType      *string    `json:"pricing_type,omitempty" validate:"omitempty,oneof=hourly per_session negotiable free"`
	HourlyRate       *float64   `json:"hourly_rate,omitempty" validate:"omitempty,gte=0"`
	Currency         *string    `json:"currency,omitempty" validate:"omitempty,max=10"`
	ExperienceYears  *int       `json:"experience_years,omitempty" validate:"omitempty,gte=0,lte=50"`
	Availability     *string    `json:"availability,omitempty" validate:"omitempty,max=1000"`
	Phone            *string    `json:"phone,omitempty" validate:"omitempty,max=50"`
	TelegramUsername *string    `json:"telegram_username,omitempty" validate:"omitempty,max=100"`
	IsActive         *bool      `json:"is_active,omitempty"`
}

// ListTutorsFilter represents search, filtering, and pagination parameters
type ListTutorsFilter struct {
	Query         string     `query:"query"`
	Subject       string     `query:"subject"`
	TutoringType  string     `query:"tutoring_type"`
	Location      string   `query:"location"`
	InstitutionID *int64   `query:"institution_id"`
	DepartmentID  *int64   `query:"department_id"`
	PricingType   string   `query:"pricing_type"`
	MinRate       *float64   `query:"min_rate"`
	MaxRate       *float64   `query:"max_rate"`
	MinRating     *float64   `query:"min_rating"`
	IsActive      *bool      `query:"is_active"`
	SortBy        string     `query:"sort_by"` // rating, newest, price_low, price_high, relevance
	Page          int        `query:"page"`
	Limit         int        `query:"limit"`
}

// CreateReviewRequest represents the payload to submit a rating and review for a tutor
type CreateReviewRequest struct {
	Rating  int     `json:"rating" validate:"required,min=1,max=5"`
	Comment *string `json:"comment,omitempty" validate:"omitempty,max=1500"`
}

// CreateTutorBookingRequest represents the payload to book or inquire with a tutor
type CreateTutorBookingRequest struct {
	Subject           string  `json:"subject" validate:"required,min=2,max=150"`
	Message           string  `json:"message" validate:"required,min=10,max=2000"`
	TutoringType      string  `json:"tutoring_type" validate:"required,oneof=in_person online hybrid"`
	PreferredSchedule *string `json:"preferred_schedule,omitempty" validate:"omitempty,max=500"`
}

// UpdateBookingStatusRequest represents the payload to accept/decline/complete a tutor request
type UpdateBookingStatusRequest struct {
	Status string `json:"status" validate:"required,oneof=accepted declined completed cancelled"`
}

// PaginationMeta provides standard pagination metadata
type PaginationMeta struct {
	Total      int64 `json:"total"`
	Page       int   `json:"page"`
	Limit      int   `json:"limit"`
	TotalPages int   `json:"total_pages"`
}

