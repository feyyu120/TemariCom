package handler_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	authDto "TemariCom/internal/auth/dto"
	authModel "TemariCom/internal/auth/model"
	"TemariCom/internal/lostfound/dto"
	"TemariCom/internal/lostfound/handler"
	"TemariCom/internal/lostfound/model"
	"TemariCom/internal/lostfound/repository"
	"TemariCom/internal/lostfound/service"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

// mockAuthService implements the minimal authService.AuthService for testing
type mockAuthService struct {
	validToken string
	validUser  *authDto.UserResponse
}

func (m *mockAuthService) RequestRegistrationOTP(ctx context.Context, req authDto.RegisterRequest, ip, userAgent string) (*authDto.SendOTPResponse, error) {
	return nil, nil
}
func (m *mockAuthService) RequestLoginOTP(ctx context.Context, req authDto.LoginRequest, ip, userAgent string) (*authDto.SendOTPResponse, error) {
	return nil, nil
}
func (m *mockAuthService) VerifyOTP(ctx context.Context, req authDto.VerifyOTPRequest, ip, userAgent string) (*authDto.AuthSessionResponse, error) {
	return nil, nil
}
func (m *mockAuthService) ValidateSession(ctx context.Context, sessionToken string) (*authDto.UserResponse, error) {
	if sessionToken == m.validToken {
		return m.validUser, nil
	}
	return nil, errors.New("invalid session")
}
func (m *mockAuthService) Logout(ctx context.Context, sessionToken string) error {
	return nil
}
func (m *mockAuthService) GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]authModel.Session, error) {
	return nil, nil
}

// in-memory repo for handler tests
type memRepo struct {
	items map[uuid.UUID]*model.LostFoundItem
}

func newMemRepo() *memRepo {
	return &memRepo{items: make(map[uuid.UUID]*model.LostFoundItem)}
}

func (r *memRepo) Create(ctx context.Context, item *model.LostFoundItem) (*model.LostFoundItem, error) {
	item.ID = uuid.New()
	item.CreatedAt = time.Now()
	item.UpdatedAt = time.Now()
	r.items[item.ID] = item
	return item, nil
}

func (r *memRepo) GetByID(ctx context.Context, id uuid.UUID) (*model.LostFoundItemDetail, error) {
	item, ok := r.items[id]
	if !ok {
		return nil, repository.ErrItemNotFound
	}
	return &model.LostFoundItemDetail{
		LostFoundItem: *item,
		Reporter: model.ReporterInfo{
			ID:       item.UserID,
			FullName: "Tester",
			Username: "tester",
		},
	}, nil
}

func (r *memRepo) GetRawByID(ctx context.Context, id uuid.UUID) (*model.LostFoundItem, error) {
	item, ok := r.items[id]
	if !ok {
		return nil, repository.ErrItemNotFound
	}
	return item, nil
}

func (r *memRepo) List(ctx context.Context, filter dto.ItemFilterQuery) ([]model.LostFoundItemDetail, int64, error) {
	var list []model.LostFoundItemDetail
	for _, it := range r.items {
		list = append(list, model.LostFoundItemDetail{
			LostFoundItem: *it,
			Reporter: model.ReporterInfo{
				ID:       it.UserID,
				FullName: "Tester",
				Username: "tester",
			},
		})
	}
	return list, int64(len(list)), nil
}

func (r *memRepo) Update(ctx context.Context, item *model.LostFoundItem) (*model.LostFoundItem, error) {
	r.items[item.ID] = item
	return item, nil
}

func (r *memRepo) Delete(ctx context.Context, id uuid.UUID) error {
	if _, ok := r.items[id]; !ok {
		return repository.ErrItemNotFound
	}
	delete(r.items, id)
	return nil
}

func setupTestApp() (*fiber.App, uuid.UUID, string) {
	app := fiber.New()
	testUserID := uuid.New()
	token := "secret-test-token"

	authSvc := &mockAuthService{
		validToken: token,
		validUser: &authDto.UserResponse{
			ID: testUserID,
		},
	}

	repo := newMemRepo()
	svc := service.NewLostFoundService(repo, nil)
	h := handler.NewLostFoundHandler(svc, authSvc)

	api := app.Group("/api/v1/lost-found")
	api.Get("/items", h.GetItems)
	api.Get("/items/:id", h.GetItem)
	api.Post("/items", h.CreateItem)
	api.Patch("/items/:id", h.UpdateItem)
	api.Delete("/items/:id", h.DeleteItem)

	return app, testUserID, token
}

func TestLostFoundHandler_GetItems(t *testing.T) {
	app, _, _ := setupTestApp()

	req := httptest.NewRequest(http.MethodGet, "/api/v1/lost-found/items", nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", resp.StatusCode)
	}

	body, _ := io.ReadAll(resp.Body)
	var result map[string]any
	if err := json.Unmarshal(body, &result); err != nil {
		t.Fatalf("json parse error: %v", err)
	}

	if result["success"] != true {
		t.Errorf("expected success true, got %v", result["success"])
	}
}

func TestLostFoundHandler_GetItem_NotFound(t *testing.T) {
	app, _, _ := setupTestApp()

	randomID := uuid.New().String()
	req := httptest.NewRequest(http.MethodGet, "/api/v1/lost-found/items/"+randomID, nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}

	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected status 404, got %d", resp.StatusCode)
	}
}

func TestLostFoundHandler_GetItem_InvalidUUID(t *testing.T) {
	app, _, _ := setupTestApp()

	req := httptest.NewRequest(http.MethodGet, "/api/v1/lost-found/items/not-a-valid-uuid", nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}

	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected status 400, got %d", resp.StatusCode)
	}
}

func TestLostFoundHandler_CreateItem_Unauthorized(t *testing.T) {
	app, _, _ := setupTestApp()

	bodyBytes, _ := json.Marshal(map[string]any{
		"type":  "lost",
		"title": "Calculator",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/v1/lost-found/items", bytes.NewReader(bodyBytes))
	req.Header.Set("Content-Type", "application/json")

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}

	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected status 401, got %d", resp.StatusCode)
	}
}

func TestLostFoundHandler_CreateItem_ValidationFailed(t *testing.T) {
	app, _, token := setupTestApp()

	// Invalid type "unknown" (must be "lost" or "found")
	bodyBytes, _ := json.Marshal(map[string]any{
		"type":  "unknown",
		"title": "Calculator",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/v1/lost-found/items", bytes.NewReader(bodyBytes))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}

	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("expected status 422, got %d", resp.StatusCode)
	}
}

func TestLostFoundHandler_CreateItem_Success(t *testing.T) {
	app, _, token := setupTestApp()

	bodyBytes, _ := json.Marshal(map[string]any{
		"type":     "lost",
		"title":    "Scientific Calculator",
		"category": "electronics",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/v1/lost-found/items", bytes.NewReader(bodyBytes))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}

	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected status 201, got %d", resp.StatusCode)
	}

	body, _ := io.ReadAll(resp.Body)
	var result map[string]any
	if err := json.Unmarshal(body, &result); err != nil {
		t.Fatalf("json parse error: %v", err)
	}

	if result["success"] != true {
		t.Errorf("expected success true, got %v", result["success"])
	}
}

