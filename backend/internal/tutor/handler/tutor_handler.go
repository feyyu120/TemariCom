package handler

import (
	"errors"
	"strconv"
	"strings"

	"TemariCom/internal/auth/service"
	"TemariCom/internal/tutor/dto"
	"TemariCom/internal/tutor/repository"
	tutorSvc "TemariCom/internal/tutor/service"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

type TutorHandler struct {
	service     tutorSvc.TutorService
	authService service.AuthService
}

func NewTutorHandler(svc tutorSvc.TutorService, authService service.AuthService) *TutorHandler {
	return &TutorHandler{
		service:     svc,
		authService: authService,
	}
}

// extractAuthUser strictly validates the active session token
func (h *TutorHandler) extractAuthUser(c fiber.Ctx) (uuid.UUID, error) {
	authHeader := c.Get("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	if token == "" {
		token = c.Cookies("session_token")
	}
	if token == "" {
		return uuid.Nil, errors.New("unauthorized: missing session token")
	}

	user, err := h.authService.ValidateSession(c.Context(), token)
	if err != nil {
		return uuid.Nil, err
	}

	return user.ID, nil
}

// RegisterTutorProfile: POST /api/v1/tutor/profile
func (h *TutorHandler) RegisterTutorProfile(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	var req dto.CreateTutorProfileRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	detail, err := h.service.CreateTutorProfile(c.Context(), userID, req)
	if err != nil {
		if errors.Is(err, repository.ErrAlreadyExists) {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"success": false,
				"error":   "You already have an active tutor profile",
			})
		}
		if errors.Is(err, tutorSvc.ErrHeadlineRequired) ||
			errors.Is(err, tutorSvc.ErrBioRequired) ||
			errors.Is(err, tutorSvc.ErrSubjectsRequired) ||
			errors.Is(err, tutorSvc.ErrInvalidTutoringType) ||
			errors.Is(err, tutorSvc.ErrInvalidPricingType) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to create tutor profile",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    detail,
		"message": "Tutor profile created successfully",
	})
}

// GetMyTutorProfile: GET /api/v1/tutor/profile/me
func (h *TutorHandler) GetMyTutorProfile(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	detail, err := h.service.GetTutorByUserID(c.Context(), userID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Tutor profile not found for current user",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to retrieve tutor profile",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    detail,
	})
}

// UpdateTutorProfile: PUT /api/v1/tutor/profile
func (h *TutorHandler) UpdateTutorProfile(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	var req dto.UpdateTutorProfileRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	detail, err := h.service.UpdateTutorProfile(c.Context(), userID, req)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Tutor profile not found",
			})
		}
		if errors.Is(err, tutorSvc.ErrHeadlineRequired) ||
			errors.Is(err, tutorSvc.ErrBioRequired) ||
			errors.Is(err, tutorSvc.ErrSubjectsRequired) ||
			errors.Is(err, tutorSvc.ErrInvalidTutoringType) ||
			errors.Is(err, tutorSvc.ErrInvalidPricingType) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to update tutor profile",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    detail,
		"message": "Tutor profile updated successfully",
	})
}

// SetTutorActiveStatus: PATCH /api/v1/tutor/profile/status
func (h *TutorHandler) SetTutorActiveStatus(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	var body struct {
		IsActive bool `json:"is_active"`
	}
	if err := c.Bind().Body(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	if err := h.service.SetTutorActiveStatus(c.Context(), userID, body.IsActive); err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Tutor profile not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to update tutor active status",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"message": "Tutor active status updated",
	})
}

// GetTutorByID: GET /api/v1/tutor/tutors/:id
func (h *TutorHandler) GetTutorByID(c fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid tutor ID format",
		})
	}

	detail, err := h.service.GetTutorByID(c.Context(), id)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Tutor not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to retrieve tutor profile",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    detail,
	})
}

// ListTutors: GET /api/v1/tutor/tutors
func (h *TutorHandler) ListTutors(c fiber.Ctx) error {
	page, _ := strconv.Atoi(c.Query("page", "1"))
	if page < 1 {
		page = 1
	}

	limit, _ := strconv.Atoi(c.Query("limit", "20"))
	if limit < 1 || limit > 100 {
		limit = 20
	}

	var instID *int64
	if instStr := c.Query("institution_id"); instStr != "" {
		if parsed, err := strconv.ParseInt(instStr, 10, 64); err == nil {
			instID = &parsed
		}
	}

	var deptID *int64
	if deptStr := c.Query("department_id"); deptStr != "" {
		if parsed, err := strconv.ParseInt(deptStr, 10, 64); err == nil {
			deptID = &parsed
		}
	}

	var minRate *float64
	if minRateStr := c.Query("min_rate"); minRateStr != "" {
		if parsed, err := strconv.ParseFloat(minRateStr, 64); err == nil {
			minRate = &parsed
		}
	}

	var maxRate *float64
	if maxRateStr := c.Query("max_rate"); maxRateStr != "" {
		if parsed, err := strconv.ParseFloat(maxRateStr, 64); err == nil {
			maxRate = &parsed
		}
	}

	var minRating *float64
	if minRatingStr := c.Query("min_rating"); minRatingStr != "" {
		if parsed, err := strconv.ParseFloat(minRatingStr, 64); err == nil {
			minRating = &parsed
		}
	}

	var isActive *bool
	if activeStr := c.Query("is_active"); activeStr != "" {
		parsed := strings.EqualFold(activeStr, "true") || activeStr == "1"
		isActive = &parsed
	}

	filter := dto.ListTutorsFilter{
		Query:         strings.TrimSpace(c.Query("query")),
		Subject:       strings.TrimSpace(c.Query("subject")),
		TutoringType:  strings.ToLower(strings.TrimSpace(c.Query("tutoring_type"))),
		Location:      strings.TrimSpace(c.Query("location")),
		InstitutionID: instID,
		DepartmentID:  deptID,
		PricingType:   strings.ToLower(strings.TrimSpace(c.Query("pricing_type"))),
		MinRate:       minRate,
		MaxRate:       maxRate,
		MinRating:     minRating,
		IsActive:      isActive,
		SortBy:        strings.ToLower(strings.TrimSpace(c.Query("sort_by"))),
		Page:          page,
		Limit:         limit,
	}

	items, total, err := h.service.ListTutors(c.Context(), filter)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to search tutors",
		})
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	if totalPages < 1 {
		totalPages = 1
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    items,
		"meta": dto.PaginationMeta{
			Total:      total,
			Page:       page,
			Limit:      limit,
			TotalPages: totalPages,
		},
	})
}

