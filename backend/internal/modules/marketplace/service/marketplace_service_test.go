package service_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"TemariCom/internal/apperr"
	"TemariCom/internal/modules/marketplace/dto"
	"TemariCom/internal/modules/marketplace/model"
	"TemariCom/internal/modules/marketplace/repository"
	"TemariCom/internal/modules/marketplace/service"

	"github.com/google/uuid"
)

type mockMarketplaceRepo struct {
	items map[uuid.UUID]*model.MarketplaceItem
}

func newMockMarketplaceRepo() *mockMarketplaceRepo {
	return &mockMarketplaceRepo{items: make(map[uuid.UUID]*model.MarketplaceItem)}
}

func (m *mockMarketplaceRepo) Create(_ context.Context, item *model.MarketplaceItem) (*model.MarketplaceItem, error) {
	copyItem := *item
	copyItem.ID = uuid.New()
	now := time.Now().UTC()
	copyItem.CreatedAt = now
	copyItem.UpdatedAt = now
	m.items[copyItem.ID] = &copyItem
	return &copyItem, nil
}

func (m *mockMarketplaceRepo) GetByID(_ context.Context, id uuid.UUID) (*model.MarketplaceItemDetail, error) {
	item, ok := m.items[id]
	if !ok {
		return nil, repository.ErrItemNotFound
	}
	return &model.MarketplaceItemDetail{
		MarketplaceItem: *item,
		Seller: model.SellerInfo{
			ID:         item.UserID,
			FullName:   "Student Seller",
			Username:   "seller",
			IsVerified: true,
		},
	}, nil
}

func (m *mockMarketplaceRepo) GetRawByID(_ context.Context, id uuid.UUID) (*model.MarketplaceItem, error) {
	item, ok := m.items[id]
	if !ok {
		return nil, repository.ErrItemNotFound
	}
	copyItem := *item
	return &copyItem, nil
}

func (m *mockMarketplaceRepo) List(_ context.Context, filter dto.ItemFilterQuery) ([]model.MarketplaceItemDetail, int64, error) {
	var out []model.MarketplaceItemDetail
	for _, it := range m.items {
		if filter.Status == "" && it.Status != model.StatusActive {
			continue
		}
		if filter.Status != "" && filter.Status != "all" && string(it.Status) != filter.Status {
			continue
		}
		if filter.UserID != nil && it.UserID != *filter.UserID {
			continue
		}
		out = append(out, model.MarketplaceItemDetail{
			MarketplaceItem: *it,
			Seller: model.SellerInfo{
				ID:       it.UserID,
				FullName: "Student Seller",
				Username: "seller",
			},
		})
	}
	return out, int64(len(out)), nil
}

func (m *mockMarketplaceRepo) Update(_ context.Context, item *model.MarketplaceItem) (*model.MarketplaceItem, error) {
	if _, ok := m.items[item.ID]; !ok {
		return nil, repository.ErrItemNotFound
	}
	copyItem := *item
	copyItem.UpdatedAt = time.Now().UTC()
	m.items[item.ID] = &copyItem
	return &copyItem, nil
}

func (m *mockMarketplaceRepo) Delete(_ context.Context, id uuid.UUID) error {
	if _, ok := m.items[id]; !ok {
		return repository.ErrItemNotFound
	}
	delete(m.items, id)
	return nil
}

func TestMarketplaceService_CreateAndGet(t *testing.T) {
	repo := newMockMarketplaceRepo()
	svc := service.NewMarketplaceService(repo, nil)
	ctx := context.Background()
	sellerID := uuid.New()
	price := 450.5

	created, err := svc.CreateItem(ctx, sellerID, &dto.CreateItemRequest{
		Title:    "  Calculus Textbook  ",
		Location: " Main Library ",
		Price:    &price,
		Phone:    " +251911223344 ",
		ImageKey: "marketplace/u1/photo.jpg",
	})
	if err != nil {
		t.Fatalf("unexpected create error: %v", err)
	}

	if created.Title != "Calculus Textbook" || created.Location != "Main Library" || created.Currency != "ETB" {
		t.Fatalf("unexpected normalized listing: %+v", created)
	}
	if created.Status != model.StatusActive || created.ImageURL != "marketplace/u1/photo.jpg" {
		t.Fatalf("unexpected status or image URL: %+v", created)
	}

	fetched, err := svc.GetItem(ctx, created.ID)
	if err != nil {
		t.Fatalf("unexpected get error: %v", err)
	}
	if fetched.ID != created.ID {
		t.Fatalf("expected %s, got %s", created.ID, fetched.ID)
	}
}

func TestMarketplaceService_ValidationAndAuthorization(t *testing.T) {
	repo := newMockMarketplaceRepo()
	svc := service.NewMarketplaceService(repo, nil)
	ctx := context.Background()
	ownerID := uuid.New()
	otherID := uuid.New()
	price := 300.0

	if _, err := svc.CreateItem(ctx, ownerID, &dto.CreateItemRequest{
		Title:    "Calculator",
		Location: "Block 10",
		Price:    &price,
		Phone:    "+251911223344",
		ImageKey: "../secret.jpg",
	}); err == nil {
		t.Fatal("expected traversal image_key to fail")
	}

	neg := -5.0
	if _, err := svc.CreateItem(ctx, ownerID, &dto.CreateItemRequest{
		Title:    "Calculator",
		Location: "Block 10",
		Price:    &neg,
		Phone:    "+251911223344",
		ImageKey: "marketplace/ok.jpg",
	}); err == nil {
		t.Fatal("expected negative price to fail")
	}

	created, err := svc.CreateItem(ctx, ownerID, &dto.CreateItemRequest{
		Title:    "Calculator",
		Location: "Block 10",
		Price:    &price,
		Phone:    "+251911223344",
		ImageKey: "marketplace/ok.jpg",
	})
	if err != nil {
		t.Fatalf("unexpected create error: %v", err)
	}

	sold := "sold"
	_, err = svc.UpdateItem(ctx, otherID, created.ID, &dto.UpdateItemRequest{Status: &sold})
	var appErr *apperr.AppError
	if !errors.As(err, &appErr) || appErr.Code != apperr.CodeForbidden {
		t.Fatalf("expected forbidden on non-owner update, got %v", err)
	}

	err = svc.DeleteItem(ctx, otherID, created.ID)
	if !errors.As(err, &appErr) || appErr.Code != apperr.CodeForbidden {
		t.Fatalf("expected forbidden on non-owner delete, got %v", err)
	}

	if err := svc.DeleteItem(ctx, ownerID, created.ID); err != nil {
		t.Fatalf("expected owner delete to succeed, got %v", err)
	}
}
