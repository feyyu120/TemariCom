package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"TemariCom/internal/modules/institution/dto"
	"TemariCom/internal/modules/institution/model"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrInstitutionNotFound = errors.New("institution not found")
	ErrDepartmentNotFound  = errors.New("department not found")
	ErrDuplicateSlug       = errors.New("institution slug already exists")
	ErrDuplicateDepartment = errors.New("department already exists in this institution")
)

type InstitutionRepository interface {
	// Institution Operations
	CreateInstitution(ctx context.Context, inst *model.Institution) (*model.Institution, error)
	GetInstitutionByID(ctx context.Context, id int64) (*model.InstitutionWithDepartmentCount, error)
	GetInstitutionBySlug(ctx context.Context, slug string) (*model.InstitutionWithDepartmentCount, error)
	ListInstitutions(ctx context.Context, filter dto.InstitutionFilter) ([]model.InstitutionWithDepartmentCount, int64, error)
	UpdateInstitution(ctx context.Context, inst *model.Institution) (*model.Institution, error)
	DeleteInstitution(ctx context.Context, id int64) error
	CheckSlugExists(ctx context.Context, slug string, excludeID *int64) (bool, error)

	// Department Operations
	CreateDepartment(ctx context.Context, dept *model.Department) (*model.Department, error)
	GetDepartmentByID(ctx context.Context, id int64) (*model.Department, error)
	ListDepartmentsByInstitutionID(ctx context.Context, institutionID int64, activeOnly bool) ([]model.Department, error)
	UpdateDepartment(ctx context.Context, dept *model.Department) (*model.Department, error)
	DeleteDepartment(ctx context.Context, id int64) error
}

type postgresInstitutionRepository struct {
	db *pgxpool.Pool
}

func NewInstitutionRepository(db *pgxpool.Pool) InstitutionRepository {
	return &postgresInstitutionRepository{db: db}
}

// CreateInstitution inserts a new institution into the database.
func (r *postgresInstitutionRepository) CreateInstitution(ctx context.Context, inst *model.Institution) (*model.Institution, error) {
	query := `
		INSERT INTO institutions (
			name,
			slug,
			city,
			region,
			country_code,
			institution_type,
			logo_url,
			description,
			website_url,
			latitude,
			longitude,
			google_place_id,
			is_featured,
			is_active
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
		RETURNING
			id,
			name,
			slug,
			city,
			region,
			country_code,
			institution_type,
			logo_url,
			description,
			website_url,
			latitude,
			longitude,
			google_place_id,
			is_featured,
			is_active,
			created_at,
			updated_at
	`

	created := &model.Institution{}
	err := r.db.QueryRow(
		ctx,
		query,
		inst.Name,
		inst.Slug,
		inst.City,
		inst.Region,
		inst.CountryCode,
		inst.InstitutionType,
		inst.LogoURL,
		inst.Description,
		inst.WebsiteURL,
		inst.Latitude,
		inst.Longitude,
		inst.GooglePlaceID,
		inst.IsFeatured,
		inst.IsActive,
	).Scan(
		&created.ID,
		&created.Name,
		&created.Slug,
		&created.City,
		&created.Region,
		&created.CountryCode,
		&created.InstitutionType,
		&created.LogoURL,
		&created.Description,
		&created.WebsiteURL,
		&created.Latitude,
		&created.Longitude,
		&created.GooglePlaceID,
		&created.IsFeatured,
		&created.IsActive,
		&created.CreatedAt,
		&created.UpdatedAt,
	)

	if err != nil {
		if strings.Contains(err.Error(), "institutions_slug_key") || strings.Contains(err.Error(), "duplicate key") {
			return nil, ErrDuplicateSlug
		}
		return nil, fmt.Errorf("failed to create institution: %w", err)
	}

	return created, nil
}

// GetInstitutionByID fetches an institution by ID including active department count.
func (r *postgresInstitutionRepository) GetInstitutionByID(ctx context.Context, id int64) (*model.InstitutionWithDepartmentCount, error) {
	query := `
		SELECT
			i.id,
			i.name,
			i.slug,
			i.city,
			i.region,
			i.country_code,
			i.institution_type,
			i.logo_url,
			i.description,
			i.website_url,
			i.latitude,
			i.longitude,
			i.google_place_id,
			i.is_featured,
			i.is_active,
			i.created_at,
			i.updated_at,
			COUNT(d.id) AS department_count
		FROM institutions i
		LEFT JOIN departments d ON d.institution_id = i.id AND d.is_active = TRUE
		WHERE i.id = $1
		GROUP BY i.id
	`

	result := &model.InstitutionWithDepartmentCount{}
	err := r.db.QueryRow(ctx, query, id).Scan(
		&result.ID,
		&result.Name,
		&result.Slug,
		&result.City,
		&result.Region,
		&result.CountryCode,
		&result.InstitutionType,
		&result.LogoURL,
		&result.Description,
		&result.WebsiteURL,
		&result.Latitude,
		&result.Longitude,
		&result.GooglePlaceID,
		&result.IsFeatured,
		&result.IsActive,
		&result.CreatedAt,
		&result.UpdatedAt,
		&result.DepartmentCount,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrInstitutionNotFound
		}
		return nil, fmt.Errorf("failed to get institution by id: %w", err)
	}

	return result, nil
}

