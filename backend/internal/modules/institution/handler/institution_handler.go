package handler

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/institution/dto"
	"TemariCom/internal/modules/institution/repository"
	"TemariCom/internal/modules/institution/service"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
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
func (h *InstitutionHandler) extractAuthUser(c *gin.Context) (uuid.UUID, error) {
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

// GetInstitutions handles GET /api/v1/institutions
func (h *InstitutionHandler) GetInstitutions(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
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

	res, err := h.service.ListInstitutions(c.Request.Context(), filter)
	if err != nil {
		log.Printf("[InstitutionHandler.GetInstitutions] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to load institutions",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":    true,
		"data":       res.Institutions,
		"pagination": res.Pagination,
	})
}

// GetInstitution handles GET /api/v1/institutions/:id
func (h *InstitutionHandler) GetInstitution(c *gin.Context) {
	param := c.Param("id")
	includeDepts := c.DefaultQuery("include_departments", "true") == "true"

	// If integer, lookup by ID; otherwise by slug
	id, err := strconv.ParseInt(param, 10, 64)
	var inst *dto.InstitutionResponse
	if err == nil {
		inst, err = h.service.GetInstitutionByID(c.Request.Context(), id, includeDepts)
	} else {
		inst, err = h.service.GetInstitutionBySlug(c.Request.Context(), param, includeDepts)
	}

	if err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Institution not found",
			})
			return
		}
		log.Printf("[InstitutionHandler.GetInstitution] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve institution",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    inst,
	})
}

// CreateInstitution handles POST /api/v1/institutions
func (h *InstitutionHandler) CreateInstitution(c *gin.Context) {
	_, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to create institution",
		})
		return
	}

	var req dto.CreateInstitutionRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body format",
		})
		return
	}

	if validationErrors := validators.ValidateStruct(&req); len(validationErrors) > 0 {
		c.JSON(http.StatusUnprocessableEntity, gin.H{
			"success": false,
			"errors":  validationErrors,
		})
		return
	}

	inst, err := h.service.CreateInstitution(c.Request.Context(), &req)
	if err != nil {
		if errors.Is(err, repository.ErrDuplicateSlug) {
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"error":   "An institution with this slug already exists",
			})
			return
		}
		log.Printf("[InstitutionHandler.CreateInstitution] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to create institution",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    inst,
	})
}

// UpdateInstitution handles PATCH /api/v1/institutions/:id
func (h *InstitutionHandler) UpdateInstitution(c *gin.Context) {
	_, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to update institution",
		})
		return
	}

	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid institution ID",
		})
		return
	}

	var req dto.UpdateInstitutionRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body format",
		})
		return
	}

	if validationErrors := validators.ValidateStruct(&req); len(validationErrors) > 0 {
		c.JSON(http.StatusUnprocessableEntity, gin.H{
			"success": false,
			"errors":  validationErrors,
		})
		return
	}

	updated, err := h.service.UpdateInstitution(c.Request.Context(), id, &req)
	if err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Institution not found",
			})
			return
		}
		if errors.Is(err, repository.ErrDuplicateSlug) {
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"error":   "An institution with this slug already exists",
			})
			return
		}
		log.Printf("[InstitutionHandler.UpdateInstitution] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update institution",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    updated,
	})
}

// DeleteInstitution handles DELETE /api/v1/institutions/:id
func (h *InstitutionHandler) DeleteInstitution(c *gin.Context) {
	_, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to delete institution",
		})
		return
	}

	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid institution ID",
		})
		return
	}

	if err := h.service.DeleteInstitution(c.Request.Context(), id); err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Institution not found",
			})
			return
		}
		log.Printf("[InstitutionHandler.DeleteInstitution] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to delete institution",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Institution deleted successfully",
	})
}

// GetDepartments handles GET /api/v1/institutions/:id/departments
func (h *InstitutionHandler) GetDepartments(c *gin.Context) {
	institutionID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid institution ID",
		})
		return
	}

	activeOnly := c.DefaultQuery("active_only", "true") == "true"
	depts, err := h.service.ListDepartments(c.Request.Context(), institutionID, activeOnly)
	if err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Institution not found",
			})
			return
		}
		log.Printf("[InstitutionHandler.GetDepartments] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to load departments",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    depts,
	})
}

