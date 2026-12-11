package service_test

import (
	"context"
	"strings"
	"testing"
	"time"

	"TemariCom/internal/modules/tutor/dto"
	"TemariCom/internal/modules/tutor/model"
	"TemariCom/internal/modules/tutor/repository"
	"TemariCom/internal/modules/tutor/service"

	"github.com/google/uuid"
)

type mockTutorRepo struct {
	tutors   map[uuid.UUID]*model.Tutor
	byUser   map[uuid.UUID]uuid.UUID
	reviews  map[string]*model.TutorReview
	requests map[uuid.UUID]*model.TutorRequest
}

func newMockTutorRepo() *mockTutorRepo {
	return &mockTutorRepo{
		tutors:   make(map[uuid.UUID]*model.Tutor),
		byUser:   make(map[uuid.UUID]uuid.UUID),
		reviews:  make(map[string]*model.TutorReview),
		requests: make(map[uuid.UUID]*model.TutorRequest),
	}
}

func (m *mockTutorRepo) CreateTutor(ctx context.Context, t *model.Tutor) error {
	if _, exists := m.byUser[t.UserID]; exists {
		return repository.ErrAlreadyExists
	}
	if t.ID == uuid.Nil {
		t.ID = uuid.New()
	}
	now := time.Now()
	t.CreatedAt = now
	t.UpdatedAt = now
	m.tutors[t.ID] = t
	m.byUser[t.UserID] = t.ID
	return nil
}

func (m *mockTutorRepo) GetTutorByID(ctx context.Context, id uuid.UUID) (*model.TutorDetail, error) {
	t, ok := m.tutors[id]
	if !ok {
		return nil, repository.ErrNotFound
	}
	return &model.TutorDetail{
		Tutor: *t,
		Author: model.AuthorInfo{
			ID:       t.UserID,
			FullName: "Tutor One",
			Username: "tutorone",
		},
	}, nil
}

func (m *mockTutorRepo) GetTutorByUserID(ctx context.Context, userID uuid.UUID) (*model.TutorDetail, error) {
	id, ok := m.byUser[userID]
	if !ok {
		return nil, repository.ErrNotFound
	}
	return m.GetTutorByID(ctx, id)
}

func (m *mockTutorRepo) UpdateTutor(ctx context.Context, t *model.Tutor) error {
	existing, ok := m.tutors[t.ID]
	if !ok {
		return repository.ErrNotFound
	}
	t.UpdatedAt = time.Now()
	*existing = *t
	return nil
}

func (m *mockTutorRepo) SetTutorActiveStatus(ctx context.Context, tutorID uuid.UUID, isActive bool) error {
	t, ok := m.tutors[tutorID]
	if !ok {
		return repository.ErrNotFound
	}
	t.IsActive = isActive
	t.UpdatedAt = time.Now()
	return nil
}

func (m *mockTutorRepo) ListTutors(ctx context.Context, filter dto.ListTutorsFilter) ([]*model.TutorDetail, int64, error) {
	var results []*model.TutorDetail
	for _, t := range m.tutors {
		if filter.IsActive != nil && t.IsActive != *filter.IsActive {
			continue
		}
		if filter.TutoringType != "" && filter.TutoringType != "all" && string(t.TutoringType) != filter.TutoringType {
			continue
		}
		if filter.Query != "" {
			q := strings.ToLower(filter.Query)
			matchHeadline := strings.Contains(strings.ToLower(t.Headline), q)
			matchBio := strings.Contains(strings.ToLower(t.Bio), q)
			if !matchHeadline && !matchBio {
				continue
			}
		}
		detail, _ := m.GetTutorByID(ctx, t.ID)
		results = append(results, detail)
	}
	return results, int64(len(results)), nil
}

func (m *mockTutorRepo) CreateOrUpdateReview(ctx context.Context, rev *model.TutorReview) error {
	key := rev.TutorID.String() + ":" + rev.StudentID.String()
	if rev.ID == uuid.Nil {
		rev.ID = uuid.New()
	}
	now := time.Now()
	rev.CreatedAt = now
	rev.UpdatedAt = now
	m.reviews[key] = rev

	// Recalculate rating average on tutor
	if t, ok := m.tutors[rev.TutorID]; ok {
		var sum int
		var count int
		for _, r := range m.reviews {
			if r.TutorID == rev.TutorID {
				sum += r.Rating
				count++
			}
		}
		t.ReviewCount = count
		if count > 0 {
			t.RatingAverage = float64(sum) / float64(count)
		}
	}
	return nil
}

