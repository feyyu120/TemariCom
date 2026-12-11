package handler

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/tutor/dto"
	"TemariCom/internal/modules/tutor/repository"
	tutorSvc "TemariCom/internal/modules/tutor/service"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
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
func (h *TutorHandler) extractAuthUser(c *gin.Context) (uuid.UUID, error) {
	authHeader := c.GetHeader("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	if token == "" {
		if cookieTok, err := c.Cookie("session_token"); err == nil {
			token = cookieTok
		}
	}
	if token == "" {
		return uuid.Nil, errors.New("unauthorized: missing session token")
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil {
		return uuid.Nil, err
	}

	return user.ID, nil
}

// RegisterTutorProfile: POST /api/v1/tutor/profile
func (h *TutorHandler) RegisterTutorProfile(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	var req dto.CreateTutorProfileRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	detail, err := h.service.CreateTutorProfile(c.Request.Context(), userID, req)
	if err != nil {
		if errors.Is(err, repository.ErrAlreadyExists) {
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"error":   "You already have an active tutor profile",
			})
			return
		}
		if errors.Is(err, tutorSvc.ErrHeadlineRequired) ||
			errors.Is(err, tutorSvc.ErrBioRequired) ||
			errors.Is(err, tutorSvc.ErrSubjectsRequired) ||
			errors.Is(err, tutorSvc.ErrInvalidTutoringType) ||
			errors.Is(err, tutorSvc.ErrInvalidPricingType) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to create tutor profile",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    detail,
		"message": "Tutor profile created successfully",
	})
}

// GetMyTutorProfile: GET /api/v1/tutor/profile/me
func (h *TutorHandler) GetMyTutorProfile(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	detail, err := h.service.GetTutorByUserID(c.Request.Context(), userID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Tutor profile not found for current user",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve tutor profile",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    detail,
	})
}

// UpdateTutorProfile: PUT /api/v1/tutor/profile
func (h *TutorHandler) UpdateTutorProfile(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	var req dto.UpdateTutorProfileRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	detail, err := h.service.UpdateTutorProfile(c.Request.Context(), userID, req)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Tutor profile not found",
			})
			return
		}
		if errors.Is(err, tutorSvc.ErrHeadlineRequired) ||
			errors.Is(err, tutorSvc.ErrBioRequired) ||
			errors.Is(err, tutorSvc.ErrSubjectsRequired) ||
			errors.Is(err, tutorSvc.ErrInvalidTutoringType) ||
			errors.Is(err, tutorSvc.ErrInvalidPricingType) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update tutor profile",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    detail,
		"message": "Tutor profile updated successfully",
	})
}

// SetTutorActiveStatus: PATCH /api/v1/tutor/profile/status
func (h *TutorHandler) SetTutorActiveStatus(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	var body struct {
		IsActive bool `json:"is_active"`
	}
	if err := validators.BindJSON(c.Request.Body, &body, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	if err := h.service.SetTutorActiveStatus(c.Request.Context(), userID, body.IsActive); err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Tutor profile not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update tutor active status",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Tutor active status updated",
	})
}

// GetTutorByID: GET /api/v1/tutor/tutors/:id
func (h *TutorHandler) GetTutorByID(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid tutor ID format",
		})
		return
	}

	detail, err := h.service.GetTutorByID(c.Request.Context(), id)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Tutor not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve tutor profile",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    detail,
	})
}

// ListTutors: GET /api/v1/tutor/tutors
func (h *TutorHandler) ListTutors(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}

	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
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

	items, total, err := h.service.ListTutors(c.Request.Context(), filter)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to search tutors",
		})
		return
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	if totalPages < 1 {
		totalPages = 1
	}

	c.JSON(http.StatusOK, gin.H{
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
func (h *TutorHandler) CreateReview(c *gin.Context) {
	studentID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	tutorID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid tutor ID format",
		})
		return
	}

	var req dto.CreateReviewRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	rev, err := h.service.CreateReview(c.Request.Context(), studentID, tutorID, req)
	if err != nil {
		if errors.Is(err, tutorSvc.ErrSelfReviewNotAllowed) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return
		}
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Tutor not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to submit review",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    rev,
		"message": "Review submitted successfully",
	})
}

// ListReviews: GET /api/v1/tutor/tutors/:id/reviews
func (h *TutorHandler) ListReviews(c *gin.Context) {
	tutorID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid tutor ID format",
		})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))

	reviews, total, err := h.service.ListReviews(c.Request.Context(), tutorID, page, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to list reviews",
		})
		return
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	if totalPages < 1 {
		totalPages = 1
	}

	c.JSON(http.StatusOK, gin.H{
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
func (h *TutorHandler) CreateBookingRequest(c *gin.Context) {
	studentID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	tutorID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid tutor ID format",
		})
		return
	}

	var req dto.CreateTutorBookingRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	booking, err := h.service.CreateBookingRequest(c.Request.Context(), studentID, tutorID, req)
	if err != nil {
		if errors.Is(err, tutorSvc.ErrSelfBookingNotAllowed) ||
			errors.Is(err, tutorSvc.ErrTutorInactive) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return
		}
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Tutor not found",
			})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   err.Error(),
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    booking,
		"message": "Tutoring request sent successfully",
	})
}

// GetBookingRequest: GET /api/v1/tutor/requests/:id
func (h *TutorHandler) GetBookingRequest(c *gin.Context) {
	callerID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	reqID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request ID format",
		})
		return
	}

	booking, err := h.service.GetBookingRequest(c.Request.Context(), callerID, reqID)
	if err != nil {
		if errors.Is(err, repository.ErrUnauthorized) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You are not authorized to view this request",
			})
			return
		}
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Tutoring request not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve booking request",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    booking,
	})
}

// UpdateBookingStatus: PATCH /api/v1/tutor/requests/:id/status
func (h *TutorHandler) UpdateBookingStatus(c *gin.Context) {
	callerID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	reqID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request ID format",
		})
		return
	}

	var req dto.UpdateBookingStatusRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	booking, err := h.service.UpdateBookingStatus(c.Request.Context(), callerID, reqID, req)
	if err != nil {
		if errors.Is(err, tutorSvc.ErrUnauthorizedStatus) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You are not authorized to perform this status update",
			})
			return
		}
		if errors.Is(err, tutorSvc.ErrInvalidRequestStatus) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return
		}
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Tutoring request not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update booking status",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    booking,
		"message": "Booking status updated",
	})
}

// ListMyRequests: GET /api/v1/tutor/requests/my
func (h *TutorHandler) ListMyRequests(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	role := strings.ToLower(strings.TrimSpace(c.DefaultQuery("role", "student")))
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))

	requests, total, err := h.service.ListMyRequests(c.Request.Context(), userID, role, page, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to list requests",
		})
		return
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	if totalPages < 1 {
		totalPages = 1
	}

	c.JSON(http.StatusOK, gin.H{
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
