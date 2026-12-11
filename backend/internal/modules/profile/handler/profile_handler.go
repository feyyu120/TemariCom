package handler

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	authRepo "TemariCom/internal/modules/auth/repository"
	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/profile/dto"
	"TemariCom/internal/modules/profile/repository"
	"TemariCom/internal/modules/profile/service"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type ProfileHandler struct {
	profileService service.ProfileService
	authService    authService.AuthService
}

func NewProfileHandler(profileService service.ProfileService, authService authService.AuthService) *ProfileHandler {
	return &ProfileHandler{
		profileService: profileService,
		authService:    authService,
	}
}

// helper to extract authenticated user from Bearer session token
func (h *ProfileHandler) extractAuthUser(c *gin.Context) (uuid.UUID, error) {
	authHeader := c.GetHeader("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}

	if token == "" {
		return uuid.Nil, errors.New("unauthorized: missing token")
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil {
		return uuid.Nil, err
	}

	return user.ID, nil
}

// GetMyProfile
func (h *ProfileHandler) GetMyProfile(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	res, err := h.profileService.GetMyProfile(c.Request.Context(), userID)
	if err != nil {
		if errors.Is(err, repository.ErrUserNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "User not found",
			})
			return
		}
		log.Printf("[ProfileHandler.GetMyProfile] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to load profile",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

// GetUserProfile
func (h *ProfileHandler) GetUserProfile(c *gin.Context) {
	targetID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid user ID format",
		})
		return
	}

	var viewerID *uuid.UUID
	if vID, err := h.extractAuthUser(c); err == nil {
		viewerID = &vID
	}

	res, err := h.profileService.GetUserProfile(c.Request.Context(), viewerID, targetID)
	if err != nil {
		if errors.Is(err, repository.ErrUserNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "User not found",
			})
			return
		}
		log.Printf("[ProfileHandler.GetUserProfile] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve user profile",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

// UpdateMyProfile:
// Handles partial updates (onboarding setup page, skip now, or editing settings)
func (h *ProfileHandler) UpdateMyProfile(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	var req dto.UpdateProfileRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body format",
		})
		return
	}

	if valErrors := validators.ValidateStruct(req); len(valErrors) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success":           false,
			"error":             "Validation failed",
			"validation_errors": valErrors,
		})
		return
	}

	res, err := h.profileService.UpdateProfile(c.Request.Context(), userID, req)
	if err != nil {
		if errors.Is(err, repository.ErrDuplicateUsername) {
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"error":   "This username is already taken. Please choose another.",
			})
			return
		}
		if errors.Is(err, repository.ErrDuplicatePhone) {
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"error":   "This phone number is already registered to another account.",
			})
			return
		}
		if errors.Is(err, repository.ErrInvalidStudyLevel) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   "Invalid study level degree specified",
			})
			return
		}
		if errors.Is(err, repository.ErrUserNotFound) || errors.Is(err, authRepo.ErrUserNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "User account not found",
			})
			return
		}
		log.Printf("[ProfileHandler.UpdateMyProfile] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update profile",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Profile updated successfully",
		"data":    res,
	})
}

// DeleteAccount: DELETE /api/v1/profile/me
// Permanently deletes user account from DB, cascading to all student profiles, sessions, etc.
func (h *ProfileHandler) DeleteAccount(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	if err := h.profileService.DeleteAccount(c.Request.Context(), userID); err != nil {
		if errors.Is(err, repository.ErrUserNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "User account not found",
			})
			return
		}
		log.Printf("[ProfileHandler.DeleteAccount] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to delete account from database",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "User account and all associated profile data have been permanently deleted.",
	})
}

// ListCampusStudents
func (h *ProfileHandler) ListCampusStudents(c *gin.Context) {
	instID, err := uuid.Parse(c.Param("institution_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid institution ID format",
		})
		return
	}

	var deptID *uuid.UUID
	if deptStr := c.Query("department_id"); deptStr != "" {
		if parsed, err := uuid.Parse(deptStr); err == nil {
			deptID = &parsed
		}
	}

	var studyLevel *string
	if sl := c.Query("study_level"); sl != "" {
		studyLevel = &sl
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))

	students, err := h.profileService.ListCampusStudents(c.Request.Context(), instID, deptID, studyLevel, page, limit)
	if err != nil {
		log.Printf("[ProfileHandler.ListCampusStudents] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve campus students",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    students,
	})
}

// GenerateAvatarUploadURL creates a presigned upload URL for direct client-to-R2 upload
func (h *ProfileHandler) GenerateAvatarUploadURL(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	var req dto.PresignAvatarRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body format",
		})
		return
	}

	if valErrors := validators.ValidateStruct(req); len(valErrors) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   valErrors[0].Message,
		})
		return
	}

	res, err := h.profileService.GenerateAvatarUploadURL(c.Request.Context(), userID, req.Extension, req.ContentType)
	if err != nil {
		log.Printf("[ProfileHandler.GenerateAvatarUploadURL] error: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

// UploadAvatar handles direct multipart/form-data upload from React Native mobile clients
func (h *ProfileHandler) UploadAvatar(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized session",
		})
		return
	}

	file, err := c.FormFile("avatar")
	if err != nil {
		file, err = c.FormFile("image")
	}
	if err != nil {
		file, err = c.FormFile("file")
	}
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "No image file uploaded in 'avatar', 'image' or 'file' form field",
		})
		return
	}

	if file.Size > 10*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Image size exceeds 10MB limit",
		})
		return
	}

	contentType := file.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "image/jpeg"
	}

	ext := "jpg"
	if parts := strings.Split(file.Filename, "."); len(parts) > 1 {
		ext = parts[len(parts)-1]
	}

	src, err := file.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to read uploaded avatar file",
		})
		return
	}
	defer src.Close()

	res, err := h.profileService.UploadAvatar(c.Request.Context(), userID, ext, contentType, src, file.Size)
	if err != nil {
		log.Printf("[ProfileHandler.UploadAvatar] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to store uploaded avatar",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

// ToggleFollow godoc
// POST /api/v1/profile/:id/follow
func (h *ProfileHandler) ToggleFollow(c *gin.Context) {
	targetIDStr := c.Param("id")
	targetID, err := uuid.Parse(targetIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid target user ID",
		})
		return
	}

	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	following, followersCount, err := h.profileService.ToggleFollow(c.Request.Context(), currentUserID, targetID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"following":       following,
			"followers_count": followersCount,
		},
	})
}

// GetFollowStatus godoc
// GET /api/v1/profile/:id/follow-status
func (h *ProfileHandler) GetFollowStatus(c *gin.Context) {
	targetIDStr := c.Param("id")
	targetID, err := uuid.Parse(targetIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid target user ID",
		})
		return
	}

	currentUserID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	following, err := h.profileService.IsFollowing(c.Request.Context(), currentUserID, targetID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"following": following,
		},
	})
}
