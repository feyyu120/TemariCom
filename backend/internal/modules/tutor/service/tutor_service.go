package service

import (
	"context"
	"errors"
	"strings"

	"TemariCom/internal/modules/tutor/dto"
	"TemariCom/internal/modules/tutor/model"
	"TemariCom/internal/modules/tutor/repository"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

var (
	ErrHeadlineRequired      = errors.New("headline is required and must be between 5 and 255 characters")
	ErrBioRequired           = errors.New("bio is required and must be between 10 and 3000 characters")
	ErrSubjectsRequired      = errors.New("at least one subject is required")
	ErrInvalidTutoringType   = errors.New("tutoring_type must be in_person, online, or hybrid")
	ErrInvalidPricingType    = errors.New("pricing_type must be hourly, per_session, negotiable, or free")
	ErrSelfReviewNotAllowed  = errors.New("tutors cannot review their own profile")
	ErrSelfBookingNotAllowed = errors.New("tutors cannot book or inquire with themselves")
	ErrTutorInactive         = errors.New("tutor is currently inactive and not accepting booking requests")
	ErrInvalidRequestStatus  = errors.New("invalid request status")
	ErrUnauthorizedStatus    = errors.New("unauthorized to update this tutor request")
)

type TutorService interface {
	CreateTutorProfile(ctx context.Context, userID uuid.UUID, req dto.CreateTutorProfileRequest) (*model.TutorDetail, error)
	GetTutorByID(ctx context.Context, id uuid.UUID) (*model.TutorDetail, error)
	GetTutorByUserID(ctx context.Context, userID uuid.UUID) (*model.TutorDetail, error)
	UpdateTutorProfile(ctx context.Context, userID uuid.UUID, req dto.UpdateTutorProfileRequest) (*model.TutorDetail, error)
	SetTutorActiveStatus(ctx context.Context, userID uuid.UUID, isActive bool) error
	ListTutors(ctx context.Context, filter dto.ListTutorsFilter) ([]*model.TutorDetail, int64, error)

	CreateReview(ctx context.Context, studentID uuid.UUID, tutorID uuid.UUID, req dto.CreateReviewRequest) (*model.TutorReview, error)
	ListReviews(ctx context.Context, tutorID uuid.UUID, page, limit int) ([]*model.TutorReview, int64, error)

	CreateBookingRequest(ctx context.Context, studentID uuid.UUID, tutorID uuid.UUID, req dto.CreateTutorBookingRequest) (*model.TutorRequest, error)
	GetBookingRequest(ctx context.Context, callerID uuid.UUID, requestID uuid.UUID) (*model.TutorRequest, error)
	UpdateBookingStatus(ctx context.Context, callerID uuid.UUID, requestID uuid.UUID, req dto.UpdateBookingStatusRequest) (*model.TutorRequest, error)
	ListMyRequests(ctx context.Context, userID uuid.UUID, role string, page, limit int) ([]*model.TutorRequest, int64, error)
}

type tutorService struct {
	repo      repository.TutorRepository
	r2Storage *storage.R2Client
}

func NewTutorService(repo repository.TutorRepository, r2Storage *storage.R2Client) TutorService {
	return &tutorService{
		repo:      repo,
		r2Storage: r2Storage,
	}
}

func (s *tutorService) CreateTutorProfile(
	ctx context.Context,
	userID uuid.UUID,
	req dto.CreateTutorProfileRequest,
) (*model.TutorDetail, error) {
	headline := strings.TrimSpace(req.Headline)
	if len(headline) < 5 || len(headline) > 255 {
		return nil, ErrHeadlineRequired
	}

	bio := strings.TrimSpace(req.Bio)
	if len(bio) < 10 || len(bio) > 3000 {
		return nil, ErrBioRequired
	}

	subjects := s.cleanStringArray(req.Subjects)
	if len(subjects) == 0 {
		return nil, ErrSubjectsRequired
	}

	tutoringType := model.TutoringType(strings.ToLower(strings.TrimSpace(req.TutoringType)))
	switch tutoringType {
	case model.TutoringTypeInPerson, model.TutoringTypeOnline, model.TutoringTypeHybrid:
	default:
		return nil, ErrInvalidTutoringType
	}

	pricingType := model.PricingType(strings.ToLower(strings.TrimSpace(req.PricingType)))
	switch pricingType {
	case model.PricingTypeHourly, model.PricingTypePerSession, model.PricingTypeNegotiable, model.PricingTypeFree:
	default:
		return nil, ErrInvalidPricingType
	}

	currency := strings.ToUpper(strings.TrimSpace(req.Currency))
	if currency == "" {
		currency = "ETB"
	}

	locations := s.cleanStringArray(req.Locations)

	tutor := &model.Tutor{
		UserID:           userID,
		Headline:         headline,
		Bio:              bio,
		TutoringType:     tutoringType,
		Subjects:         subjects,
		Locations:        locations,
		InstitutionID:    req.InstitutionID,
		DepartmentID:     req.DepartmentID,
		PricingType:      pricingType,
		HourlyRate:       req.HourlyRate,
		Currency:         currency,
		ExperienceYears:  req.ExperienceYears,
		Availability:     s.trimStringPtr(req.Availability),
		Phone:            s.trimStringPtr(req.Phone),
		TelegramUsername: s.trimStringPtr(req.TelegramUsername),
		IsActive:         true,
	}

	if err := s.repo.CreateTutor(ctx, tutor); err != nil {
		return nil, err
	}

	detail, err := s.repo.GetTutorByID(ctx, tutor.ID)
	if err != nil {
		return nil, err
	}

	s.enrichTutorDetail(detail)
	return detail, nil
}

func (s *tutorService) GetTutorByID(ctx context.Context, id uuid.UUID) (*model.TutorDetail, error) {
	detail, err := s.repo.GetTutorByID(ctx, id)
	if err != nil {
		return nil, err
	}
	s.enrichTutorDetail(detail)
	return detail, nil
}

func (s *tutorService) GetTutorByUserID(ctx context.Context, userID uuid.UUID) (*model.TutorDetail, error) {
	detail, err := s.repo.GetTutorByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	s.enrichTutorDetail(detail)
	return detail, nil
}

func (s *tutorService) UpdateTutorProfile(
	ctx context.Context,
	userID uuid.UUID,
	req dto.UpdateTutorProfileRequest,
) (*model.TutorDetail, error) {
	existing, err := s.repo.GetTutorByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}

	if req.Headline != nil {
		h := strings.TrimSpace(*req.Headline)
		if len(h) < 5 || len(h) > 255 {
			return nil, ErrHeadlineRequired
		}
		existing.Headline = h
	}

	if req.Bio != nil {
		b := strings.TrimSpace(*req.Bio)
		if len(b) < 10 || len(b) > 3000 {
			return nil, ErrBioRequired
		}
		existing.Bio = b
	}

	if req.TutoringType != nil {
		tt := model.TutoringType(strings.ToLower(strings.TrimSpace(*req.TutoringType)))
		switch tt {
		case model.TutoringTypeInPerson, model.TutoringTypeOnline, model.TutoringTypeHybrid:
			existing.TutoringType = tt
		default:
			return nil, ErrInvalidTutoringType
		}
	}

	if req.Subjects != nil {
		clean := s.cleanStringArray(req.Subjects)
		if len(clean) == 0 {
			return nil, ErrSubjectsRequired
		}
		existing.Subjects = clean
	}

	if req.Locations != nil {
		existing.Locations = s.cleanStringArray(req.Locations)
	}

	if req.InstitutionID != nil {
		existing.InstitutionID = req.InstitutionID
	}

	if req.DepartmentID != nil {
		existing.DepartmentID = req.DepartmentID
	}

	if req.PricingType != nil {
		pt := model.PricingType(strings.ToLower(strings.TrimSpace(*req.PricingType)))
		switch pt {
		case model.PricingTypeHourly, model.PricingTypePerSession, model.PricingTypeNegotiable, model.PricingTypeFree:
			existing.PricingType = pt
		default:
			return nil, ErrInvalidPricingType
		}
	}

	if req.HourlyRate != nil {
		existing.HourlyRate = req.HourlyRate
	}

	if req.Currency != nil {
		c := strings.ToUpper(strings.TrimSpace(*req.Currency))
		if c != "" {
			existing.Currency = c
		}
	}

	if req.ExperienceYears != nil {
		existing.ExperienceYears = *req.ExperienceYears
	}

	if req.Availability != nil {
		existing.Availability = s.trimStringPtr(req.Availability)
	}

	if req.Phone != nil {
		existing.Phone = s.trimStringPtr(req.Phone)
	}

	if req.TelegramUsername != nil {
		existing.TelegramUsername = s.trimStringPtr(req.TelegramUsername)
	}

	if req.IsActive != nil {
		existing.IsActive = *req.IsActive
	}

	if err := s.repo.UpdateTutor(ctx, &existing.Tutor); err != nil {
		return nil, err
	}

	detail, err := s.repo.GetTutorByID(ctx, existing.ID)
	if err != nil {
		return nil, err
	}

	s.enrichTutorDetail(detail)
	return detail, nil
}