// CreateReview: POST /api/v1/tutor/tutors/:id/reviews
func (h *TutorHandler) CreateReview(c fiber.Ctx) error {
	studentID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	tutorID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid tutor ID format",
		})
	}

	var req dto.CreateReviewRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	rev, err := h.service.CreateReview(c.Context(), studentID, tutorID, req)
	if err != nil {
		if errors.Is(err, tutorSvc.ErrSelfReviewNotAllowed) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		}
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Tutor not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to submit review",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    rev,
		"message": "Review submitted successfully",
	})
}

// ListReviews: GET /api/v1/tutor/tutors/:id/reviews
func (h *TutorHandler) ListReviews(c fiber.Ctx) error {
	tutorID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid tutor ID format",
		})
	}

	page, _ := strconv.Atoi(c.Query("page", "1"))
	limit, _ := strconv.Atoi(c.Query("limit", "20"))

	reviews, total, err := h.service.ListReviews(c.Context(), tutorID, page, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to list reviews",
		})
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	if totalPages < 1 {
		totalPages = 1
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    reviews,
		"meta": dto.PaginationMeta{
			Total:      total,
			Page:       page,
			Limit:      limit,
			TotalPages: totalPages,
		},
	})
}

// CreateBookingRequest: POST /api/v1/tutor/tutors/:id/requests
func (h *TutorHandler) CreateBookingRequest(c fiber.Ctx) error {
	studentID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	tutorID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid tutor ID format",
		})
	}

	var req dto.CreateTutorBookingRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	booking, err := h.service.CreateBookingRequest(c.Context(), studentID, tutorID, req)
	if err != nil {
		if errors.Is(err, tutorSvc.ErrSelfBookingNotAllowed) ||
			errors.Is(err, tutorSvc.ErrTutorInactive) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		}
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Tutor not found",
			})
		}
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   err.Error(),
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    booking,
		"message": "Tutoring request sent successfully",
	})
}

// GetBookingRequest: GET /api/v1/tutor/requests/:id
func (h *TutorHandler) GetBookingRequest(c fiber.Ctx) error {
	callerID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	reqID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request ID format",
		})
	}

	booking, err := h.service.GetBookingRequest(c.Context(), callerID, reqID)
	if err != nil {
		if errors.Is(err, repository.ErrUnauthorized) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   "You are not authorized to view this request",
			})
		}
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Tutoring request not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to retrieve booking request",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    booking,
	})
}

// UpdateBookingStatus: PATCH /api/v1/tutor/requests/:id/status
func (h *TutorHandler) UpdateBookingStatus(c fiber.Ctx) error {
	callerID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	reqID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request ID format",
		})
	}

	var req dto.UpdateBookingStatusRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	booking, err := h.service.UpdateBookingStatus(c.Context(), callerID, reqID, req)
	if err != nil {
		if errors.Is(err, tutorSvc.ErrUnauthorizedStatus) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   "You are not authorized to perform this status update",
			})
		}
		if errors.Is(err, tutorSvc.ErrInvalidRequestStatus) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		}
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Tutoring request not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to update booking status",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    booking,
		"message": "Booking status updated",
	})
}

// ListMyRequests: GET /api/v1/tutor/requests/my
func (h *TutorHandler) ListMyRequests(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Unauthorized",
		})
	}

	role := strings.ToLower(strings.TrimSpace(c.Query("role", "student")))
	page, _ := strconv.Atoi(c.Query("page", "1"))
	limit, _ := strconv.Atoi(c.Query("limit", "20"))

	requests, total, err := h.service.ListMyRequests(c.Context(), userID, role, page, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to list requests",
		})
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	if totalPages < 1 {
		totalPages = 1
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    requests,
		"meta": dto.PaginationMeta{
			Total:      total,
			Page:       page,
			Limit:      limit,
			TotalPages: totalPages,
		},
	})
}

