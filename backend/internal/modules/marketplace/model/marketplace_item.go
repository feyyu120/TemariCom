package model

import (
	"time"

	"github.com/google/uuid"
)

type ItemStatus string

const (
	StatusActive ItemStatus = "active"
	StatusSold   ItemStatus = "sold"
	StatusClosed ItemStatus = "closed"
)

// MarketplaceItem mirrors the marketplace_items PostgreSQL table.
type MarketplaceItem struct {
	ID        uuid.UUID  `json:"id"`
	UserID    uuid.UUID  `json:"user_id"`
	Title     string     `json:"title"`
	Price     float64    `json:"price"`
	Currency  string     `json:"currency"`
	Location  string     `json:"location"`
	Phone     string     `json:"phone"`
	ImageKey  string     `json:"image_key"`
	Status    ItemStatus `json:"status"`
	CreatedAt time.Time  `json:"created_at"`
	UpdatedAt time.Time  `json:"updated_at"`
}

// SellerInfo exposes non-sensitive public profile info for the seller.
type SellerInfo struct {
	ID          uuid.UUID `json:"id"`
	FullName    string    `json:"full_name"`
	Username    string    `json:"username"`
	AvatarURL   string    `json:"avatar_url,omitempty"`
	Department  string    `json:"department,omitempty"`
	Institution string    `json:"institution,omitempty"`
	IsVerified  bool      `json:"is_verified"`
}

// MarketplaceItemDetail combines a listing with resolved media URL and seller details.
type MarketplaceItemDetail struct {
	MarketplaceItem
	ImageURL string     `json:"image_url"`
	Seller   SellerInfo `json:"seller"`
}
