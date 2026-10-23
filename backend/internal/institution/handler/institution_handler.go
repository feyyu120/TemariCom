package handler

import (
	"errors"
	"log"
	"strconv"
	"strings"

	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/institution/dto"
	"TemariCom/internal/institution/repository"
	"TemariCom/internal/institution/service"
	"TemariCom/internal/middleware/validator"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

type InstitutionHandler struct {
	service     service.InstitutionService
	authService authService.AuthService
}

func NewInstitutionHandler(
	service service.InstitutionService,
	authService authService.AuthService,
) *InstitutionHandler {
	return &InstitutionHandler{
		service:     service,
		authService: authService,
	}
}

// extractAuthUser strictly validates the active session token from Bearer header or cookie.
func (h *InstitutionHandler) extractAuthUser(c fiber.Ctx) (uuid.UUID, error) {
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

// GetInstitutions handles GET /api/v1/institutions
func (h *InstitutionHandler) GetInstitutions(c fiber.Ctx) error {
	page, _ := strconv.Atoi(c.Query("page", "1"))
	limit, _ := strconv.Atoi(c.Query("limit", "20"))
	search := c.Query("search")
	if search == "" {
		search = c.Query("q")
	}

	var isFeatured *bool
	if fStr := c.Query("is_featured"); fStr != "" {
		val := fStr == "true" || fStr == "1"
		isFeatured = &val
	}

	filter := dto.InstitutionFilter{
		City:            strings.TrimSpace(c.Query("city")),
		Region:          strings.TrimSpace(c.Query("region")),
		CountryCode:     strings.TrimSpace(c.Query("country_code")),
		InstitutionType: strings.ToLower(strings.TrimSpace(c.Query("institution_type"))),
		IsFeatured:      isFeatured,
		Search:          strings.TrimSpace(search),
		Page:            page,
		Limit:           limit,
	}

	res, err := h.service.ListInstitutions(c.Context(), filter)
	if err != nil {
		log.Printf("[InstitutionHandler.GetInstitutions] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to load institutions",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success":    true,
		"data":       res.Institutions,
		"pagination": res.Pagination,
	})
}

// GetInstitution handles GET /api/v1/institutions/:idOrSlug
func (h *InstitutionHandler) GetInstitution(c fiber.Ctx) error {
	param := c.Params("idOrSlug")
	includeDepts := c.Query("include_departments", "true") == "true"

	// If integer, lookup by ID; otherwise by slug
	id, err := strconv.ParseInt(param, 10, 64)
	var inst *dto.InstitutionResponse
	if err == nil {
		inst, err = h.service.GetInstitutionByID(c.Context(), id, includeDepts)
	} else {
		inst, err = h.service.GetInstitutionBySlug(c.Context(), param, includeDepts)
	}

	if err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Institution not found",
			})
		}
		log.Printf("[InstitutionHandler.GetInstitution] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to retrieve institution",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    inst,
	})
}

// CreateInstitution handles POST /api/v1/institutions
func (h *InstitutionHandler) CreateInstitution(c fiber.Ctx) error {
	_, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to create institution",
		})
	}

	var req dto.CreateInstitutionRequest
	if err := c.Bind().JSON(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body format",
		})
	}

	if validationErrors := validator.ValidateStruct(&req); len(validationErrors) > 0 {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"success": false,
			"errors":  validationErrors,
		})
	}

	inst, err := h.service.CreateInstitution(c.Context(), &req)
	if err != nil {
		if errors.Is(err, repository.ErrDuplicateSlug) {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"success": false,
				"error":   "An institution with this slug already exists",
			})
		}
		log.Printf("[InstitutionHandler.CreateInstitution] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to create institution",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    inst,
	})
}

// UpdateInstitution handles PATCH /api/v1/institutions/:id
func (h *InstitutionHandler) UpdateInstitution(c fiber.Ctx) error {
	_, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to update institution",
		})
	}

	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid institution ID",
		})
	}

	var req dto.UpdateInstitutionRequest
	if err := c.Bind().JSON(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body format",
		})
	}

	if validationErrors := validator.ValidateStruct(&req); len(validationErrors) > 0 {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"success": false,
			"errors":  validationErrors,
		})
	}

	updated, err := h.service.UpdateInstitution(c.Context(), id, &req)
	if err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Institution not found",
			})
		}
		if errors.Is(err, repository.ErrDuplicateSlug) {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"success": false,
				"error":   "An institution with this slug already exists",
			})
		}
		log.Printf("[InstitutionHandler.UpdateInstitution] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to update institution",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    updated,
	})
}

// DeleteInstitution handles DELETE /api/v1/institutions/:id
func (h *InstitutionHandler) DeleteInstitution(c fiber.Ctx) error {
	_, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to delete institution",
		})
	}

	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid institution ID",
		})
	}

	if err := h.service.DeleteInstitution(c.Context(), id); err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Institution not found",
			})
		}
		log.Printf("[InstitutionHandler.DeleteInstitution] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to delete institution",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"message": "Institution deleted successfully",
	})
}

