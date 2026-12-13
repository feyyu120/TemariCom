//go:build integration

package repository_test

import (
	"context"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	notifRepo "TemariCom/internal/modules/notification/repository"
	notifService "TemariCom/internal/modules/notification/service"
	"TemariCom/internal/modules/post/dto"
	"TemariCom/internal/modules/post/model"
	"TemariCom/internal/modules/post/repository"
	profileRepo "TemariCom/internal/modules/profile/repository"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func openPostIntegrationDB(t *testing.T) *pgxpool.Pool {
	t.Helper()
	_ = godotenv.Load("../../../../.env")

	dbURL := strings.TrimSpace(os.Getenv("DB_URL"))
	if dbURL == "" {
		dbURL = strings.TrimSpace(os.Getenv("DATABASE_URL"))
	}
	if dbURL == "" {
		t.Skip("DB_URL (or DATABASE_URL) is not set; skipping PostgreSQL integration test")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatalf("connect PostgreSQL: %v", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		t.Fatalf("ping PostgreSQL: %v", err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func seedPostTestUser(t *testing.T, pool *pgxpool.Pool, name string) uuid.UUID {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	id := uuid.New()
	suffix := strings.ReplaceAll(id.String()[:8], "-", "")
	email := fmt.Sprintf("post_it_%s@temaricom.test", suffix)
	username := fmt.Sprintf("post_it_%s", suffix)

	_, err := pool.Exec(ctx, `
		INSERT INTO users (id, email, username, full_name, account_status)
		VALUES ($1, $2, $3, $4, 'active')
	`, id, email, username, name)
	if err != nil {
		t.Fatalf("insert test user: %v", err)
	}

	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `DELETE FROM posts WHERE user_id = $1`, id)
		_, _ = pool.Exec(cleanupCtx, `DELETE FROM notifications WHERE user_id = $1 OR actor_id = $1`, id)
		_, _ = pool.Exec(cleanupCtx, `DELETE FROM users WHERE id = $1`, id)
	})
	return id
}

func TestPostRepositoryIntegration_NoteAndConnectionStatus(t *testing.T) {
	pool := openPostIntegrationDB(t)
	ctx := context.Background()

	postRepo := repository.NewPostRepository(pool)
	nSvc := notifService.NewNotificationService(notifRepo.NewNotificationRepository(pool), nil)
	pRepo := profileRepo.NewStudentProfileRepositoryWithNotifications(pool, nSvc)

	author := seedPostTestUser(t, pool, "Note Author")
	viewer := seedPostTestUser(t, pool, "Feed Viewer")

	noteDesc := "Text note without file upload."
	note := &model.Post{
		ID:          uuid.New(),
		UserID:      author,
		PostType:    model.PostTypeOther,
		Title:       "Operating Systems Study Note",
		Description: &noteDesc,
		Category:    model.CategoryLectureNote,
		IsPublic:    true,
		Status:      model.StatusPublished,
		Tags:        []string{"os", "notes"},
	}

	if err := postRepo.Create(ctx, note); err != nil {
		t.Fatalf("Create text note failed: %v", err)
	}

	// Before connecting: caller sees connection_status=none, is_following_author=false
	detail, err := postRepo.GetByID(ctx, note.ID, &viewer)
	if err != nil {
		t.Fatalf("GetByID failed: %v", err)
	}
	if detail.ConnectionStatus != "none" || detail.IsFollowingAuthor {
		t.Fatalf("expected connection_status=none and is_following_author=false, got status=%q following=%v", detail.ConnectionStatus, detail.IsFollowingAuthor)
	}

	// Viewer sends connection request -> GetByID & List reflect pending_sent and derived follow
	if _, err := pRepo.SendConnectionRequest(ctx, viewer, author); err != nil {
		t.Fatalf("SendConnectionRequest failed: %v", err)
	}
	detailPending, err := postRepo.GetByID(ctx, note.ID, &viewer)
	if err != nil {
		t.Fatalf("GetByID pending failed: %v", err)
	}
	if detailPending.ConnectionStatus != "pending_sent" || !detailPending.IsFollowingAuthor {
		t.Fatalf("expected pending_sent and derived follow true, got status=%q following=%v", detailPending.ConnectionStatus, detailPending.IsFollowingAuthor)
	}

	// Author accepts -> connected
	if _, err := pRepo.AcceptConnectionRequest(ctx, author, viewer); err != nil {
		t.Fatalf("AcceptConnectionRequest failed: %v", err)
	}
	listItems, _, err := postRepo.List(ctx, dto.ListPostsFilter{UserID: &author, Status: "published"}, &viewer)
	if err != nil {
		t.Fatalf("List failed: %v", err)
	}
	if len(listItems) == 0 || listItems[0].ConnectionStatus != "connected" {
		t.Fatalf("expected List item connection_status=connected, got %+v", listItems)
	}

	// Comment & comment-like triggers update counts atomically
	comment := &model.PostComment{
		PostID:  note.ID,
		UserID:  viewer,
		Content: "Super helpful summary!",
	}
	if err := postRepo.CreateComment(ctx, comment); err != nil {
		t.Fatalf("CreateComment failed: %v", err)
	}
	liked, likeCnt, err := postRepo.ToggleCommentLike(ctx, comment.ID, author)
	if err != nil || !liked || likeCnt != 1 {
		t.Fatalf("ToggleCommentLike failed: liked=%v cnt=%d err=%v", liked, likeCnt, err)
	}

	afterComment, err := postRepo.GetByID(ctx, note.ID, &viewer)
	if err != nil {
		t.Fatalf("GetByID after comment failed: %v", err)
	}
	if afterComment.CommentCount != 1 {
		t.Fatalf("expected comment_count trigger to set 1, got %d", afterComment.CommentCount)
	}

	// Post like & bookmark toggles persist accurately in post_likes / post_bookmarks
	likedPost, likeTotal, err := postRepo.ToggleLike(ctx, note.ID, viewer)
	if err != nil || !likedPost || likeTotal != 1 {
		t.Fatalf("ToggleLike failed: liked=%v total=%d err=%v", likedPost, likeTotal, err)
	}
	bookmarkedPost, bmTotal, err := postRepo.ToggleBookmark(ctx, note.ID, viewer)
	if err != nil || !bookmarkedPost || bmTotal != 1 {
		t.Fatalf("ToggleBookmark failed: bookmarked=%v total=%d err=%v", bookmarkedPost, bmTotal, err)
	}
}