// GetInstitutionBySlug fetches an institution by slug including active department count.
func (r *postgresInstitutionRepository) GetInstitutionBySlug(ctx context.Context, slug string) (*model.InstitutionWithDepartmentCount, error) {
	query := `
		SELECT
			i.id,
			i.name,
			i.slug,
			i.city,
			i.region,
			i.country_code,
			i.institution_type,
			i.logo_url,
			i.description,
			i.website_url,
			i.latitude,
			i.longitude,
			i.google_place_id,
			i.is_featured,
			i.is_active,
			i.created_at,
			i.updated_at,
			COUNT(d.id) AS department_count
		FROM institutions i
		LEFT JOIN departments d ON d.institution_id = i.id AND d.is_active = TRUE
		WHERE i.slug = $1
		GROUP BY i.id
	`

	result := &model.InstitutionWithDepartmentCount{}
	err := r.db.QueryRow(ctx, query, slug).Scan(
		&result.ID,
		&result.Name,
		&result.Slug,
		&result.City,
		&result.Region,
		&result.CountryCode,
		&result.InstitutionType,
		&result.LogoURL,
		&result.Description,
		&result.WebsiteURL,
		&result.Latitude,
		&result.Longitude,
		&result.GooglePlaceID,
		&result.IsFeatured,
		&result.IsActive,
		&result.CreatedAt,
		&result.UpdatedAt,
		&result.DepartmentCount,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrInstitutionNotFound
		}
		return nil, fmt.Errorf("failed to get institution by slug: %w", err)
	}

	return result, nil
}

