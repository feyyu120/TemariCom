package service_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/learning/dto"
	"TemariCom/internal/learning/model"
	"TemariCom/internal/learning/repository"
	"TemariCom/internal/learning/service"

	"github.com/google/uuid"
)

type mockLearningRepo struct {
	materials map[uuid.UUID]*model.LearningMaterial
	likes     map[string]bool
	bookmarks map[string]bool
	subjects  []string
}

func newMockLearningRepo() *mockLearningRepo {
	return &mockLearningRepo{
		materials: make(map[uuid.UUID]*model.LearningMaterial),
		likes:     make(map[string]bool),
		bookmarks: make(map[string]bool),
		subjects:  []string{"Python Programming", "Calculus", "Physics", "Data Structures"},
	}
}

func (m *mockLearningRepo) Create(ctx context.Context, item *model.LearningMaterial) error {
	if item.ID == uuid.Nil {
		item.ID = uuid.New()
	}
	item.CreatedAt = time.Now()
	item.UpdatedAt = time.Now()
	m.materials[item.ID] = item
	return nil
}

func (m *mockLearningRepo) GetByID(ctx context.Context, id uuid.UUID, callerID *uuid.UUID) (*model.LearningMaterialDetail, error) {
	item, ok := m.materials[id]
	if !ok {
		return nil, repository.ErrNotFound
	}
	detail := &model.LearningMaterialDetail{
		LearningMaterial: *item,
		Author: model.AuthorInfo{
			ID:       item.UserID,
			FullName: "Test Student",
			Username: "teststudent",
		},
	}
	if item.MediaKey != nil {
		detail.MediaURL = *item.MediaKey
	} else if item.ExternalURL != nil {
		detail.MediaURL = *item.ExternalURL
	}
	if callerID != nil {
		likeKey := id.String() + ":" + callerID.String()
		detail.IsLikedByCaller = m.likes[likeKey]
		bmKey := id.String() + ":" + callerID.String()
		detail.IsBookmarkedByMe = m.bookmarks[bmKey]
	}
	return detail, nil
}

func (m *mockLearningRepo) List(ctx context.Context, filter dto.ListLearningMaterialsFilter, callerID *uuid.UUID) ([]*model.LearningMaterialDetail, int64, error) {
	var list []*model.LearningMaterialDetail
	for _, item := range m.materials {
		if filter.UserID != nil && item.UserID != *filter.UserID {
			continue
		}
		if filter.PostType != "" && string(item.PostType) != filter.PostType {
			continue
		}
		if filter.MaterialCategory != "" && string(item.MaterialCategory) != filter.MaterialCategory {
			continue
		}
		if filter.Query != "" {
			q := strings.ToLower(filter.Query)
			matches := strings.Contains(strings.ToLower(item.Title), q) ||
				(item.Subject != nil && strings.Contains(strings.ToLower(*item.Subject), q))
			if !matches {
				continue
			}
		}
		detail, _ := m.GetByID(ctx, item.ID, callerID)
		list = append(list, detail)
	}
	return list, int64(len(list)), nil
}

func (m *mockLearningRepo) Update(ctx context.Context, item *model.LearningMaterial) error {
	existing, ok := m.materials[item.ID]
	if !ok {
		return repository.ErrNotFound
	}
	if existing.UserID != item.UserID {
		return repository.ErrUnauthorized
	}
	item.UpdatedAt = time.Now()
	m.materials[item.ID] = item
	return nil
}

func (m *mockLearningRepo) Delete(ctx context.Context, id uuid.UUID, userID uuid.UUID) error {
	existing, ok := m.materials[id]
	if !ok {
		return repository.ErrNotFound
	}
	if existing.UserID != userID {
		return repository.ErrUnauthorized
	}
	delete(m.materials, id)
	return nil
}

func (m *mockLearningRepo) ToggleLike(ctx context.Context, materialID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	item, ok := m.materials[materialID]
	if !ok {
		return false, 0, repository.ErrNotFound
	}
	key := materialID.String() + ":" + userID.String()
	if m.likes[key] {
		delete(m.likes, key)
		if item.LikeCount > 0 {
			item.LikeCount--
		}
		return false, item.LikeCount, nil
	}
	m.likes[key] = true
	item.LikeCount++
	return true, item.LikeCount, nil
}