func (m *mockTutorRepo) ListReviews(ctx context.Context, tutorID uuid.UUID, page, limit int) ([]*model.TutorReview, int64, error) {
	var list []*model.TutorReview
	for _, r := range m.reviews {
		if r.TutorID == tutorID {
			list = append(list, r)
		}
	}
	return list, int64(len(list)), nil
}

func (m *mockTutorRepo) CreateRequest(ctx context.Context, req *model.TutorRequest) error {
	if req.ID == uuid.Nil {
		req.ID = uuid.New()
	}
	now := time.Now()
	req.CreatedAt = now
	req.UpdatedAt = now
	m.requests[req.ID] = req
	return nil
}

func (m *mockTutorRepo) GetRequestByID(ctx context.Context, id uuid.UUID) (*model.TutorRequest, error) {
	req, ok := m.requests[id]
	if !ok {
		return nil, repository.ErrNotFound
	}
	return req, nil
}

func (m *mockTutorRepo) UpdateRequestStatus(ctx context.Context, id uuid.UUID, status model.RequestStatus) error {
	req, ok := m.requests[id]
	if !ok {
		return repository.ErrNotFound
	}
	req.Status = status
	req.UpdatedAt = time.Now()
	return nil
}

func (m *mockTutorRepo) ListRequestsByStudentID(ctx context.Context, studentID uuid.UUID, page, limit int) ([]*model.TutorRequest, int64, error) {
	var list []*model.TutorRequest
	for _, req := range m.requests {
		if req.StudentID == studentID {
			list = append(list, req)
		}
	}
	return list, int64(len(list)), nil
}

func (m *mockTutorRepo) ListRequestsByTutorUserID(ctx context.Context, tutorUserID uuid.UUID, page, limit int) ([]*model.TutorRequest, int64, error) {
	tutorID, ok := m.byUser[tutorUserID]
	if !ok {
		return []*model.TutorRequest{}, 0, nil
	}
	var list []*model.TutorRequest
	for _, req := range m.requests {
		if req.TutorID == tutorID {
			list = append(list, req)
		}
	}
	return list, int64(len(list)), nil
}

// ============================================================
// TESTS
// ============================================================

func TestTutorService_CreateTutorProfile(t *testing.T) {
	repo := newMockTutorRepo()
	svc := service.NewTutorService(repo, nil)
	ctx := context.Background()

	tutorUserID := uuid.New()

	// 1. Validation failure: headline too short
	_, err := svc.CreateTutorProfile(ctx, tutorUserID, dto.CreateTutorProfileRequest{
		Headline:     "Hi",
		Bio:          "Valid bio with more than 10 characters",
		TutoringType: "hybrid",
		Subjects:     []string{"Math"},
		PricingType:  "hourly",
	})
	if err == nil || !strings.Contains(err.Error(), "headline") {
		t.Fatalf("expected headline error, got: %v", err)
	}

	// 2. Validation failure: missing subjects
	_, err = svc.CreateTutorProfile(ctx, tutorUserID, dto.CreateTutorProfileRequest{
		Headline:     "Senior Mathematics Tutor",
		Bio:          "Valid bio with more than 10 characters",
		TutoringType: "hybrid",
		Subjects:     []string{},
		PricingType:  "hourly",
	})
	if err == nil || !strings.Contains(err.Error(), "subject") {
		t.Fatalf("expected subject error, got: %v", err)
	}

	// 3. Validation failure: invalid tutoring type
	_, err = svc.CreateTutorProfile(ctx, tutorUserID, dto.CreateTutorProfileRequest{
		Headline:     "Senior Mathematics Tutor",
		Bio:          "Valid bio with more than 10 characters",
		TutoringType: "telepathic",
		Subjects:     []string{"Math"},
		PricingType:  "hourly",
	})
	if err == nil || !strings.Contains(err.Error(), "tutoring_type") {
		t.Fatalf("expected tutoring_type error, got: %v", err)
	}

	// 4. Successful creation
	rate := 250.0
	detail, err := svc.CreateTutorProfile(ctx, tutorUserID, dto.CreateTutorProfileRequest{
		Headline:     "Senior Mathematics & Python Tutor",
		Bio:          "Passionate engineering student helping peers ace calculus and coding.",
		TutoringType: "hybrid",
		Subjects:     []string{"Calculus", "Python Programming"},
		Locations:    []string{"Addis Ababa", "Online"},
		PricingType:  "hourly",
		HourlyRate:   &rate,
	})
	if err != nil {
		t.Fatalf("unexpected error creating tutor: %v", err)
	}
	if detail.Headline != "Senior Mathematics & Python Tutor" {
		t.Errorf("unexpected headline: %s", detail.Headline)
	}
	if len(detail.Subjects) != 2 {
		t.Errorf("expected 2 subjects, got %d", len(detail.Subjects))
	}

	// 5. Duplicate creation check: same user cannot create a second tutor profile
	_, err = svc.CreateTutorProfile(ctx, tutorUserID, dto.CreateTutorProfileRequest{
		Headline:     "Another headline",
		Bio:          "Another valid bio for this tutor",
		TutoringType: "online",
		Subjects:     []string{"Physics"},
		PricingType:  "per_session",
	})
	if err == nil || err != repository.ErrAlreadyExists {
		t.Fatalf("expected ErrAlreadyExists, got: %v", err)
	}
}