// ListInstitutions queries institutions with dynamic filtering, pagination, and sorting.
func (r *postgresInstitutionRepository) ListInstitutions(ctx context.Context, filter dto.InstitutionFilter) ([]model.InstitutionWithDepartmentCount, int64, error) {
	var conditions []string
	var args []interface{}
	argIdx := 1

	if filter.IsActive != nil {
		conditions = append(conditions, fmt.Sprintf("i.is_active = $%d", argIdx))
		args = append(args, *filter.IsActive)
		argIdx++
	} else {
		conditions = append(conditions, "i.is_active = TRUE")
	}

	if filter.City != "" {
		conditions = append(conditions, fmt.Sprintf("LOWER(i.city) = LOWER($%d)", argIdx))
		args = append(args, filter.City)
		argIdx++
	}

	if filter.Region != "" {
		conditions = append(conditions, fmt.Sprintf("LOWER(i.region) = LOWER($%d)", argIdx))
		args = append(args, filter.Region)
		argIdx++
	}

	if filter.CountryCode != "" {
		conditions = append(conditions, fmt.Sprintf("i.country_code = $%d", argIdx))
		args = append(args, strings.ToUpper(filter.CountryCode))
		argIdx++
	}

	if filter.InstitutionType != "" {
		conditions = append(conditions, fmt.Sprintf("i.institution_type = $%d", argIdx))
		args = append(args, filter.InstitutionType)
		argIdx++
	}

	if filter.IsFeatured != nil {
		conditions = append(conditions, fmt.Sprintf("i.is_featured = $%d", argIdx))
		args = append(args, *filter.IsFeatured)
		argIdx++
	}

	if filter.Search != "" {
		conditions = append(conditions, fmt.Sprintf("(i.name ILIKE $%d OR i.city ILIKE $%d OR i.slug ILIKE $%d)", argIdx, argIdx, argIdx))
		args = append(args, "%"+filter.Search+"%")
		argIdx++
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	// 1. Total count query
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM institutions i %s", whereClause)
	var total int64
	if err := r.db.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("failed to count institutions: %w", err)
	}

	if total == 0 {
		return []model.InstitutionWithDepartmentCount{}, 0, nil
	}

	// 2. Fetch paginated rows with department counts
	limit := filter.Limit
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	page := filter.Page
	if page <= 0 {
		page = 1
	}
	offset := (page - 1) * limit

	query := fmt.Sprintf(`
		SELECT
			i.id,
			i.name,
			i.slug,
			i.city,
			i.region,
			i.country_code,
			i.institution_type,
			i.logo_url,
			i.description,
			i.website_url,
			i.latitude,
			i.longitude,
			i.google_place_id,
			i.is_featured,
			i.is_active,
			i.created_at,
			i.updated_at,
			COUNT(d.id) AS department_count
		FROM institutions i
		LEFT JOIN departments d ON d.institution_id = i.id AND d.is_active = TRUE
		%s
		GROUP BY i.id
		ORDER BY i.is_featured DESC, i.name ASC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)

	args = append(args, limit, offset)

	rows, err := r.db.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to list institutions: %w", err)
	}
	defer rows.Close()

	var institutions []model.InstitutionWithDepartmentCount
	for rows.Next() {
		var item model.InstitutionWithDepartmentCount
		if err := rows.Scan(
			&item.ID,
			&item.Name,
			&item.Slug,
			&item.City,
			&item.Region,
			&item.CountryCode,
			&item.InstitutionType,
			&item.LogoURL,
			&item.Description,
			&item.WebsiteURL,
			&item.Latitude,
			&item.Longitude,
			&item.GooglePlaceID,
			&item.IsFeatured,
			&item.IsActive,
			&item.CreatedAt,
			&item.UpdatedAt,
			&item.DepartmentCount,
		); err != nil {
			return nil, 0, fmt.Errorf("failed to scan institution row: %w", err)
		}
		institutions = append(institutions, item)
	}

	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("rows error while listing institutions: %w", err)
	}

	return institutions, total, nil
}

// UpdateInstitution updates existing institution attributes.
func (r *postgresInstitutionRepository) UpdateInstitution(ctx context.Context, inst *model.Institution) (*model.Institution, error) {
	query := `
		UPDATE institutions
		SET
			name = $1,
			slug = $2,
			city = $3,
			region = $4,
			country_code = $5,
			institution_type = $6,
			logo_url = $7,
			description = $8,
			website_url = $9,
			latitude = $10,
			longitude = $11,
			google_place_id = $12,
			is_featured = $13,
			is_active = $14
		WHERE id = $15
		RETURNING
			id,
			name,
			slug,
			city,
			region,
			country_code,
			institution_type,
			logo_url,
			description,
			website_url,
			latitude,
			longitude,
			google_place_id,
			is_featured,
			is_active,
			created_at,
			updated_at
	`

	updated := &model.Institution{}
	err := r.db.QueryRow(
		ctx,
		query,
		inst.Name,
		inst.Slug,
		inst.City,
		inst.Region,
		inst.CountryCode,
		inst.InstitutionType,
		inst.LogoURL,
		inst.Description,
		inst.WebsiteURL,
		inst.Latitude,
		inst.Longitude,
		inst.GooglePlaceID,
		inst.IsFeatured,
		inst.IsActive,
		inst.ID,
	).Scan(
		&updated.ID,
		&updated.Name,
		&updated.Slug,
		&updated.City,
		&updated.Region,
		&updated.CountryCode,
		&updated.InstitutionType,
		&updated.LogoURL,
		&updated.Description,
		&updated.WebsiteURL,
		&updated.Latitude,
		&updated.Longitude,
		&updated.GooglePlaceID,
		&updated.IsFeatured,
		&updated.IsActive,
		&updated.CreatedAt,
		&updated.UpdatedAt,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrInstitutionNotFound
		}
		if strings.Contains(err.Error(), "institutions_slug_key") || strings.Contains(err.Error(), "duplicate key") {
			return nil, ErrDuplicateSlug
		}
		return nil, fmt.Errorf("failed to update institution: %w", err)
	}

	return updated, nil
}

// DeleteInstitution deletes an institution by ID.
func (r *postgresInstitutionRepository) DeleteInstitution(ctx context.Context, id int64) error {
	query := `DELETE FROM institutions WHERE id = $1`
	cmdTag, err := r.db.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("failed to delete institution: %w", err)
	}
	if cmdTag.RowsAffected() == 0 {
		return ErrInstitutionNotFound
	}
	return nil
}

// CheckSlugExists verifies whether a slug already belongs to another institution.
func (r *postgresInstitutionRepository) CheckSlugExists(ctx context.Context, slug string, excludeID *int64) (bool, error) {
	query := `SELECT EXISTS(SELECT 1 FROM institutions WHERE slug = $1`
	var args []interface{}
	args = append(args, slug)

	if excludeID != nil {
		query += " AND id != $2"
		args = append(args, *excludeID)
	}
	query += ")"

	var exists bool
	err := r.db.QueryRow(ctx, query, args...).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("failed to check slug existence: %w", err)
	}
	return exists, nil
}

// CreateDepartment inserts a new department for an institution.
func (r *postgresInstitutionRepository) CreateDepartment(ctx context.Context, dept *model.Department) (*model.Department, error) {
	query := `
		INSERT INTO departments (
			institution_id,
			name,
			code,
			description,
			is_active
		)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING
			id,
			institution_id,
			name,
			code,
			description,
			is_active,
			created_at,
			updated_at
	`

	created := &model.Department{}
	err := r.db.QueryRow(
		ctx,
		query,
		dept.InstitutionID,
		dept.Name,
		dept.Code,
		dept.Description,
		dept.IsActive,
	).Scan(
		&created.ID,
		&created.InstitutionID,
		&created.Name,
		&created.Code,
		&created.Description,
		&created.IsActive,
		&created.CreatedAt,
		&created.UpdatedAt,
	)

	if err != nil {
		if strings.Contains(err.Error(), "duplicate key") || strings.Contains(err.Error(), "departments_institution_id_name_key") {
			return nil, ErrDuplicateDepartment
		}
		return nil, fmt.Errorf("failed to create department: %w", err)
	}

	return created, nil
}

// GetDepartmentByID fetches a single department by ID.
func (r *postgresInstitutionRepository) GetDepartmentByID(ctx context.Context, id int64) (*model.Department, error) {
	query := `
		SELECT
			id,
			institution_id,
			name,
			code,
			description,
			is_active,
			created_at,
			updated_at
		FROM departments
		WHERE id = $1
	`

	dept := &model.Department{}
	err := r.db.QueryRow(ctx, query, id).Scan(
		&dept.ID,
		&dept.InstitutionID,
		&dept.Name,
		&dept.Code,
		&dept.Description,
		&dept.IsActive,
		&dept.CreatedAt,
		&dept.UpdatedAt,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrDepartmentNotFound
		}
		return nil, fmt.Errorf("failed to get department: %w", err)
	}

	return dept, nil
}

// ListDepartmentsByInstitutionID retrieves all departments under a given institution.
func (r *postgresInstitutionRepository) ListDepartmentsByInstitutionID(ctx context.Context, institutionID int64, activeOnly bool) ([]model.Department, error) {
	query := `
		SELECT
			id,
			institution_id,
			name,
			code,
			description,
			is_active,
			created_at,
			updated_at
		FROM departments
		WHERE institution_id = $1
	`
	var args []interface{}
	args = append(args, institutionID)

	if activeOnly {
		query += " AND is_active = TRUE"
	}

	query += " ORDER BY name ASC"

	rows, err := r.db.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to list departments: %w", err)
	}
	defer rows.Close()

	var depts []model.Department
	for rows.Next() {
		var d model.Department
		if err := rows.Scan(
			&d.ID,
			&d.InstitutionID,
			&d.Name,
			&d.Code,
			&d.Description,
			&d.IsActive,
			&d.CreatedAt,
			&d.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan department row: %w", err)
		}
		depts = append(depts, d)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rows error while listing departments: %w", err)
	}

	return depts, nil
}

// UpdateDepartment updates department details.
func (r *postgresInstitutionRepository) UpdateDepartment(ctx context.Context, dept *model.Department) (*model.Department, error) {
	query := `
		UPDATE departments
		SET
			name = $1,
			code = $2,
			description = $3,
			is_active = $4
		WHERE id = $5
		RETURNING
			id,
			institution_id,
			name,
			code,
			description,
			is_active,
			created_at,
			updated_at
	`

	updated := &model.Department{}
	err := r.db.QueryRow(
		ctx,
		query,
		dept.Name,
		dept.Code,
		dept.Description,
		dept.IsActive,
		dept.ID,
	).Scan(
		&updated.ID,
		&updated.InstitutionID,
		&updated.Name,
		&updated.Code,
		&updated.Description,
		&updated.IsActive,
		&updated.CreatedAt,
		&updated.UpdatedAt,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrDepartmentNotFound
		}
		if strings.Contains(err.Error(), "duplicate key") {
			return nil, ErrDuplicateDepartment
		}
		return nil, fmt.Errorf("failed to update department: %w", err)
	}

	return updated, nil
}

// DeleteDepartment removes a department record by ID.
func (r *postgresInstitutionRepository) DeleteDepartment(ctx context.Context, id int64) error {
	query := `DELETE FROM departments WHERE id = $1`
	cmdTag, err := r.db.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("failed to delete department: %w", err)
	}
	if cmdTag.RowsAffected() == 0 {
		return ErrDepartmentNotFound
	}
	return nil
}
