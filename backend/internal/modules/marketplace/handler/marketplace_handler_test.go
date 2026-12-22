package handler_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	authDto "TemariCom/internal/modules/auth/dto"
	authModel "TemariCom/internal/modules/auth/model"
	"TemariCom/internal/modules/marketplace/dto"
	"TemariCom/internal/modules/marketplace/handler"
	"TemariCom/internal/modules/marketplace/model"
	"TemariCom/internal/modules/marketplace/repository"
	"TemariCom/internal/modules/marketplace/service"
	"TemariCom/internal/response"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type mockAuthService struct {
	tokens map[string]*authDto.UserResponse
}

func (m *mockAuthService) ContinueWithGoogle(_ context.Context, _ authDto.GoogleAuthRequest, _, _ string) (*authDto.AuthSessionResponse, error) {
	return nil, nil
}
func (m *mockAuthService) ValidateSession(_ context.Context, sessionToken string) (*authDto.UserResponse, error) {
	if u, ok := m.tokens[sessionToken]; ok {
		return u, nil
	}
	return nil, errors.New("invalid session")
}
func (m *mockAuthService) Logout(_ context.Context, _ string) error { return nil }
func (m *mockAuthService) GetActiveSessions(_ context.Context, _ uuid.UUID) ([]authModel.Session, error) {
	return nil, nil
}

type memRepo struct {
	items map[uuid.UUID]*model.MarketplaceItem
}

func newMemRepo() *memRepo {
	return &memRepo{items: make(map[uuid.UUID]*model.MarketplaceItem)}
}

func (r *memRepo) Create(_ context.Context, item *model.MarketplaceItem) (*model.MarketplaceItem, error) {
	copyItem := *item
	copyItem.ID = uuid.New()
	now := time.Now().UTC()
	copyItem.CreatedAt = now
	copyItem.UpdatedAt = now
	r.items[copyItem.ID] = &copyItem
	return &copyItem, nil
}

func (r *memRepo) GetByID(_ context.Context, id uuid.UUID) (*model.MarketplaceItemDetail, error) {
	item, ok := r.items[id]
	if !ok {
		return nil, repository.ErrItemNotFound
	}
	return &model.MarketplaceItemDetail{
		MarketplaceItem: *item,
		Seller: model.SellerInfo{
			ID:       item.UserID,
			FullName: "Tester",
			Username: "tester",
		},
	}, nil
}

func (r *memRepo) GetRawByID(_ context.Context, id uuid.UUID) (*model.MarketplaceItem, error) {
	item, ok := r.items[id]
	if !ok {
		return nil, repository.ErrItemNotFound
	}
	copyItem := *item
	return &copyItem, nil
}

func (r *memRepo) List(_ context.Context, filter dto.ItemFilterQuery) ([]model.MarketplaceItemDetail, int64, error) {
	list := make([]model.MarketplaceItemDetail, 0, len(r.items))
	for _, it := range r.items {
		if filter.Status == "" && it.Status != model.StatusActive {
			continue
		}
		list = append(list, model.MarketplaceItemDetail{
			MarketplaceItem: *it,
			Seller: model.SellerInfo{
				ID:       it.UserID,
				FullName: "Tester",
				Username: "tester",
			},
		})
	}
	return list, int64(len(list)), nil
}

func (r *memRepo) Update(_ context.Context, item *model.MarketplaceItem) (*model.MarketplaceItem, error) {
	if _, ok := r.items[item.ID]; !ok {
		return nil, repository.ErrItemNotFound
	}
	copyItem := *item
	r.items[item.ID] = &copyItem
	return &copyItem, nil
}

func (r *memRepo) Delete(_ context.Context, id uuid.UUID) error {
	if _, ok := r.items[id]; !ok {
		return repository.ErrItemNotFound
	}
	delete(r.items, id)
	return nil
}