func (m *mockLearningRepo) ToggleBookmark(ctx context.Context, materialID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	item, ok := m.materials[materialID]
	if !ok {
		return false, 0, repository.ErrNotFound
	}
	key := materialID.String() + ":" + userID.String()
	if m.bookmarks[key] {
		delete(m.bookmarks, key)
		if item.BookmarkCount > 0 {
			item.BookmarkCount--
		}
		return false, item.BookmarkCount, nil
	}
	m.bookmarks[key] = true
	item.BookmarkCount++
	return true, item.BookmarkCount, nil
}

func (m *mockLearningRepo) GetDistinctSubjects(ctx context.Context, limit int) ([]string, error) {
	return m.subjects, nil
}

func (m *mockLearningRepo) ListComments(ctx context.Context, materialID uuid.UUID, callerID *uuid.UUID, limit, offset int) ([]*model.LearningComment, int64, error) {
	return []*model.LearningComment{}, 0, nil
}

func (m *mockLearningRepo) CreateComment(ctx context.Context, comment *model.LearningComment) error {
	comment.ID = uuid.New()
	return nil
}

func (m *mockLearningRepo) ToggleCommentLike(ctx context.Context, commentID uuid.UUID, userID uuid.UUID) (bool, int64, error) {
	return true, 1, nil
}

func setupTestService() (service.LearningService, *mockLearningRepo) {
	repo := newMockLearningRepo()
	r2Client := &storage.R2Client{
		BucketName:   "test-bucket",
		MediaBaseURL: "https://media.temaricom.com",
	}
	svc := service.NewLearningService(repo, r2Client)
	return svc, repo
}

func TestCreateMaterial_Success(t *testing.T) {
	svc, _ := setupTestService()
	ctx := context.Background()
	authorID := uuid.New()

	desc := "Complete python mid-term examination questions with answer keys."
	subject := "Computer Science"
	mediaKey := "learning/" + authorID.String() + "/123.pdf"
	mediaName := "python_exam_2023.pdf"
	mediaType := "application/pdf"
	var mediaSize int64 = 2048576

	req := dto.CreateLearningMaterialRequest{
		PostType:         "pdf",
		Title:            "Python Programming Past Exam 2023",
		Description:      &desc,
		Subject:          &subject,
		MaterialCategory: "past_exam",
		MediaKey:         &mediaKey,
		MediaName:        &mediaName,
		MediaType:        &mediaType,
		MediaSize:        &mediaSize,
		Tags:             []string{"#python", "#past-exam", "programming", "PYTHON"},
	}

	detail, err := svc.CreateMaterial(ctx, authorID, req)
	if err != nil {
		t.Fatalf("unexpected error creating material: %v", err)
	}

	if detail.Title != req.Title {
		t.Errorf("expected title %q, got %q", req.Title, detail.Title)
	}
	if detail.PostType != model.PostTypePDF {
		t.Errorf("expected post_type pdf, got %q", detail.PostType)
	}
	if detail.MaterialCategory != model.CategoryPastExam {
		t.Errorf("expected category past_exam, got %q", detail.MaterialCategory)
	}
	if detail.Status != model.StatusPublished {
		t.Errorf("expected default status published, got %q", detail.Status)
	}
	if detail.MediaURL == "" || !strings.Contains(detail.MediaURL, "https://media.temaricom.com/learning/") {
		t.Errorf("expected CDN media URL, got %q", detail.MediaURL)
	}

	// Verify tag normalization: deduplicated, lowercase, stripped '#'
	if len(detail.Tags) != 3 {
		t.Errorf("expected 3 unique tags, got %d (%v)", len(detail.Tags), detail.Tags)
	}
}

func TestCreateMaterial_LinkPost(t *testing.T) {
	svc, _ := setupTestService()
	ctx := context.Background()
	authorID := uuid.New()

	extURL := "https://mit.edu/courses/python-intro"
	req := dto.CreateLearningMaterialRequest{
		PostType:         "link",
		Title:            "MIT Python OpenCourseWare",
		MaterialCategory: "video_lecture",
		ExternalURL:      &extURL,
	}

	detail, err := svc.CreateMaterial(ctx, authorID, req)
	if err != nil {
		t.Fatalf("unexpected error creating link material: %v", err)
	}

	if detail.PostType != model.PostTypeLink {
		t.Errorf("expected post_type link, got %q", detail.PostType)
	}
	if detail.MediaURL != extURL {
		t.Errorf("expected media_url %q, got %q", extURL, detail.MediaURL)
	}
	if detail.MediaKey != nil {
		t.Errorf("expected nil media_key for link post, got %v", detail.MediaKey)
	}
}