// CreateDepartment handles POST /api/v1/institutions/:id/departments
func (h *InstitutionHandler) CreateDepartment(c *gin.Context) {
	_, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to add department",
		})
		return
	}

	institutionID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid institution ID",
		})
		return
	}

	var req dto.CreateDepartmentRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body format",
		})
		return
	}

	if validationErrors := validators.ValidateStruct(&req); len(validationErrors) > 0 {
		c.JSON(http.StatusUnprocessableEntity, gin.H{
			"success": false,
			"errors":  validationErrors,
		})
		return
	}

	dept, err := h.service.CreateDepartment(c.Request.Context(), institutionID, &req)
	if err != nil {
		if errors.Is(err, repository.ErrInstitutionNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Institution not found",
			})
			return
		}
		if errors.Is(err, repository.ErrDuplicateDepartment) {
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"error":   "A department with this name or code already exists in this institution",
			})
			return
		}
		log.Printf("[InstitutionHandler.CreateDepartment] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to create department",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    dept,
	})
}

// GetDepartment handles GET /api/v1/departments/:id
func (h *InstitutionHandler) GetDepartment(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid department ID",
		})
		return
	}

	dept, err := h.service.GetDepartmentByID(c.Request.Context(), id)
	if err != nil {
		if errors.Is(err, repository.ErrDepartmentNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Department not found",
			})
			return
		}
		log.Printf("[InstitutionHandler.GetDepartment] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to load department",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    dept,
	})
}

// UpdateDepartment handles PATCH /api/v1/departments/:id
func (h *InstitutionHandler) UpdateDepartment(c *gin.Context) {
	_, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to update department",
		})
		return
	}

	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid department ID",
		})
		return
	}

	var req dto.UpdateDepartmentRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body format",
		})
		return
	}

	if validationErrors := validators.ValidateStruct(&req); len(validationErrors) > 0 {
		c.JSON(http.StatusUnprocessableEntity, gin.H{
			"success": false,
			"errors":  validationErrors,
		})
		return
	}

	updated, err := h.service.UpdateDepartment(c.Request.Context(), id, &req)
	if err != nil {
		if errors.Is(err, repository.ErrDepartmentNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Department not found",
			})
			return
		}
		if errors.Is(err, repository.ErrDuplicateDepartment) {
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"error":   "A department with this name or code already exists in this institution",
			})
			return
		}
		log.Printf("[InstitutionHandler.UpdateDepartment] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update department",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    updated,
	})
}

// DeleteDepartment handles DELETE /api/v1/departments/:id
func (h *InstitutionHandler) DeleteDepartment(c *gin.Context) {
	_, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to delete department",
		})
		return
	}

	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid department ID",
		})
		return
	}

	if err := h.service.DeleteDepartment(c.Request.Context(), id); err != nil {
		if errors.Is(err, repository.ErrDepartmentNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Department not found",
			})
			return
		}
		log.Printf("[InstitutionHandler.DeleteDepartment] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to delete department",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Department deleted successfully",
	})
}

// GenerateUploadURL handles POST /api/v1/institutions/upload-url
func (h *InstitutionHandler) GenerateUploadURL(c *gin.Context) {
	_, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to upload logo",
		})
		return
	}

	var req dto.PresignLogoRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body format",
		})
		return
	}

	if validationErrors := validators.ValidateStruct(&req); len(validationErrors) > 0 {
		c.JSON(http.StatusUnprocessableEntity, gin.H{
			"success": false,
			"errors":  validationErrors,
		})
		return
	}

	res, err := h.service.GenerateLogoUploadURL(c.Request.Context(), &req)
	if err != nil {
		if errors.Is(err, service.ErrStorageDisabled) {
			c.JSON(http.StatusServiceUnavailable, gin.H{
				"success": false,
				"error":   "Cloud storage is not enabled",
			})
			return
		}
		log.Printf("[InstitutionHandler.GenerateUploadURL] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to generate upload URL",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

// UploadLogo handles multipart file upload fallback POST /api/v1/institutions/upload
func (h *InstitutionHandler) UploadLogo(c *gin.Context) {
	_, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to upload logo",
		})
		return
	}

	file, err := c.FormFile("logo")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Missing 'logo' file in multipart body",
		})
		return
	}

	// 5MB max logo size
	if file.Size > 5*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "File exceeds 5MB size limit",
		})
		return
	}

	contentType := file.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "image/png"
	}

	src, err := file.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to read uploaded file",
		})
		return
	}
	defer src.Close()

	parts := strings.Split(file.Filename, ".")
	ext := "png"
	if len(parts) > 1 {
		ext = parts[len(parts)-1]
	}

	res, err := h.service.UploadLogo(c.Request.Context(), ext, contentType, src, file.Size)
	if err != nil {
		if errors.Is(err, service.ErrStorageDisabled) {
			c.JSON(http.StatusServiceUnavailable, gin.H{
				"success": false,
				"error":   "Cloud storage is not enabled",
			})
			return
		}
		log.Printf("[InstitutionHandler.UploadLogo] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to upload logo",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}