func TestTutorService_UpdateProfileAndStatus(t *testing.T) {
	repo := newMockTutorRepo()
	svc := service.NewTutorService(repo, nil)
	ctx := context.Background()

	tutorUserID := uuid.New()
	detail, err := svc.CreateTutorProfile(ctx, tutorUserID, dto.CreateTutorProfileRequest{
		Headline:     "Mathematics Tutor for AAU Students",
		Bio:          "Providing detailed problem solving sessions for STEM students.",
		TutoringType: "in_person",
		Subjects:     []string{"Calculus"},
		PricingType:  "hourly",
	})
	if err != nil {
		t.Fatalf("failed to create tutor: %v", err)
	}

	// Update headline and subjects
	newHeadline := "Senior Mathematics & Physics Tutor"
	updated, err := svc.UpdateTutorProfile(ctx, tutorUserID, dto.UpdateTutorProfileRequest{
		Headline: &newHeadline,
		Subjects: []string{"Calculus", "Linear Algebra", "Physics I"},
	})
	if err != nil {
		t.Fatalf("failed to update tutor: %v", err)
	}
	if updated.Headline != newHeadline {
		t.Errorf("expected headline %s, got %s", newHeadline, updated.Headline)
	}
	if len(updated.Subjects) != 3 {
		t.Errorf("expected 3 subjects, got %d", len(updated.Subjects))
	}

	// Toggle active status
	err = svc.SetTutorActiveStatus(ctx, tutorUserID, false)
	if err != nil {
		t.Fatalf("failed to deactivate tutor: %v", err)
	}
	fetched, err := svc.GetTutorByID(ctx, detail.ID)
	if err != nil {
		t.Fatalf("failed to get tutor: %v", err)
	}
	if fetched.IsActive != false {
		t.Errorf("expected tutor to be inactive")
	}
}