func TestCreateMaterial_ValidationErrors(t *testing.T) {
	svc, _ := setupTestService()
	ctx := context.Background()
	authorID := uuid.New()
	mediaKey := "learning/1/2.pdf"

	// Short title
	_, err := svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "pdf",
		Title:            "",
		MaterialCategory: "lecture_note",
		MediaKey:         &mediaKey,
	})
	if err == nil {
		t.Error("expected error for empty title, got nil")
	}

	// Missing/invalid post type
	_, err = svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "invalid_type",
		Title:            "Valid Title",
		MaterialCategory: "lecture_note",
	})
	if err == nil {
		t.Error("expected error for invalid post type, got nil")
	}

	// Missing/invalid category
	_, err = svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "pdf",
		Title:            "Valid Title",
		MaterialCategory: "invalid_category",
	})
	if err == nil {
		t.Error("expected error for invalid category, got nil")
	}

	// Invalid post type
	_, err = svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "invalid_type",
		Title:            "Valid Title",
		MaterialCategory: "lecture_note",
		MediaKey:         &mediaKey,
	})
	if err == nil {
		t.Error("expected error for invalid post type, got nil")
	}

	// Invalid category
	_, err = svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "pdf",
		Title:            "Valid Title",
		MaterialCategory: "invalid_cat",
		MediaKey:         &mediaKey,
	})
	if err == nil {
		t.Error("expected error for invalid category, got nil")
	}
}

func TestSearchMaterials(t *testing.T) {
	svc, _ := setupTestService()
	ctx := context.Background()
	authorID := uuid.New()

	pySubject := "Python"
	calcSubject := "Calculus"
	k1 := "learning/1/1.pdf"
	k2 := "learning/1/2.docx"

	_, _ = svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "pdf",
		Title:            "Python Past Exam 2023",
		Subject:          &pySubject,
		MaterialCategory: "past_exam",
		MediaKey:         &k1,
	})
	_, _ = svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "document",
		Title:            "Calculus Integration Summary",
		Subject:          &calcSubject,
		MaterialCategory: "summary",
		MediaKey:         &k2,
	})

	// Search for "python"
	results, total, err := svc.ListMaterials(ctx, dto.ListLearningMaterialsFilter{Query: "python"}, nil)
	if err != nil {
		t.Fatalf("unexpected search error: %v", err)
	}
	if total != 1 {
		t.Errorf("expected 1 result for 'python', got %d", total)
	}
	if len(results) > 0 && !strings.Contains(results[0].Title, "Python") {
		t.Errorf("expected title to contain 'Python', got %q", results[0].Title)
	}
}

func TestInteractions_LikeAndBookmark(t *testing.T) {
	svc, _ := setupTestService()
	ctx := context.Background()
	authorID := uuid.New()
	studentID := uuid.New()
	mediaKey := "learning/1/manual.pdf"

	item, err := svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "pdf",
		Title:            "Data Structures Lab Manual",
		MaterialCategory: "lab_manual",
		MediaKey:         &mediaKey,
	})
	if err != nil {
		t.Fatalf("failed to create material: %v", err)
	}

	// 1. Toggle like ON
	likeRes, err := svc.ToggleLike(ctx, item.ID, studentID)
	if err != nil {
		t.Fatalf("failed to toggle like: %v", err)
	}
	if !likeRes.Active || likeRes.TotalCount != 1 {
		t.Errorf("expected like active=true, count=1; got active=%v, count=%d", likeRes.Active, likeRes.TotalCount)
	}

	// 2. Toggle like OFF
	likeRes, err = svc.ToggleLike(ctx, item.ID, studentID)
	if err != nil {
		t.Fatalf("failed to toggle like off: %v", err)
	}
	if likeRes.Active || likeRes.TotalCount != 0 {
		t.Errorf("expected like active=false, count=0; got active=%v, count=%d", likeRes.Active, likeRes.TotalCount)
	}

	// 3. Toggle bookmark ON
	bmRes, err := svc.ToggleBookmark(ctx, item.ID, studentID)
	if err != nil {
		t.Fatalf("failed to toggle bookmark: %v", err)
	}
	if !bmRes.Active || bmRes.TotalCount != 1 {
		t.Errorf("expected bookmark active=true, count=1; got active=%v, count=%d", bmRes.Active, bmRes.TotalCount)
	}
}

