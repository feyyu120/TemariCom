package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"TemariCom/internal/modules/marketplace/dto"
	"TemariCom/internal/modules/marketplace/model"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrItemNotFound = errors.New("marketplace item not found")
)

// MarketplaceRepository defines PostgreSQL persistence operations for marketplace listings.
type MarketplaceRepository interface {
	Create(ctx context.Context, item *model.MarketplaceItem) (*model.MarketplaceItem, error)
	GetByID(ctx context.Context, id uuid.UUID) (*model.MarketplaceItemDetail, error)
	GetRawByID(ctx context.Context, id uuid.UUID) (*model.MarketplaceItem, error)
	List(ctx context.Context, filter dto.ItemFilterQuery) ([]model.MarketplaceItemDetail, int64, error)
	Update(ctx context.Context, item *model.MarketplaceItem) (*model.MarketplaceItem, error)
	Delete(ctx context.Context, id uuid.UUID) error
}

type postgresMarketplaceRepository struct {
	db *pgxpool.Pool
}

// NewMarketplaceRepository constructs a PostgreSQL-backed MarketplaceRepository.
func NewMarketplaceRepository(db *pgxpool.Pool) MarketplaceRepository {
	return &postgresMarketplaceRepository{db: db}
}

const selectDetailColumns = `
	m.id,
	m.user_id,
	m.title,
	m.price,
	m.currency,
	m.location,
	m.phone,
	m.image_key,
	m.status,
	m.created_at,
	m.updated_at,
	u.id,
	COALESCE(u.full_name, ''),
	COALESCE(u.username, ''),
	COALESCE(u.avatar_key, ''),
	COALESCE(sp.department_name, ''),
	COALESCE(sp.institution_name, ''),
	u.is_verified,
	u.email
`

const fromDetailTables = `
	FROM marketplace_items m
	JOIN users u ON u.id = m.user_id
	LEFT JOIN student_profiles sp ON sp.user_id = u.id
`

type rowScanner interface {
	Scan(dest ...any) error
}

func scanMarketplaceDetail(scanner rowScanner) (model.MarketplaceItemDetail, error) {
	var item model.MarketplaceItemDetail
	var sellerAvatarKey string
	var sellerEmail *string

	err := scanner.Scan(
		&item.ID,
		&item.UserID,
		&item.Title,
		&item.Price,
		&item.Currency,
		&item.Location,
		&item.Phone,
		&item.ImageKey,
		&item.Status,
		&item.CreatedAt,
		&item.UpdatedAt,
		&item.Seller.ID,
		&item.Seller.FullName,
		&item.Seller.Username,
		&sellerAvatarKey,
		&item.Seller.Department,
		&item.Seller.Institution,
		&item.Seller.IsVerified,
		&sellerEmail,
	)
	if err != nil {
		return item, err
	}

	sanitizeSeller(&item.Seller, sellerAvatarKey, sellerEmail)
	return item, nil
}

func sanitizeSeller(seller *model.SellerInfo, avatarKey string, email *string) {
	seller.AvatarURL = avatarKey
	if seller.Username == "" && email != nil && *email != "" {
		parts := strings.Split(*email, "@")
		seller.Username = parts[0]
	}
	if seller.FullName == "" {
		if seller.Username != "" {
			seller.FullName = seller.Username
		} else {
			seller.FullName = "Campus Student"
		}
	}
}

// Create inserts a new marketplace listing into PostgreSQL.
func (r *postgresMarketplaceRepository) Create(ctx context.Context, item *model.MarketplaceItem) (*model.MarketplaceItem, error) {
	if r.db == nil {
		return nil, errors.New("database pool is not initialized")
	}

	const query = `
		INSERT INTO marketplace_items (
			user_id,
			title,
			price,
			currency,
			location,
			phone,
			image_key,
			status
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING
			id,
			user_id,
			title,
			price,
			currency,
			location,
			phone,
			image_key,
			status,
			created_at,
			updated_at
	`

	created := &model.MarketplaceItem{}
	err := r.db.QueryRow(
		ctx,
		query,
		item.UserID,
		item.Title,
		item.Price,
		item.Currency,
		item.Location,
		item.Phone,
		item.ImageKey,
		item.Status,
	).Scan(
		&created.ID,
		&created.UserID,
		&created.Title,
		&created.Price,
		&created.Currency,
		&created.Location,
		&created.Phone,
		&created.ImageKey,
		&created.Status,
		&created.CreatedAt,
		&created.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("create marketplace item: %w", err)
	}

	return created, nil
}

// GetByID returns a marketplace listing joined with non-sensitive seller info.
func (r *postgresMarketplaceRepository) GetByID(ctx context.Context, id uuid.UUID) (*model.MarketplaceItemDetail, error) {
	if r.db == nil {
		return nil, errors.New("database pool is not initialized")
	}

	query := "SELECT " + selectDetailColumns + fromDetailTables + " WHERE m.id = $1"
	item, err := scanMarketplaceDetail(r.db.QueryRow(ctx, query, id))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrItemNotFound
		}
		return nil, fmt.Errorf("get marketplace item by id: %w", err)
	}

	return &item, nil
}