func (s *tutorService) SetTutorActiveStatus(ctx context.Context, userID uuid.UUID, isActive bool) error {
	existing, err := s.repo.GetTutorByUserID(ctx, userID)
	if err != nil {
		return err
	}
	return s.repo.SetTutorActiveStatus(ctx, existing.ID, isActive)
}

func (s *tutorService) ListTutors(
	ctx context.Context,
	filter dto.ListTutorsFilter,
) ([]*model.TutorDetail, int64, error) {
	if filter.Page <= 0 {
		filter.Page = 1
	}
	if filter.Limit <= 0 || filter.Limit > 100 {
		filter.Limit = 20
	}

	items, total, err := s.repo.ListTutors(ctx, filter)
	if err != nil {
		return nil, 0, err
	}

	for _, item := range items {
		s.enrichTutorDetail(item)
	}

	return items, total, nil
}

func (s *tutorService) CreateReview(
	ctx context.Context,
	studentID uuid.UUID,
	tutorID uuid.UUID,
	req dto.CreateReviewRequest,
) (*model.TutorReview, error) {
	tutor, err := s.repo.GetTutorByID(ctx, tutorID)
	if err != nil {
		return nil, err
	}

	// Prevent tutor from reviewing themselves
	if tutor.UserID == studentID {
		return nil, ErrSelfReviewNotAllowed
	}

	if req.Rating < 1 || req.Rating > 5 {
		return nil, errors.New("rating must be between 1 and 5")
	}

	rev := &model.TutorReview{
		TutorID:   tutorID,
		StudentID: studentID,
		Rating:    req.Rating,
		Comment:   s.trimStringPtr(req.Comment),
	}

	if err := s.repo.CreateOrUpdateReview(ctx, rev); err != nil {
		return nil, err
	}

	if rev.Student.AvatarURL != nil && *rev.Student.AvatarURL != "" && s.r2Storage != nil {
		resolved := s.r2Storage.AvatarURL(*rev.Student.AvatarURL)
		rev.Student.AvatarURL = &resolved
	}

	return rev, nil
}

