package model

import (
	"time"

	"github.com/google/uuid"
)

type TutoringType string

const (
	TutoringTypeInPerson TutoringType = "in_person"
	TutoringTypeOnline   TutoringType = "online"
	TutoringTypeHybrid   TutoringType = "hybrid"
)

type PricingType string

const (
	PricingTypeHourly     PricingType = "hourly"
	PricingTypePerSession PricingType = "per_session"
	PricingTypeNegotiable PricingType = "negotiable"
	PricingTypeFree       PricingType = "free"
)

type RequestStatus string

const (
	RequestStatusPending   RequestStatus = "pending"
	RequestStatusAccepted  RequestStatus = "accepted"
	RequestStatusDeclined  RequestStatus = "declined"
	RequestStatusCompleted RequestStatus = "completed"
	RequestStatusCancelled RequestStatus = "cancelled"
)

// Tutor represents the database model for a tutor profile
type Tutor struct {
	ID               uuid.UUID    `json:"id" db:"id"`
	UserID           uuid.UUID    `json:"user_id" db:"user_id"`
	Headline         string       `json:"headline" db:"headline"`
	Bio              string       `json:"bio" db:"bio"`
	TutoringType     TutoringType `json:"tutoring_type" db:"tutoring_type"`
	Subjects         []string     `json:"subjects" db:"subjects"`
	Locations        []string     `json:"locations" db:"locations"`
	InstitutionID    *int64       `json:"institution_id,omitempty" db:"institution_id"`
	DepartmentID     *int64       `json:"department_id,omitempty" db:"department_id"`
	PricingType      PricingType  `json:"pricing_type" db:"pricing_type"`
	HourlyRate       *float64     `json:"hourly_rate,omitempty" db:"hourly_rate"`
	Currency         string       `json:"currency" db:"currency"`
	ExperienceYears  int          `json:"experience_years" db:"experience_years"`
	Availability     *string      `json:"availability,omitempty" db:"availability"`
	Phone            *string      `json:"phone,omitempty" db:"phone"`
	TelegramUsername *string      `json:"telegram_username,omitempty" db:"telegram_username"`
	IsActive         bool         `json:"is_active" db:"is_active"`
	IsVerified       bool         `json:"is_verified" db:"is_verified"`
	RatingAverage    float64      `json:"rating_average" db:"rating_average"`
	ReviewCount      int          `json:"review_count" db:"review_count"`
	StudentCount     int          `json:"student_count" db:"student_count"`
	CreatedAt        time.Time    `json:"created_at" db:"created_at"`
	UpdatedAt        time.Time    `json:"updated_at" db:"updated_at"`
}

// AuthorInfo provides profile context of the tutor user
type AuthorInfo struct {
	ID              uuid.UUID `json:"id"`
	FullName        string    `json:"full_name"`
	Username        string    `json:"username"`
	AvatarURL       *string   `json:"avatar_url,omitempty"`
	InstitutionName *string   `json:"institution_name,omitempty"`
	DepartmentName  *string   `json:"department_name,omitempty"`
}

// TutorDetail aggregates the Tutor listing with author user information
type TutorDetail struct {
	Tutor
	Author AuthorInfo `json:"author"`
}

// TutorReview represents a student's review of a tutor
type TutorReview struct {
	ID        uuid.UUID  `json:"id" db:"id"`
	TutorID   uuid.UUID  `json:"tutor_id" db:"tutor_id"`
	StudentID uuid.UUID  `json:"student_id" db:"student_id"`
	Rating    int        `json:"rating" db:"rating"`
	Comment   *string    `json:"comment,omitempty" db:"comment"`
	CreatedAt time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt time.Time  `json:"updated_at" db:"updated_at"`
	Student   AuthorInfo `json:"student"`
}

// TutorRequest represents a booking inquiry from a student to a tutor
type TutorRequest struct {
	ID                uuid.UUID     `json:"id" db:"id"`
	TutorID           uuid.UUID     `json:"tutor_id" db:"tutor_id"`
	StudentID         uuid.UUID     `json:"student_id" db:"student_id"`
	Subject           string        `json:"subject" db:"subject"`
	Message           string        `json:"message" db:"message"`
	TutoringType      TutoringType  `json:"tutoring_type" db:"tutoring_type"`
	PreferredSchedule *string       `json:"preferred_schedule,omitempty" db:"preferred_schedule"`
	Status            RequestStatus `json:"status" db:"status"`
	CreatedAt         time.Time     `json:"created_at" db:"created_at"`
	UpdatedAt         time.Time     `json:"updated_at" db:"updated_at"`
	Student           AuthorInfo    `json:"student"`
	TutorHeadline     string        `json:"tutor_headline,omitempty"`
}