func setupMarketplaceRouter(t *testing.T) (*gin.Engine, uuid.UUID, uuid.UUID) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	ownerID := uuid.New()
	otherID := uuid.New()
	ownerName := "owner"
	otherName := "other"

	auth := &mockAuthService{
		tokens: map[string]*authDto.UserResponse{
			"owner-token": {ID: ownerID, Username: &ownerName},
			"other-token": {ID: otherID, Username: &otherName},
		},
	}

	svc := service.NewMarketplaceService(newMemRepo(), nil)
	h := handler.NewMarketplaceHandler(svc, auth)

	r := gin.New()
	group := r.Group("/api/v1/marketplace")
	group.GET("/items", response.Wrap(h.GetItems))
	group.GET("/items/:id", response.Wrap(h.GetItem))
	group.POST("/items", response.Wrap(h.CreateItem))
	group.PATCH("/items/:id", response.Wrap(h.UpdateItem))
	group.DELETE("/items/:id", response.Wrap(h.DeleteItem))
	group.POST("/upload", response.Wrap(h.UploadImage))

	return r, ownerID, otherID
}

func TestMarketplaceHandler_LifecycleAndAuth(t *testing.T) {
	r, _, _ := setupMarketplaceRouter(t)

	// 1. Unauthenticated POST fails
	req := httptest.NewRequest(http.MethodPost, "/api/v1/marketplace/items", bytes.NewBufferString(`{}`))
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 unauthenticated, got %d", w.Code)
	}

	// 2. Missing required photo fails validation
	req = httptest.NewRequest(
		http.MethodPost,
		"/api/v1/marketplace/items",
		bytes.NewBufferString(`{"title":"Desk Lamp","location":"Main Campus","price":350,"phone":"+251911223344"}`),
	)
	req.Header.Set("Authorization", "Bearer owner-token")
	req.Header.Set("Content-Type", "application/json")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 when image_key missing, got %d (%s)", w.Code, w.Body.String())
	}

	// 3. Unknown extra fields rejected by DecodeStrictJSON
	req = httptest.NewRequest(
		http.MethodPost,
		"/api/v1/marketplace/items",
		bytes.NewBufferString(`{"title":"Desk Lamp","location":"Main Campus","price":350,"phone":"+251911223344","image_key":"marketplace/1.jpg","admin":true}`),
	)
	req.Header.Set("Authorization", "Bearer owner-token")
	req.Header.Set("Content-Type", "application/json")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on unknown field, got %d", w.Code)
	}

	// 4. Valid creation succeeds (201)
	req = httptest.NewRequest(
		http.MethodPost,
		"/api/v1/marketplace/items",
		bytes.NewBufferString(`{"title":"Desk Lamp","location":"Main Campus","price":350,"phone":"+251911223344","image_key":"marketplace/1.jpg"}`),
	)
	req.Header.Set("Authorization", "Bearer owner-token")
	req.Header.Set("Content-Type", "application/json")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201 created, got %d (%s)", w.Code, w.Body.String())
	}

	var createResp struct {
		Success bool `json:"success"`
		Data    struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &createResp); err != nil {
		t.Fatalf("unmarshal create response: %v", err)
	}

	// 5. Public GET /items returns listing
	req = httptest.NewRequest(http.MethodGet, "/api/v1/marketplace/items", nil)
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 on list, got %d", w.Code)
	}

	// 6. Non-owner DELETE rejected with 403
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/marketplace/items/"+createResp.Data.ID, nil)
	req.Header.Set("Authorization", "Bearer other-token")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-owner delete, got %d", w.Code)
	}

	// 7. Owner DELETE succeeds (200)
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/marketplace/items/"+createResp.Data.ID, nil)
	req.Header.Set("Authorization", "Bearer owner-token")
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for owner delete, got %d", w.Code)
	}
}

func TestMarketplaceHandler_UploadSniffsContent(t *testing.T) {
	r, _, _ := setupMarketplaceRouter(t)

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("image", "fake.jpg")
	if err != nil {
		t.Fatalf("create form file: %v", err)
	}
	if _, err := part.Write([]byte("not a real jpeg script payload")); err != nil {
		t.Fatalf("write part: %v", err)
	}
	_ = writer.Close()

	req := httptest.NewRequest(http.MethodPost, "/api/v1/marketplace/upload", &body)
	req.Header.Set("Authorization", "Bearer owner-token")
	req.Header.Set("Content-Type", writer.FormDataContentType())
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 rejecting spoofed image payload, got %d (%s)", w.Code, w.Body.String())
	}
}