func TestTutorService_ReviewsAndRatings(t *testing.T) {
	repo := newMockTutorRepo()
	svc := service.NewTutorService(repo, nil)
	ctx := context.Background()

	tutorUserID := uuid.New()
	tutor, err := svc.CreateTutorProfile(ctx, tutorUserID, dto.CreateTutorProfileRequest{
		Headline:     "Computer Science Instructor",
		Bio:          "Full stack web development and algorithms tutor.",
		TutoringType: "online",
		Subjects:     []string{"Algorithms", "Go", "React Native"},
		PricingType:  "hourly",
	})
	if err != nil {
		t.Fatalf("failed to create tutor: %v", err)
	}

	// Self-review prevention
	_, err = svc.CreateReview(ctx, tutorUserID, tutor.ID, dto.CreateReviewRequest{
		Rating: 5,
	})
	if err == nil || err != service.ErrSelfReviewNotAllowed {
		t.Fatalf("expected ErrSelfReviewNotAllowed, got: %v", err)
	}

	// Student leaves review
	studentID := uuid.New()
	comment := "Excellent tutor, explained recursion very clearly!"
	rev, err := svc.CreateReview(ctx, studentID, tutor.ID, dto.CreateReviewRequest{
		Rating:  5,
		Comment: &comment,
	})
	if err != nil {
		t.Fatalf("failed to create review: %v", err)
	}
	if rev.Rating != 5 {
		t.Errorf("expected rating 5, got %d", rev.Rating)
	}

	// List reviews
	reviews, total, err := svc.ListReviews(ctx, tutor.ID, 1, 10)
	if err != nil {
		t.Fatalf("failed to list reviews: %v", err)
	}
	if total != 1 || len(reviews) != 1 {
		t.Errorf("expected 1 review, got total=%d len=%d", total, len(reviews))
	}
}

func TestTutorService_BookingLifecycle(t *testing.T) {
	repo := newMockTutorRepo()
	svc := service.NewTutorService(repo, nil)
	ctx := context.Background()

	tutorUserID := uuid.New()
	tutor, err := svc.CreateTutorProfile(ctx, tutorUserID, dto.CreateTutorProfileRequest{
		Headline:     "Physics and Mechanics Specialist",
		Bio:          "Mechanical engineering top graduate offering tutoring.",
		TutoringType: "hybrid",
		Subjects:     []string{"Applied Mechanics"},
		PricingType:  "hourly",
	})
	if err != nil {
		t.Fatalf("failed to create tutor: %v", err)
	}

	studentID := uuid.New()

	// 1. Prevent self-booking
	_, err = svc.CreateBookingRequest(ctx, tutorUserID, tutor.ID, dto.CreateTutorBookingRequest{
		Subject:      "Applied Mechanics",
		Message:      "I want to book myself",
		TutoringType: "online",
	})
	if err == nil || err != service.ErrSelfBookingNotAllowed {
		t.Fatalf("expected ErrSelfBookingNotAllowed, got: %v", err)
	}

	// 2. Student books tutor
	sched := "Fridays after 3 PM"
	booking, err := svc.CreateBookingRequest(ctx, studentID, tutor.ID, dto.CreateTutorBookingRequest{
		Subject:           "Applied Mechanics",
		Message:           "Need help preparing for the midterm exam next week.",
		TutoringType:      "in_person",
		PreferredSchedule: &sched,
	})
	if err != nil {
		t.Fatalf("failed to create booking: %v", err)
	}
	if booking.Status != model.RequestStatusPending {
		t.Errorf("expected pending status, got %s", booking.Status)
	}

	// 3. Tutor accepts request
	accepted, err := svc.UpdateBookingStatus(ctx, tutorUserID, booking.ID, dto.UpdateBookingStatusRequest{
		Status: "accepted",
	})
	if err != nil {
		t.Fatalf("failed to accept booking: %v", err)
	}
	if accepted.Status != model.RequestStatusAccepted {
		t.Errorf("expected accepted status, got %s", accepted.Status)
	}

	// 4. Unauthorized user tries to update status
	strangerID := uuid.New()
	_, err = svc.UpdateBookingStatus(ctx, strangerID, booking.ID, dto.UpdateBookingStatusRequest{
		Status: "declined",
	})
	if err == nil || err != service.ErrUnauthorizedStatus {
		t.Fatalf("expected ErrUnauthorizedStatus, got: %v", err)
	}

	// 5. Student lists their requests
	studentRequests, total, err := svc.ListMyRequests(ctx, studentID, "student", 1, 10)
	if err != nil {
		t.Fatalf("failed to list student requests: %v", err)
	}
	if total != 1 || len(studentRequests) != 1 {
		t.Errorf("expected 1 student request, got %d", total)
	}

	// 6. Tutor lists incoming requests
	tutorRequests, total, err := svc.ListMyRequests(ctx, tutorUserID, "tutor", 1, 10)
	if err != nil {
		t.Fatalf("failed to list tutor requests: %v", err)
	}
	if total != 1 || len(tutorRequests) != 1 {
		t.Errorf("expected 1 tutor request, got %d", total)
	}
}
