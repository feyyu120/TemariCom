package service_test

import (
	"context"
	"testing"
	"time"

	"TemariCom/internal/modules/institution/dto"
	"TemariCom/internal/modules/institution/model"
	"TemariCom/internal/modules/institution/repository"
	"TemariCom/internal/modules/institution/service"
)

type mockInstitutionRepo struct {
	institutions map[int64]*model.Institution
	departments  map[int64]*model.Department
	nextInstID   int64
	nextDeptID   int64
}

func newMockInstitutionRepo() *mockInstitutionRepo {
	return &mockInstitutionRepo{
		institutions: make(map[int64]*model.Institution),
		departments:  make(map[int64]*model.Department),
		nextInstID:   1,
		nextDeptID:   1,
	}
}

func (m *mockInstitutionRepo) CreateInstitution(ctx context.Context, inst *model.Institution) (*model.Institution, error) {
	inst.ID = m.nextInstID
	m.nextInstID++
	inst.CreatedAt = time.Now()
	inst.UpdatedAt = time.Now()
	m.institutions[inst.ID] = inst
	return inst, nil
}

func (m *mockInstitutionRepo) GetInstitutionByID(ctx context.Context, id int64) (*model.InstitutionWithDepartmentCount, error) {
	inst, ok := m.institutions[id]
	if !ok {
		return nil, repository.ErrInstitutionNotFound
	}
	var count int64
	for _, d := range m.departments {
		if d.InstitutionID == id && d.IsActive {
			count++
		}
	}
	return &model.InstitutionWithDepartmentCount{
		Institution:     *inst,
		DepartmentCount: count,
	}, nil
}

func (m *mockInstitutionRepo) GetInstitutionBySlug(ctx context.Context, slug string) (*model.InstitutionWithDepartmentCount, error) {
	for _, inst := range m.institutions {
		if inst.Slug == slug {
			return m.GetInstitutionByID(ctx, inst.ID)
		}
	}
	return nil, repository.ErrInstitutionNotFound
}

func (m *mockInstitutionRepo) ListInstitutions(ctx context.Context, filter dto.InstitutionFilter) ([]model.InstitutionWithDepartmentCount, int64, error) {
	var list []model.InstitutionWithDepartmentCount
	for _, inst := range m.institutions {
		item, _ := m.GetInstitutionByID(ctx, inst.ID)
		list = append(list, *item)
	}
	return list, int64(len(list)), nil
}

func (m *mockInstitutionRepo) UpdateInstitution(ctx context.Context, inst *model.Institution) (*model.Institution, error) {
	if _, ok := m.institutions[inst.ID]; !ok {
		return nil, repository.ErrInstitutionNotFound
	}
	inst.UpdatedAt = time.Now()
	m.institutions[inst.ID] = inst
	return inst, nil
}

func (m *mockInstitutionRepo) DeleteInstitution(ctx context.Context, id int64) error {
	if _, ok := m.institutions[id]; !ok {
		return repository.ErrInstitutionNotFound
	}
	delete(m.institutions, id)
	return nil
}

func (m *mockInstitutionRepo) CheckSlugExists(ctx context.Context, slug string, excludeID *int64) (bool, error) {
	for _, inst := range m.institutions {
		if inst.Slug == slug {
			if excludeID != nil && inst.ID == *excludeID {
				continue
			}
			return true, nil
		}
	}
	return false, nil
}

func (m *mockInstitutionRepo) CreateDepartment(ctx context.Context, dept *model.Department) (*model.Department, error) {
	dept.ID = m.nextDeptID
	m.nextDeptID++
	dept.CreatedAt = time.Now()
	dept.UpdatedAt = time.Now()
	m.departments[dept.ID] = dept
	return dept, nil
}

func (m *mockInstitutionRepo) GetDepartmentByID(ctx context.Context, id int64) (*model.Department, error) {
	dept, ok := m.departments[id]
	if !ok {
		return nil, repository.ErrDepartmentNotFound
	}
	return dept, nil
}

func (m *mockInstitutionRepo) ListDepartmentsByInstitutionID(ctx context.Context, institutionID int64, activeOnly bool) ([]model.Department, error) {
	var list []model.Department
	for _, d := range m.departments {
		if d.InstitutionID == institutionID {
			if activeOnly && !d.IsActive {
				continue
			}
			list = append(list, *d)
		}
	}
	return list, nil
}

func (m *mockInstitutionRepo) UpdateDepartment(ctx context.Context, dept *model.Department) (*model.Department, error) {
	if _, ok := m.departments[dept.ID]; !ok {
		return nil, repository.ErrDepartmentNotFound
	}
	dept.UpdatedAt = time.Now()
	m.departments[dept.ID] = dept
	return dept, nil
}