// GetDepartments handles GET /api/v1/institutions/:institutionId/departments
func (h *InstitutionHandler) GetDepartments(c fiber.Ctx) error {
	institutionID, err := strconv.ParseInt(c.Params("institutionId"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid institution ID",
		})
	}

	activeOnly := c.Query("active_only", "true") == "true"
	depts, err := h.service.ListDepartments(c.Context(), institutionID, activeOnly)
	if err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Institution not found",
			})
		}
		log.Printf("[InstitutionHandler.GetDepartments] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to load departments",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    depts,
	})
}

// CreateDepartment handles POST /api/v1/institutions/:institutionId/departments
func (h *InstitutionHandler) CreateDepartment(c fiber.Ctx) error {
	_, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to add department",
		})
	}

	institutionID, err := strconv.ParseInt(c.Params("institutionId"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid institution ID",
		})
	}

	var req dto.CreateDepartmentRequest
	if err := c.Bind().JSON(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body format",
		})
	}

	if validationErrors := validator.ValidateStruct(&req); len(validationErrors) > 0 {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"success": false,
			"errors":  validationErrors,
		})
	}

	dept, err := h.service.CreateDepartment(c.Context(), institutionID, &req)
	if err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Institution not found",
			})
		}
		if errors.Is(err, repository.ErrDuplicateDepartment) {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"success": false,
				"error":   "A department with this name or code already exists in this institution",
			})
		}
		log.Printf("[InstitutionHandler.CreateDepartment] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to create department",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    dept,
	})
}

// GetDepartment handles GET /api/v1/departments/:id
func (h *InstitutionHandler) GetDepartment(c fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid department ID",
		})
	}

	dept, err := h.service.GetDepartmentByID(c.Context(), id)
	if err != nil {
		if errors.Is(err, repository.ErrDepartmentNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Department not found",
			})
		}
		log.Printf("[InstitutionHandler.GetDepartment] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to load department",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    dept,
	})
}

// UpdateDepartment handles PATCH /api/v1/departments/:id
func (h *InstitutionHandler) UpdateDepartment(c fiber.Ctx) error {
	_, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to update department",
		})
	}

	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid department ID",
		})
	}

	var req dto.UpdateDepartmentRequest
	if err := c.Bind().JSON(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body format",
		})
	}

	if validationErrors := validator.ValidateStruct(&req); len(validationErrors) > 0 {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"success": false,
			"errors":  validationErrors,
		})
	}

	updated, err := h.service.UpdateDepartment(c.Context(), id, &req)
	if err != nil {
		if errors.Is(err, repository.ErrDepartmentNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Department not found",
			})
		}
		if errors.Is(err, repository.ErrDuplicateDepartment) {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"success": false,
				"error":   "A department with this name or code already exists in this institution",
			})
		}
		log.Printf("[InstitutionHandler.UpdateDepartment] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to update department",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    updated,
	})
}

// DeleteDepartment handles DELETE /api/v1/departments/:id
func (h *InstitutionHandler) DeleteDepartment(c fiber.Ctx) error {
	_, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to delete department",
		})
	}

	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid department ID",
		})
	}

	if err := h.service.DeleteDepartment(c.Context(), id); err != nil {
		if errors.Is(err, repository.ErrDepartmentNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   "Department not found",
			})
		}
		log.Printf("[InstitutionHandler.DeleteDepartment] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to delete department",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"message": "Department deleted successfully",
	})
}

// GenerateUploadURL handles POST /api/v1/institutions/upload-url
func (h *InstitutionHandler) GenerateUploadURL(c fiber.Ctx) error {
	_, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to upload logo",
		})
	}

	var req dto.PresignLogoRequest
	if err := c.Bind().JSON(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Invalid request body format",
		})
	}

	if validationErrors := validator.ValidateStruct(&req); len(validationErrors) > 0 {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"success": false,
			"errors":  validationErrors,
		})
	}

	res, err := h.service.GenerateLogoUploadURL(c.Context(), &req)
	if err != nil {
		if errors.Is(err, service.ErrStorageDisabled) {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"success": false,
				"error":   "Cloud storage is not enabled",
			})
		}
		log.Printf("[InstitutionHandler.GenerateUploadURL] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to generate upload URL",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
	})
}

// UploadLogo handles multipart file upload fallback POST /api/v1/institutions/upload
func (h *InstitutionHandler) UploadLogo(c fiber.Ctx) error {
	_, err := h.extractAuthUser(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Authentication required to upload logo",
		})
	}

	file, err := c.FormFile("logo")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Missing 'logo' file in multipart body",
		})
	}

	// 5MB max logo size
	if file.Size > 5*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "File exceeds 5MB size limit",
		})
	}

	contentType := file.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "image/png"
	}

	src, err := file.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to read uploaded file",
		})
	}
	defer src.Close()

	parts := strings.Split(file.Filename, ".")
	ext := "png"
	if len(parts) > 1 {
		ext = parts[len(parts)-1]
	}

	res, err := h.service.UploadLogo(c.Context(), ext, contentType, src, file.Size)
	if err != nil {
		if errors.Is(err, service.ErrStorageDisabled) {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"success": false,
				"error":   "Cloud storage is not enabled",
			})
		}
		log.Printf("[InstitutionHandler.UploadLogo] error: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Failed to upload logo",
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
	})
}