func TestUpdateAndDelete_Ownership(t *testing.T) {
	svc, _ := setupTestService()
	ctx := context.Background()
	ownerID := uuid.New()
	intruderID := uuid.New()
	mediaKey := "learning/1/sheet.pdf"

	item, _ := svc.CreateMaterial(ctx, ownerID, dto.CreateLearningMaterialRequest{
		PostType:         "pdf",
		Title:            "Physics Formula Sheet",
		MaterialCategory: "summary",
		MediaKey:         &mediaKey,
	})

	// Non-owner update should fail
	newTitle := "Hacked Title"
	_, err := svc.UpdateMaterial(ctx, item.ID, intruderID, dto.UpdateLearningMaterialRequest{
		Title: &newTitle,
	})
	if err == nil {
		t.Error("expected error when intruder updates material, got nil")
	}

	// Non-owner delete should fail
	err = svc.DeleteMaterial(ctx, item.ID, intruderID)
	if err == nil {
		t.Error("expected error when intruder deletes material, got nil")
	}

	// Owner update should succeed
	updated, err := svc.UpdateMaterial(ctx, item.ID, ownerID, dto.UpdateLearningMaterialRequest{
		Title: &newTitle,
	})
	if err != nil {
		t.Fatalf("owner update failed: %v", err)
	}
	if updated.Title != newTitle {
		t.Errorf("expected updated title %q, got %q", newTitle, updated.Title)
	}

	// Owner delete should succeed
	err = svc.DeleteMaterial(ctx, item.ID, ownerID)
	if err != nil {
		t.Fatalf("owner delete failed: %v", err)
	}

	// Confirm item is gone
	_, err = svc.GetMaterial(ctx, item.ID, nil)
	if !errors.Is(err, repository.ErrNotFound) {
		t.Errorf("expected ErrNotFound after deletion, got %v", err)
	}
}

func TestCreateMaterial_WithoutFileNormalizesToNote(t *testing.T) {
	svc, _ := setupTestService()
	ctx := context.Background()
	authorID := uuid.New()

	desc := "Quick exam tip summary without attachments."
	detail, err := svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "pdf",
		Title:            "Linear Algebra Study Note",
		Description:      &desc,
		MaterialCategory: "other",
	})
	if err != nil {
		t.Fatalf("unexpected error creating note without attachment: %v", err)
	}
	if detail.PostType != model.PostTypeOther {
		t.Errorf("expected post_type %q when no file is uploaded, got %q", model.PostTypeOther, detail.PostType)
	}
	if detail.MaterialCategory != model.CategoryLectureNote {
		t.Errorf("expected category %q when no file is uploaded, got %q", model.CategoryLectureNote, detail.MaterialCategory)
	}
	if detail.MediaURL != "" {
		t.Errorf("expected empty media_url when no file is uploaded, got %q", detail.MediaURL)
	}

	explicitSummary, err := svc.CreateMaterial(ctx, authorID, dto.CreateLearningMaterialRequest{
		PostType:         "photo",
		Title:            "Thermodynamics Quick Summary",
		Description:      &desc,
		MaterialCategory: "summary",
	})
	if err != nil {
		t.Fatalf("unexpected error creating summary without attachment: %v", err)
	}
	if explicitSummary.PostType != model.PostTypeOther {
		t.Errorf("expected post_type %q for fileless photo request, got %q", model.PostTypeOther, explicitSummary.PostType)
	}
	if explicitSummary.MaterialCategory != model.CategorySummary {
		t.Errorf("expected explicit category %q to be preserved, got %q", model.CategorySummary, explicitSummary.MaterialCategory)
	}
}

func TestPopularSubjects(t *testing.T) {
	svc, _ := setupTestService()
	ctx := context.Background()

	subjects, err := svc.GetPopularSubjects(ctx)
	if err != nil {
		t.Fatalf("failed to get subjects: %v", err)
	}
	if len(subjects) == 0 {
		t.Error("expected subjects list, got 0")
	}
}
