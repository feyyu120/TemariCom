package handler

import (
	"bytes"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"TemariCom/internal/apperr"
	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/marketplace/dto"
	"TemariCom/internal/modules/marketplace/service"
	"TemariCom/internal/platform/storage"
	"TemariCom/internal/response"
	"TemariCom/internal/validators"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const (
	maxMarketplaceJSONBodyBytes = 16 * 1024        // 16 KB max JSON payload
	maxMarketplaceUploadBytes   = 10 * 1024 * 1024 // 10 MB max image upload
)

// MarketplaceHandler handles HTTP endpoints for marketplace listings and product photos.
type MarketplaceHandler struct {
	service     service.MarketplaceService
	authService authService.AuthService
}

// NewMarketplaceHandler constructs a MarketplaceHandler.
func NewMarketplaceHandler(
	svc service.MarketplaceService,
	authSvc authService.AuthService,
) *MarketplaceHandler {
	return &MarketplaceHandler{
		service:     svc,
		authService: authSvc,
	}
}

func (h *MarketplaceHandler) extractAuthUser(c *gin.Context) (uuid.UUID, error) {
	authHeader := strings.TrimSpace(c.GetHeader("Authorization"))
	var token string

	if authHeader != "" {
		if !strings.HasPrefix(authHeader, "Bearer ") {
			return uuid.Nil, apperr.Unauthorized("Invalid authorization header")
		}
		token = strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	} else if cookieTok, err := c.Cookie("session_token"); err == nil {
		token = strings.TrimSpace(cookieTok)
	}

	if token == "" {
		return uuid.Nil, apperr.Unauthorized("Authentication required")
	}

	if h.authService == nil {
		return uuid.Nil, apperr.Unauthorized("Authentication service unavailable")
	}

	user, err := h.authService.ValidateSession(c.Request.Context(), token)
	if err != nil || user == nil {
		return uuid.Nil, apperr.Unauthorized("Invalid or expired session")
	}

	return user.ID, nil
}

func bindStrictBody(c *gin.Context, dst any) error {
	bodyBytes, err := validators.ReadBoundedBody(c.Request.Body, maxMarketplaceJSONBodyBytes)
	if err != nil {
		if errors.Is(err, validators.ErrPayloadTooLarge) {
			return apperr.PayloadTooLarge("Request payload exceeds maximum allowed size")
		}
		return apperr.BadRequest("Invalid request body")
	}

	if err := validators.DecodeStrictJSON(bodyBytes, dst, maxMarketplaceJSONBodyBytes, validators.DefaultMaxJSONDepth); err != nil {
		if errors.Is(err, validators.ErrPayloadTooLarge) {
			return apperr.PayloadTooLarge("Request payload exceeds maximum allowed size")
		}
		return apperr.BadRequest("Invalid request body format")
	}

	return nil
}

// GetItems handles GET /api/v1/marketplace/items.
func (h *MarketplaceHandler) GetItems(c *gin.Context) error {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "0"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	search := c.Query("search")
	if search == "" {
		search = c.Query("q")
	}

	var filterUserID *uuid.UUID
	if rawUID := strings.TrimSpace(c.Query("user_id")); rawUID != "" {
		uid, err := uuid.Parse(rawUID)
		if err != nil {
			return apperr.BadRequest("Invalid user_id query parameter")
		}
		filterUserID = &uid
	}

	filter := dto.ItemFilterQuery{
		Status: strings.ToLower(strings.TrimSpace(c.Query("status"))),
		Search: strings.TrimSpace(search),
		UserID: filterUserID,
		Page:   page,
		Limit:  limit,
	}

	res, err := h.service.ListItems(c.Request.Context(), filter)
	if err != nil {
		return err
	}

	response.JSON(c, http.StatusOK, gin.H{
		"success":    true,
		"data":       res.Items,
		"pagination": res.Pagination,
	})
	return nil
}

// GetItem handles GET /api/v1/marketplace/items/:id.
func (h *MarketplaceHandler) GetItem(c *gin.Context) error {
	itemID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		return apperr.BadRequest("Invalid item UUID parameter")
	}

	item, err := h.service.GetItem(c.Request.Context(), itemID)
	if err != nil {
		return err
	}

	response.OK(c, item)
	return nil
}

