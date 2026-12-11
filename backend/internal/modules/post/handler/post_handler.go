package handler

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/post/dto"
	"TemariCom/internal/modules/post/repository"
	"TemariCom/internal/modules/post/service"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type PostHandler struct {
	service     service.PostService
	authService authService.AuthService
}

func NewPostHandler(
	service service.PostService,
	authService authService.AuthService,
) *PostHandler {
	return &PostHandler{
		service:     service,
		authService: authService,
	}
}

func extractPostSessionToken(c *gin.Context) string {
	authHeader := c.GetHeader("Authorization")
	if strings.HasPrefix(authHeader, "Bearer ") {
		if token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer ")); token != "" {
			return token
		}
	}
	if cookieTok, err := c.Cookie("session_token"); err == nil {
		return cookieTok
	}
	return ""
}

// extractAuthUser strictly validates the active session token from Bearer header or cookie.
func (h *PostHandler) extractAuthUser(c *gin.Context) (uuid.UUID, error) {
	token := extractPostSessionToken(c)
	if token == "" {
		return uuid.Nil, errors.New("unauthorized: missing session token")
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil {
		return uuid.Nil, err
	}

	return user.ID, nil
}

// extractOptionalAuthUser checks for an active session if provided, but does not reject guests.
func (h *PostHandler) extractOptionalAuthUser(c *gin.Context) *uuid.UUID {
	token := extractPostSessionToken(c)
	if token == "" {
		return nil
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil {
		return nil
	}

	return &user.ID
}

// ListPosts: GET /api/v1/posts
func (h *PostHandler) ListPosts(c *gin.Context) {
	callerID := h.extractOptionalAuthUser(c)

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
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

	filter := dto.ListPostsFilter{
		Query:          strings.TrimSpace(search),
		PostType:       strings.ToLower(strings.TrimSpace(c.Query("post_type"))),
		Category:       strings.ToLower(strings.TrimSpace(c.Query("category"))),
		Subject:        strings.TrimSpace(c.Query("subject")),
		StudyLevel:     strings.ToLower(strings.TrimSpace(c.Query("study_level"))),
		InstitutionID:  instID,
		DepartmentID:   deptID,
		UserID:         targetUserID,
		Status:         strings.ToLower(strings.TrimSpace(c.Query("status"))),
		BookmarkedOnly: bookmarkedOnly,
		LikedOnly:      likedOnly,
		SortBy:         strings.ToLower(strings.TrimSpace(c.Query("sort_by"))),
		Page:           page,
		Limit:          limit,
	}

	posts, total, err := h.service.ListPosts(c.Request.Context(), filter, callerID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve posts",
		})
		return
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	if totalPages < 1 {
		totalPages = 1
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    posts,
		"meta": gin.H{
			"total":       total,
			"page":        page,
			"limit":       limit,
			"total_pages": totalPages,
		},
	})
}

// GetPost: GET /api/v1/posts/:id
func (h *PostHandler) GetPost(c *gin.Context) {
	callerID := h.extractOptionalAuthUser(c)

	idParam := c.Param("id")
	postID, err := uuid.Parse(idParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid post UUID parameter",
		})
		return
	}

	post, err := h.service.GetPost(c.Request.Context(), postID, callerID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Post not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to load post",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    post,
	})
}

// CreatePost: POST /api/v1/posts
func (h *PostHandler) CreatePost(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to create posts",
		})
		return
	}

	var req dto.CreatePostRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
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

	post, err := h.service.CreatePost(c.Request.Context(), userID, req)
	if err != nil {
		if errors.Is(err, service.ErrTitleRequired) ||
			errors.Is(err, service.ErrMediaKeyRequired) ||
			errors.Is(err, service.ErrExternalURLRequired) ||
			errors.Is(err, service.ErrInvalidPostType) ||
			errors.Is(err, service.ErrInvalidStatus) ||
			errors.Is(err, service.ErrInvalidCategory) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to create post",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    post,
	})
}