func (s *tutorService) ListReviews(
	ctx context.Context,
	tutorID uuid.UUID,
	page, limit int,
) ([]*model.TutorReview, int64, error) {
	reviews, total, err := s.repo.ListReviews(ctx, tutorID, page, limit)
	if err != nil {
		return nil, 0, err
	}

	for _, r := range reviews {
		if r.Student.AvatarURL != nil && *r.Student.AvatarURL != "" && s.r2Storage != nil {
			resolved := s.r2Storage.AvatarURL(*r.Student.AvatarURL)
			r.Student.AvatarURL = &resolved
		}
	}

	return reviews, total, nil
}

func (s *tutorService) CreateBookingRequest(
	ctx context.Context,
	studentID uuid.UUID,
	tutorID uuid.UUID,
	req dto.CreateTutorBookingRequest,
) (*model.TutorRequest, error) {
	tutor, err := s.repo.GetTutorByID(ctx, tutorID)
	if err != nil {
		return nil, err
	}

	// Prevent booking self
	if tutor.UserID == studentID {
		return nil, ErrSelfBookingNotAllowed
	}

	if !tutor.IsActive {
		return nil, ErrTutorInactive
	}

	subject := strings.TrimSpace(req.Subject)
	if len(subject) < 2 || len(subject) > 150 {
		return nil, errors.New("subject must be between 2 and 150 characters")
	}

	message := strings.TrimSpace(req.Message)
	if len(message) < 10 || len(message) > 2000 {
		return nil, errors.New("message must be between 10 and 2000 characters")
	}

	tutoringType := model.TutoringType(strings.ToLower(strings.TrimSpace(req.TutoringType)))
	switch tutoringType {
	case model.TutoringTypeInPerson, model.TutoringTypeOnline, model.TutoringTypeHybrid:
	default:
		return nil, ErrInvalidTutoringType
	}

	booking := &model.TutorRequest{
		TutorID:           tutorID,
		StudentID:         studentID,
		Subject:           subject,
		Message:           message,
		TutoringType:      tutoringType,
		PreferredSchedule: s.trimStringPtr(req.PreferredSchedule),
		Status:            model.RequestStatusPending,
	}

	if err := s.repo.CreateRequest(ctx, booking); err != nil {
		return nil, err
	}

	booking.TutorHeadline = tutor.Headline
	return booking, nil
}

