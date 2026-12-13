package handler

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/lostfound/dto"
	"TemariCom/internal/modules/lostfound/repository"
	"TemariCom/internal/modules/lostfound/service"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type LostFoundHandler struct {
	service     service.LostFoundService
	authService authService.AuthService
}

func NewLostFoundHandler(
	service service.LostFoundService,
	authService authService.AuthService,
) *LostFoundHandler {
	return &LostFoundHandler{
		service:     service,
		authService: authService,
	}
}

// extractAuthUser strictly validates the active session token from Bearer header or cookie.
func (h *LostFoundHandler) extractAuthUser(c *gin.Context) (uuid.UUID, error) {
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

// GetItems: GET /api/v1/lost-found/items
func (h *LostFoundHandler) GetItems(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "0"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	search := c.Query("search")
	if search == "" {
		search = c.Query("q")
	}

	filter := dto.ItemFilterQuery{
		Type:     strings.ToLower(strings.TrimSpace(c.Query("type"))),
		Status:   strings.ToLower(strings.TrimSpace(c.Query("status"))),
		Category: strings.TrimSpace(c.Query("category")),
		Search:   strings.TrimSpace(search),
		Page:     page,
		Limit:    limit,
	}

	res, err := h.service.ListItems(c.Request.Context(), filter)
	if err != nil {
		log.Printf("[LostFoundHandler.GetItems] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to load lost and found items",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":    true,
		"data":       res.Items,
		"pagination": res.Pagination,
	})
}

// GetItem: GET /api/v1/lost-found/items/:id
func (h *LostFoundHandler) GetItem(c *gin.Context) {
	idParam := c.Param("id")
	itemID, err := uuid.Parse(idParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid item UUID parameter",
		})
		return
	}

	item, err := h.service.GetItem(c.Request.Context(), itemID)
	if err != nil {
		if errors.Is(err, repository.ErrItemNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Lost or found item not found",
			})
			return
		}
		log.Printf("[LostFoundHandler.GetItem] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to retrieve item",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    item,
	})
}

// CreateItem: POST /api/v1/lost-found/items
func (h *LostFoundHandler) CreateItem(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required to post an item",
		})
		return
	}

	var req dto.CreateItemRequest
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

	item, err := h.service.CreateItem(c.Request.Context(), userID, &req)
	if err != nil {
		log.Printf("[LostFoundHandler.CreateItem] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to create lost or found item",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    item,
	})
}

// UpdateItem: PATCH /api/v1/lost-found/items/:id
func (h *LostFoundHandler) UpdateItem(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	idParam := c.Param("id")
	itemID, err := uuid.Parse(idParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid item UUID parameter",
		})
		return
	}

	var req dto.UpdateItemRequest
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

	updated, err := h.service.UpdateItem(c.Request.Context(), userID, itemID, &req)
	if err != nil {
		if errors.Is(err, repository.ErrItemNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Lost or found item not found",
			})
			return
		}
		if errors.Is(err, service.ErrUnauthorized) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You do not have permission to modify this item",
			})
			return
		}
		log.Printf("[LostFoundHandler.UpdateItem] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to update item",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    updated,
	})
}

// DeleteItem: DELETE /api/v1/lost-found/items/:id
func (h *LostFoundHandler) DeleteItem(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	idParam := c.Param("id")
	itemID, err := uuid.Parse(idParam)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid item UUID parameter",
		})
		return
	}

	err = h.service.DeleteItem(c.Request.Context(), userID, itemID)
	if err != nil {
		if errors.Is(err, repository.ErrItemNotFound) {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Lost or found item not found",
			})
			return
		}
		if errors.Is(err, service.ErrUnauthorized) {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "You do not have permission to delete this item",
			})
			return
		}
		log.Printf("[LostFoundHandler.DeleteItem] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to delete item",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Item deleted successfully",
	})
}

// GenerateUploadURL: POST /api/v1/lost-found/upload-url
func (h *LostFoundHandler) GenerateUploadURL(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	var req dto.PresignImageRequest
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

	res, err := h.service.GenerateUploadURL(c.Request.Context(), userID, &req)
	if err != nil {
		if errors.Is(err, service.ErrStorageDisabled) {
			c.JSON(http.StatusServiceUnavailable, gin.H{
				"success": false,
				"error":   "Cloud image storage is not configured",
			})
			return
		}
		log.Printf("[LostFoundHandler.GenerateUploadURL] error: %v", err)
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

// UploadImage: POST /api/v1/lost-found/upload (multipart form upload)
func (h *LostFoundHandler) UploadImage(c *gin.Context) {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Authentication required",
		})
		return
	}

	file, err := c.FormFile("image")
	if err != nil {
		file, err = c.FormFile("file")
	}
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "No image file uploaded in 'image' or 'file' form field",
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

	src, err := file.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to open uploaded file",
		})
		return
	}
	defer src.Close()

	ext := "jpg"
	if parts := strings.Split(file.Filename, "."); len(parts) > 1 {
		ext = parts[len(parts)-1]
	}

	res, err := h.service.UploadImage(c.Request.Context(), userID, ext, contentType, src, file.Size)
	if err != nil {
		if errors.Is(err, service.ErrStorageDisabled) {
			c.JSON(http.StatusServiceUnavailable, gin.H{
				"success": false,
				"error":   "Cloud image storage is not configured",
			})
			return
		}
		log.Printf("[LostFoundHandler.UploadImage] error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to store uploaded image",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    res,
	})
}