// GetRawByID retrieves the base listing row for ownership checks and updates.
func (r *postgresMarketplaceRepository) GetRawByID(ctx context.Context, id uuid.UUID) (*model.MarketplaceItem, error) {
	if r.db == nil {
		return nil, errors.New("database pool is not initialized")
	}

	const query = `
		SELECT
			id,
			user_id,
			title,
			price,
			currency,
			location,
			phone,
			image_key,
			status,
			created_at,
			updated_at
		FROM marketplace_items
		WHERE id = $1
	`

	item := &model.MarketplaceItem{}
	err := r.db.QueryRow(ctx, query, id).Scan(
		&item.ID,
		&item.UserID,
		&item.Title,
		&item.Price,
		&item.Currency,
		&item.Location,
		&item.Phone,
		&item.ImageKey,
		&item.Status,
		&item.CreatedAt,
		&item.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrItemNotFound
		}
		return nil, fmt.Errorf("get raw marketplace item: %w", err)
	}

	return item, nil
}

// List queries marketplace listings with parameterized filters, newest first.
func (r *postgresMarketplaceRepository) List(ctx context.Context, filter dto.ItemFilterQuery) ([]model.MarketplaceItemDetail, int64, error) {
	if r.db == nil {
		return nil, 0, errors.New("database pool is not initialized")
	}

	var conditions []string
	var args []any
	argIdx := 1

	if filter.Status == "" {
		conditions = append(conditions, fmt.Sprintf("m.status = $%d", argIdx))
		args = append(args, model.StatusActive)
		argIdx++
	} else if filter.Status != "all" {
		conditions = append(conditions, fmt.Sprintf("m.status = $%d", argIdx))
		args = append(args, filter.Status)
		argIdx++
	}

	if filter.UserID != nil && *filter.UserID != uuid.Nil {
		conditions = append(conditions, fmt.Sprintf("m.user_id = $%d", argIdx))
		args = append(args, *filter.UserID)
		argIdx++
	}

	searchQuery := strings.TrimSpace(filter.Search)
	if searchQuery != "" {
		searchPattern := "%" + searchQuery + "%"
		conditions = append(conditions, fmt.Sprintf(
			"(m.title ILIKE $%d OR m.location ILIKE $%d)",
			argIdx, argIdx,
		))
		args = append(args, searchPattern)
		argIdx++
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM marketplace_items m %s", whereClause)
	var total int64
	if err := r.db.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count marketplace items: %w", err)
	}

	limit := filter.Limit
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	page := filter.Page
	if page < 0 {
		page = 0
	}
	offset := page * limit

	selectQuery := fmt.Sprintf(`
		SELECT %s
		%s
		%s
		ORDER BY m.created_at DESC, m.id DESC
		LIMIT $%d OFFSET $%d
	`, selectDetailColumns, fromDetailTables, whereClause, argIdx, argIdx+1)

	queryArgs := append(args, limit, offset)
	rows, err := r.db.Query(ctx, selectQuery, queryArgs...)
	if err != nil {
		return nil, 0, fmt.Errorf("list marketplace items: %w", err)
	}
	defer rows.Close()

	items := make([]model.MarketplaceItemDetail, 0)
	for rows.Next() {
		item, err := scanMarketplaceDetail(rows)
		if err != nil {
			return nil, 0, fmt.Errorf("scan marketplace item row: %w", err)
		}
		items = append(items, item)
	}

	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("marketplace rows iteration: %w", err)
	}

	return items, total, nil
}

// Update persists owner updates to an existing marketplace listing.
func (r *postgresMarketplaceRepository) Update(ctx context.Context, item *model.MarketplaceItem) (*model.MarketplaceItem, error) {
	if r.db == nil {
		return nil, errors.New("database pool is not initialized")
	}

	const query = `
		UPDATE marketplace_items
		SET
			title = $1,
			price = $2,
			location = $3,
			phone = $4,
			status = $5,
			image_key = $6
		WHERE id = $7
		RETURNING
			id,
			user_id,
			title,
			price,
			currency,
			location,
			phone,
			image_key,
			status,
			created_at,
			updated_at
	`

	updated := &model.MarketplaceItem{}
	err := r.db.QueryRow(
		ctx,
		query,
		item.Title,
		item.Price,
		item.Location,
		item.Phone,
		item.Status,
		item.ImageKey,
		item.ID,
	).Scan(
		&updated.ID,
		&updated.UserID,
		&updated.Title,
		&updated.Price,
		&updated.Currency,
		&updated.Location,
		&updated.Phone,
		&updated.ImageKey,
		&updated.Status,
		&updated.CreatedAt,
		&updated.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrItemNotFound
		}
		return nil, fmt.Errorf("update marketplace item: %w", err)
	}

	return updated, nil
}

// Delete removes a marketplace listing from PostgreSQL.
func (r *postgresMarketplaceRepository) Delete(ctx context.Context, id uuid.UUID) error {
	if r.db == nil {
		return errors.New("database pool is not initialized")
	}

	const query = `DELETE FROM marketplace_items WHERE id = $1`
	tag, err := r.db.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("delete marketplace item: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrItemNotFound
	}
	return nil
}