func (s *tutorService) GetBookingRequest(
	ctx context.Context,
	callerID uuid.UUID,
	requestID uuid.UUID,
) (*model.TutorRequest, error) {
	req, err := s.repo.GetRequestByID(ctx, requestID)
	if err != nil {
		return nil, err
	}

	tutor, err := s.repo.GetTutorByID(ctx, req.TutorID)
	if err != nil {
		return nil, err
	}

	// Authorization: only student or tutor can view
	if req.StudentID != callerID && tutor.UserID != callerID {
		return nil, repository.ErrUnauthorized
	}

	if req.Student.AvatarURL != nil && *req.Student.AvatarURL != "" && s.r2Storage != nil {
		resolved := s.r2Storage.AvatarURL(*req.Student.AvatarURL)
		req.Student.AvatarURL = &resolved
	}

	return req, nil
}

func (s *tutorService) UpdateBookingStatus(
	ctx context.Context,
	callerID uuid.UUID,
	requestID uuid.UUID,
	req dto.UpdateBookingStatusRequest,
) (*model.TutorRequest, error) {
	existing, err := s.repo.GetRequestByID(ctx, requestID)
	if err != nil {
		return nil, err
	}

	tutor, err := s.repo.GetTutorByID(ctx, existing.TutorID)
	if err != nil {
		return nil, err
	}

	status := model.RequestStatus(strings.ToLower(strings.TrimSpace(req.Status)))
	switch status {
	case model.RequestStatusAccepted, model.RequestStatusDeclined, model.RequestStatusCompleted:
		// Only tutor can accept, decline, or complete
		if tutor.UserID != callerID {
			return nil, ErrUnauthorizedStatus
		}
	case model.RequestStatusCancelled:
		// Student or tutor can cancel
		if existing.StudentID != callerID && tutor.UserID != callerID {
			return nil, ErrUnauthorizedStatus
		}
	default:
		return nil, ErrInvalidRequestStatus
	}

	if err := s.repo.UpdateRequestStatus(ctx, requestID, status); err != nil {
		return nil, err
	}

	existing.Status = status
	return existing, nil
}

func (s *tutorService) ListMyRequests(
	ctx context.Context,
	userID uuid.UUID,
	role string,
	page, limit int,
) ([]*model.TutorRequest, int64, error) {
	var requests []*model.TutorRequest
	var total int64
	var err error

	if role == "tutor" {
		requests, total, err = s.repo.ListRequestsByTutorUserID(ctx, userID, page, limit)
	} else {
		requests, total, err = s.repo.ListRequestsByStudentID(ctx, userID, page, limit)
	}

	if err != nil {
		return nil, 0, err
	}

	for _, r := range requests {
		if r.Student.AvatarURL != nil && *r.Student.AvatarURL != "" && s.r2Storage != nil {
			resolved := s.r2Storage.AvatarURL(*r.Student.AvatarURL)
			r.Student.AvatarURL = &resolved
		}
	}

	return requests, total, nil
}

func (s *tutorService) enrichTutorDetail(detail *model.TutorDetail) {
	if detail == nil {
		return
	}
	if detail.Author.AvatarURL != nil && *detail.Author.AvatarURL != "" && s.r2Storage != nil {
		resolved := s.r2Storage.AvatarURL(*detail.Author.AvatarURL)
		detail.Author.AvatarURL = &resolved
	}
}

func (s *tutorService) cleanStringArray(arr []string) []string {
	if len(arr) == 0 {
		return []string{}
	}
	seen := make(map[string]bool)
	var result []string
	for _, item := range arr {
		cleaned := strings.TrimSpace(item)
		if len(cleaned) > 0 {
			lower := strings.ToLower(cleaned)
			if !seen[lower] {
				seen[lower] = true
				result = append(result, cleaned)
				if len(result) >= 20 {
					break
				}
			}
		}
	}
	return result
}

func (s *tutorService) trimStringPtr(ptr *string) *string {
	if ptr == nil {
		return nil
	}
	t := strings.TrimSpace(*ptr)
	if t == "" {
		return nil
	}
	return &t
}