func (m *mockInstitutionRepo) DeleteDepartment(ctx context.Context, id int64) error {
	if _, ok := m.departments[id]; !ok {
		return repository.ErrDepartmentNotFound
	}
	delete(m.departments, id)
	return nil
}

func TestInstitutionService_CreateAndGet(t *testing.T) {
	repo := newMockInstitutionRepo()
	svc := service.NewInstitutionService(repo, nil)

	ctx := context.Background()

	// 1. Create Institution
	req := &dto.CreateInstitutionRequest{
		Name: "Addis Ababa University",
		City: "Addis Ababa",
	}

	created, err := svc.CreateInstitution(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error creating institution: %v", err)
	}

	if created.ID == 0 {
		t.Errorf("expected positive ID, got %d", created.ID)
	}
	if created.Slug != "addis-ababa-university" {
		t.Errorf("expected slug 'addis-ababa-university', got '%s'", created.Slug)
	}
	if created.City != "Addis Ababa" {
		t.Errorf("expected city 'Addis Ababa', got '%s'", created.City)
	}

	// 2. Fetch by ID
	fetched, err := svc.GetInstitutionByID(ctx, created.ID, true)
	if err != nil {
		t.Fatalf("unexpected error fetching institution: %v", err)
	}
	if fetched.Name != req.Name {
		t.Errorf("expected name %s, got %s", req.Name, fetched.Name)
	}

	// 3. Fetch by Slug
	bySlug, err := svc.GetInstitutionBySlug(ctx, "addis-ababa-university", false)
	if err != nil {
		t.Fatalf("unexpected error fetching by slug: %v", err)
	}
	if bySlug.ID != created.ID {
		t.Errorf("expected ID %d, got %d", created.ID, bySlug.ID)
	}
}

func TestInstitutionService_SlugUniqueness(t *testing.T) {
	repo := newMockInstitutionRepo()
	svc := service.NewInstitutionService(repo, nil)
	ctx := context.Background()

	// Create first institution
	_, err := svc.CreateInstitution(ctx, &dto.CreateInstitutionRequest{
		Name: "Hawassa University",
		City: "Hawassa",
	})
	if err != nil {
		t.Fatalf("first creation failed: %v", err)
	}

	// Create second institution with the same name
	second, err := svc.CreateInstitution(ctx, &dto.CreateInstitutionRequest{
		Name: "Hawassa University",
		City: "Hawassa",
	})
	if err != nil {
		t.Fatalf("second creation failed: %v", err)
	}

	if second.Slug != "hawassa-university-1" {
		t.Errorf("expected duplicate slug to resolve to 'hawassa-university-1', got '%s'", second.Slug)
	}
}

func TestInstitutionService_DepartmentOperations(t *testing.T) {
	repo := newMockInstitutionRepo()
	svc := service.NewInstitutionService(repo, nil)
	ctx := context.Background()

	// Setup institution
	inst, err := svc.CreateInstitution(ctx, &dto.CreateInstitutionRequest{
		Name: "Jimma University",
		City: "Jimma",
	})
	if err != nil {
		t.Fatalf("failed to create institution: %v", err)
	}

	// Create Department
	code := "CS"
	dept, err := svc.CreateDepartment(ctx, inst.ID, &dto.CreateDepartmentRequest{
		Name: "Computer Science",
		Code: &code,
	})
	if err != nil {
		t.Fatalf("failed to create department: %v", err)
	}
	if dept.Name != "Computer Science" {
		t.Errorf("expected name 'Computer Science', got '%s'", dept.Name)
	}

	// List Departments
	depts, err := svc.ListDepartments(ctx, inst.ID, true)
	if err != nil {
		t.Fatalf("failed to list departments: %v", err)
	}
	if len(depts) != 1 {
		t.Fatalf("expected 1 department, got %d", len(depts))
	}

	// Update Department
	newName := "Software Engineering"
	updated, err := svc.UpdateDepartment(ctx, dept.ID, &dto.UpdateDepartmentRequest{
		Name: &newName,
	})
	if err != nil {
		t.Fatalf("failed to update department: %v", err)
	}
	if updated.Name != "Software Engineering" {
		t.Errorf("expected 'Software Engineering', got '%s'", updated.Name)
	}

	// Delete Department
	if err := svc.DeleteDepartment(ctx, dept.ID); err != nil {
		t.Fatalf("failed to delete department: %v", err)
	}
}
