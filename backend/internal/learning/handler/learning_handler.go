package handler

import (
	"errors"
	"fmt"
	"strconv"
	"strings"

	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/learning/dto"
	"TemariCom/internal/learning/repository"
	"TemariCom/internal/learning/service"
	"TemariCom/internal/middleware/validator"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

type LearningHandler struct {
	service     service.LearningService
	authService authService.AuthService
}

func NewLearningHandler(
	service service.LearningService,
	authService authService.AuthService,
) *LearningHandler {
	return &LearningHandler{
		service:     service,
		authService: authService,
	}
}

// extractAuthUser strictly validates the active session token from Bearer header or cookie.
func (h *LearningHandler) extractAuthUser(c fiber.Ctx) (uuid.UUID, error) {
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

// extractOptionalAuthUser checks for an active session if provided, but does not reject guests.
func (h *LearningHandler) extractOptionalAuthUser(c fiber.Ctx) *uuid.UUID {
	authHeader := c.Get("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	if token == "" {
		token = c.Cookies("session_token")
	}
	if token == "" {
		return nil
	}

	user, err := h.authService.ValidateSession(c.Context(), token)
	if err != nil {
		return nil
	}

	return &user.ID
}

// ListMaterials: GET /api/v1/learning/materials
func (h *LearningHandler) ListMaterials(c fiber.Ctx) error {
	callerID := h.extractOptionalAuthUser(c)

	page, _ := strconv.Atoi(c.Query("page", "1"))
	if page < 1 {
		page = 1
	}
	limit, _ := strconv.Atoi(c.Query("limit", "20"))
	if limit < 1 || limit > 100 {
		limit = 20
	}

	search := c.Query("query")
	if search == "" {
		search = c.Query("q")
	}
	if search == "" {
		search = c.Query("search")
	}

	var instID *int64
	if instStr := c.Query("institution_id"); instStr != "" {
		if id, err := strconv.ParseInt(instStr, 10, 64); err == nil && id > 0 {
			instID = &id
		}
	}

	var deptID *int64
	if deptStr := c.Query("department_id"); deptStr != "" {
		if id, err := strconv.ParseInt(deptStr, 10, 64); err == nil && id > 0 {
			deptID = &id
		}
	}

	var targetUserID *uuid.UUID
	if userStr := c.Query("user_id"); userStr != "" {
		if uid, err := uuid.Parse(userStr); err == nil {
			targetUserID = &uid
		}
	}

	bookmarkedOnly := c.Query("bookmarked_only") == "true"
	likedOnly := c.Query("liked_only") == "true"

	filter := dto.ListLearningMaterialsFilter{
		Query:            strings.TrimSpace(search),
		PostType:         strings.ToLower(strings.TrimSpace(c.Query("post_type"))),
		MaterialCategory: strings.ToLower(strings.TrimSpace(c.Query("material_category"))),
		Subject:          strings.TrimSpace(c.Query("subject")),
		StudyLevel:       strings.ToLower(strings.TrimSpace(c.Query("study_level"))),
		InstitutionID:    instID,
		DepartmentID:     deptID,
		UserID:           targetUserID,
		Status:           strings.ToLower(strings.TrimSpace(c.Query("status"))),
		BookmarkedOnly:   bookmarkedOnly,
		LikedOnly:        likedOnly,
		SortBy:           strings.ToLower(strings.TrimSpace(c.Query("sort_by"))),
		Page:             page,
		Limit:            limit,
	}

	materials, total, err := h.service.ListMaterials(c.Context(), filter, callerID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to retrieve learning materials",
		})
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	if totalPages < 1 {
		totalPages = 1
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    materials,
		"meta": fiber.Map{
			"total":       total,
			"page":        page,
			"limit":       limit,
			"total_pages": totalPages,
		},
	})
}

// GetMaterial: GET /api/v1/learning/materials/:id
func (h *LearningHandler) GetMaterial(c fiber.Ctx) error {
	callerID := h.extractOptionalAuthUser(c)

	idParam := c.Params("id")
	materialID, err := uuid.Parse(idParam)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid material UUID parameter",
		})
	}

	material, err := h.service.GetMaterial(c.Context(), materialID, callerID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Learning material not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to load learning material",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    material,
	})
}

// CreateMaterial: POST /api/v1/learning/materials
func (h *LearningHandler) CreateMaterial(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to post learning materials",
		})
	}

	var req dto.CreateLearningMaterialRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	if validationErrors := validator.ValidateStruct(&req); len(validationErrors) > 0 {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"success": false,
			"errors":  validationErrors,
		})
	}

	material, err := h.service.CreateMaterial(c.Context(), userID, req)
	if err != nil {
		if errors.Is(err, service.ErrTitleRequired) ||
			errors.Is(err, service.ErrMediaKeyRequired) ||
			errors.Is(err, service.ErrExternalURLRequired) ||
			errors.Is(err, service.ErrInvalidPostType) ||
			errors.Is(err, service.ErrInvalidStatus) ||
			errors.Is(err, service.ErrInvalidCategory) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to create learning material",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    material,
	})
}