// UpdatePost: PATCH /api/v1/posts/:id
func (h *PostHandler) UpdatePost(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	idParam := c.Param("id")
	postID, err := uuid.Parse(idParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid post UUID parameter",
		})
		return
	}

	var req dto.UpdatePostRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request payload",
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

	updated, err := h.service.UpdatePost(c.Request.Context(), postID, userID, req)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Post not found",
			})
			return
		}
		if errors.Is(err, service.ErrPermissionDenied) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You can only modify posts you created",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update post",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    updated,
	})
}

// DeletePost: DELETE /api/v1/posts/:id
func (h *PostHandler) DeletePost(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	idParam := c.Param("id")
	postID, err := uuid.Parse(idParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid post UUID parameter",
		})
		return
	}

	if err := h.service.DeletePost(c.Request.Context(), postID, userID); err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Post not found",
			})
			return
		}
		if errors.Is(err, service.ErrPermissionDenied) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You do not have permission to delete this post",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to delete post",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Post deleted successfully",
	})
}

// ToggleLike: POST /api/v1/posts/:id/like
func (h *PostHandler) ToggleLike(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	idParam := c.Param("id")
	postID, err := uuid.Parse(idParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid post UUID parameter",
		})
		return
	}

	res, err := h.service.ToggleLike(c.Request.Context(), postID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to toggle like",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

// ToggleBookmark: POST /api/v1/posts/:id/bookmark
func (h *PostHandler) ToggleBookmark(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	idParam := c.Param("id")
	postID, err := uuid.Parse(idParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid post UUID parameter",
		})
		return
	}

	res, err := h.service.ToggleBookmark(c.Request.Context(), postID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to toggle bookmark",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}

// GenerateUploadURL: POST /api/v1/posts/upload-url
func (h *PostHandler) GenerateUploadURL(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to upload post media",
		})
		return
	}

	var req dto.GenerateUploadURLRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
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

	res, err := h.service.GenerateUploadURL(c.Request.Context(), userID, req)
	if err != nil {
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

// UploadDirect: POST /api/v1/posts/upload
func (h *PostHandler) UploadDirect(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to upload post media",
		})
		return
	}

	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "No file provided in form field 'file'",
		})
		return
	}

	// Max 50MB for post media direct upload
	if file.Size > 50*1024*1024 {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{
			"success": false,
			"error":   "File exceeds 50MB upload limit",
		})
		return
	}

	f, err := file.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to open uploaded file",
		})
		return
	}
	defer f.Close()

	contentType := file.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	key, publicURL, err := h.service.UploadDirect(c.Request.Context(), userID, file.Filename, contentType, f, file.Size)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to store file: %v", err),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"media_key":  key,
			"public_url": publicURL,
			"file_name":  file.Filename,
			"file_size":  file.Size,
			"mime_type":  contentType,
		},
	})
}

// GetSubjects: GET /api/v1/posts/subjects
func (h *PostHandler) GetSubjects(c *gin.Context) {
	subjects, err := h.service.GetPopularSubjects(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to fetch subjects",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    subjects,
	})
}

// ListComments: GET /api/v1/posts/:id/comments
func (h *PostHandler) ListComments(c *gin.Context) {
	callerID := h.extractOptionalAuthUser(c)
	postID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid post ID",
		})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))

	res, err := h.service.ListComments(c.Request.Context(), postID, callerID, page, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res.Data,
		"meta": gin.H{
			"total":       res.Total,
			"page":        res.Page,
			"limit":       res.Limit,
			"total_pages": res.TotalPages,
		},
	})
}

// CreateComment: POST /api/v1/posts/:id/comments
func (h *PostHandler) CreateComment(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to comment",
		})
		return
	}

	postID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid post ID",
		})
		return
	}

	var req dto.CreateCommentRequest
	if err := validators.BindJSON(c.Request.Body, &req, 0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	res, err := h.service.CreateComment(c.Request.Context(), userID, postID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   err.Error(),
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    res,
	})
}

// ToggleCommentLike: POST /api/v1/posts/comments/:id/like
func (h *PostHandler) ToggleCommentLike(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to like comment",
		})
		return
	}

	commentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid comment ID",
		})
		return
	}

	res, err := h.service.ToggleCommentLike(c.Request.Context(), commentID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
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