// CreateItem handles POST /api/v1/marketplace/items.
func (h *MarketplaceHandler) CreateItem(c *gin.Context) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return err
	}

	var req dto.CreateItemRequest
	if err := bindStrictBody(c, &req); err != nil {
		return err
	}
	req.Normalize()

	if valErrs := validators.ValidateStruct(&req); len(valErrs) > 0 {
		return valErrs
	}

	created, err := h.service.CreateItem(c.Request.Context(), userID, &req)
	if err != nil {
		return err
	}

	response.Created(c, created)
	return nil
}

// UpdateItem handles PATCH /api/v1/marketplace/items/:id.
func (h *MarketplaceHandler) UpdateItem(c *gin.Context) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return err
	}

	itemID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		return apperr.BadRequest("Invalid item UUID parameter")
	}

	var req dto.UpdateItemRequest
	if err := bindStrictBody(c, &req); err != nil {
		return err
	}
	req.Normalize()

	if valErrs := validators.ValidateStruct(&req); len(valErrs) > 0 {
		return valErrs
	}

	updated, err := h.service.UpdateItem(c.Request.Context(), userID, itemID, &req)
	if err != nil {
		return err
	}

	response.OK(c, updated)
	return nil
}

// DeleteItem handles DELETE /api/v1/marketplace/items/:id.
func (h *MarketplaceHandler) DeleteItem(c *gin.Context) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return err
	}

	itemID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		return apperr.BadRequest("Invalid item UUID parameter")
	}

	if err := h.service.DeleteItem(c.Request.Context(), userID, itemID); err != nil {
		return err
	}

	response.Message(c, http.StatusOK, "Listing deleted successfully")
	return nil
}

// GenerateUploadURL handles POST /api/v1/marketplace/upload-url.
func (h *MarketplaceHandler) GenerateUploadURL(c *gin.Context) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return err
	}

	var req dto.PresignImageRequest
	if err := bindStrictBody(c, &req); err != nil {
		return err
	}

	if valErrs := validators.ValidateStruct(&req); len(valErrs) > 0 {
		return valErrs
	}

	res, err := h.service.GenerateUploadURL(c.Request.Context(), userID, &req)
	if err != nil {
		return err
	}

	response.OK(c, res)
	return nil
}

// UploadImage handles POST /api/v1/marketplace/upload (multipart fallback).
func (h *MarketplaceHandler) UploadImage(c *gin.Context) error {
	userID, err := h.extractAuthUser(c)
	if err != nil {
		return err
	}

	file, err := c.FormFile("image")
	if err != nil {
		file, err = c.FormFile("file")
	}
	if err != nil {
		return apperr.BadRequest("No image file uploaded in 'image' or 'file' form field")
	}

	if file.Size <= 0 || file.Size > maxMarketplaceUploadBytes {
		return apperr.BadRequest("Image size must be between 1 byte and 10MB")
	}

	src, err := file.Open()
	if err != nil {
		return apperr.FormatInternal("MarketplaceHandler.UploadImage", err, "Failed to open uploaded image")
	}
	defer src.Close()

	// Inspect actual file bytes rather than trusting header or filename extension.
	head := make([]byte, 512)
	n, err := io.ReadFull(src, head)
	if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) {
		return apperr.BadRequest("Failed to read uploaded image")
	}
	detectedType := http.DetectContentType(head[:n])
	if _, ok := storage.ImageExtensionForContentType(detectedType); !ok {
		return apperr.BadRequest("Uploaded file must be a valid JPEG, PNG, WEBP, or GIF image")
	}

	combinedReader := io.MultiReader(bytes.NewReader(head[:n]), src)
	res, err := h.service.UploadImage(c.Request.Context(), userID, detectedType, combinedReader, file.Size)
	if err != nil {
		return err
	}

	response.OK(c, res)
	return nil
}