// UpdateMaterial: PATCH /api/v1/learning/materials/:id
func (h *LearningHandler) UpdateMaterial(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required",
		})
	}

	idParam := c.Params("id")
	materialID, err := uuid.Parse(idParam)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid material UUID parameter",
		})
	}

	var req dto.UpdateLearningMaterialRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request payload",
		})
	}

	if validationErrors := validator.ValidateStruct(&req); len(validationErrors) > 0 {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"success": false,
			"errors":  validationErrors,
		})
	}

	updated, err := h.service.UpdateMaterial(c.Context(), materialID, userID, req)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Learning material not found",
			})
		}
		if errors.Is(err, service.ErrPermissionDenied) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   "You can only modify materials you uploaded",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to update learning material",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    updated,
	})
}

// DeleteMaterial: DELETE /api/v1/learning/materials/:id
func (h *LearningHandler) DeleteMaterial(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required",
		})
	}

	idParam := c.Params("id")
	materialID, err := uuid.Parse(idParam)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid material UUID parameter",
		})
	}

	if err := h.service.DeleteMaterial(c.Context(), materialID, userID); err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Learning material not found",
			})
		}
		if errors.Is(err, service.ErrPermissionDenied) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"success": false,
				"error":   "You do not have permission to delete this material",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to delete learning material",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"message": "Learning material deleted successfully",
	})
}

// ToggleLike: POST /api/v1/learning/materials/:id/like
func (h *LearningHandler) ToggleLike(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required",
		})
	}

	idParam := c.Params("id")
	materialID, err := uuid.Parse(idParam)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid material UUID parameter",
		})
	}

	res, err := h.service.ToggleLike(c.Context(), materialID, userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to toggle like",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
	})
}

// ToggleBookmark: POST /api/v1/learning/materials/:id/bookmark
func (h *LearningHandler) ToggleBookmark(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required",
		})
	}

	idParam := c.Params("id")
	materialID, err := uuid.Parse(idParam)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid material UUID parameter",
		})
	}

	res, err := h.service.ToggleBookmark(c.Context(), materialID, userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to toggle bookmark",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
	})
}

// GenerateUploadURL: POST /api/v1/learning/upload-url
func (h *LearningHandler) GenerateUploadURL(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to upload learning media",
		})
	}

	var req dto.GenerateUploadURLRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	if validationErrors := validator.ValidateStruct(&req); len(validationErrors) > 0 {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"success": false,
			"errors":  validationErrors,
		})
	}

	res, err := h.service.GenerateUploadURL(c.Context(), userID, req)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   err.Error(),
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
	})
}

// UploadDirect: POST /api/v1/learning/upload
func (h *LearningHandler) UploadDirect(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to upload learning media",
		})
	}

	file, err := c.FormFile("file")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "No file provided in form field 'file'",
		})
	}

	// Max 50MB for learning media direct upload
	if file.Size > 50*1024*1024 {
		return c.Status(fiber.StatusRequestEntityTooLarge).JSON(fiber.Map{
			"success": false,
			"error":   "File exceeds 50MB upload limit",
		})
	}

	f, err := file.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to open uploaded file",
		})
	}
	defer f.Close()

	contentType := file.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	key, publicURL, err := h.service.UploadDirect(c.Context(), userID, file.Filename, contentType, f, file.Size)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fmt.Sprintf("Failed to store file: %v", err),
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"media_key":  key,
			"public_url": publicURL,
			"file_name":  file.Filename,
			"file_size":  file.Size,
			"mime_type":  contentType,
		},
	})
}

// GetSubjects: GET /api/v1/learning/subjects
func (h *LearningHandler) GetSubjects(c fiber.Ctx) error {
	subjects, err := h.service.GetPopularSubjects(c.Context())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to fetch subjects",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    subjects,
	})
}


// ListComments: GET /api/v1/learning/materials/:id/comments
func (h *LearningHandler) ListComments(c fiber.Ctx) error {
	callerID := h.extractOptionalAuthUser(c)
	materialID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid material ID",
		})
	}

	page, _ := strconv.Atoi(c.Query("page", "1"))
	limit, _ := strconv.Atoi(c.Query("limit", "50"))

	res, err := h.service.ListComments(c.Context(), materialID, callerID, page, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   err.Error(),
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res.Data,
		"meta": fiber.Map{
			"total":       res.Total,
			"page":        res.Page,
			"limit":       res.Limit,
			"total_pages": res.TotalPages,
		},
	})
}

// CreateComment: POST /api/v1/learning/materials/:id/comments
func (h *LearningHandler) CreateComment(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to comment",
		})
	}

	materialID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid material ID",
		})
	}

	var req dto.CreateCommentRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body",
		})
	}

	res, err := h.service.CreateComment(c.Context(), userID, materialID, req)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   err.Error(),
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    res,
	})
}

// ToggleCommentLike: POST /api/v1/learning/comments/:id/like
func (h *LearningHandler) ToggleCommentLike(c fiber.Ctx) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to like comment",
		})
	}

	commentID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid comment ID",
		})
	}

	res, err := h.service.ToggleCommentLike(c.Context(), commentID, userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   err.Error(),
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
	})
}
