//go:build integration

package repository_test

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"TemariCom/internal/modules/notification/model"
	"TemariCom/internal/modules/notification/repository"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func openNotificationIntegrationDB(t *testing.T) *pgxpool.Pool {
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

func seedNotifTestUser(t *testing.T, pool *pgxpool.Pool, name string) uuid.UUID {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	id := uuid.New()
	suffix := strings.ReplaceAll(id.String()[:8], "-", "")
	email := fmt.Sprintf("notif_it_%s@temaricom.test", suffix)
	username := fmt.Sprintf("notif_it_%s", suffix)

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
		_, _ = pool.Exec(cleanupCtx, `DELETE FROM notifications WHERE user_id = $1 OR actor_id = $1`, id)
		_, _ = pool.Exec(cleanupCtx, `DELETE FROM users WHERE id = $1`, id)
	})
	return id
}

func TestNotificationRepositoryIntegration_TxCursorAndUnreadLifecycle(t *testing.T) {
	pool := openNotificationIntegrationDB(t)
	ctx := context.Background()
	repo := repository.NewNotificationRepository(pool)

	recipient := seedNotifTestUser(t, pool, "Recipient Student")
	actor := seedNotifTestUser(t, pool, "Sender Student")
	ref1 := uuid.New()
	ref2 := uuid.New()

	// 1. Rolled-back transaction must leave zero persisted notifications
	txRollback, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin tx: %v", err)
	}
	if _, err := repo.CreateWithDB(ctx, txRollback, model.CreateNotificationParams{
		UserID:      recipient,
		ActorID:     &actor,
		Type:        model.NotificationTypeConnectionRequest,
		ReferenceID: &ref1,
		Title:       "Should Rollback",
		Body:        "Should not persist",
	}); err != nil {
		_ = txRollback.Rollback(ctx)
		t.Fatalf("CreateWithDB in rollback tx failed: %v", err)
	}
	_ = txRollback.Rollback(ctx)

	if cnt, err := repo.GetUnreadCount(ctx, recipient); err != nil || cnt != 0 {
		t.Fatalf("expected unread=0 after rollback, got %d err=%v", cnt, err)
	}

	// 2. Create two persisted notifications (verifying actor join + cursor pagination)
	n1, err := repo.Create(ctx, model.CreateNotificationParams{
		UserID:      recipient,
		ActorID:     &actor,
		Type:        model.NotificationTypeConnectionRequest,
		ReferenceID: &ref1,
		Title:       "Connection invitation",
		Body:        "Sender Student wants to connect",
		Metadata:    json.RawMessage(`{"connection_id":"1"}`),
	})
	if err != nil {
		t.Fatalf("Create n1 failed: %v", err)
	}
	if n1.Actor == nil || n1.Actor.FullName == nil || *n1.Actor.FullName != "Sender Student" {
		t.Fatalf("expected joined actor full name, got %+v", n1.Actor)
	}

	time.Sleep(5 * time.Millisecond)

	n2, err := repo.Create(ctx, model.CreateNotificationParams{
		UserID:      recipient,
		ActorID:     &actor,
		Type:        model.NotificationTypeConnectionAccepted,
		ReferenceID: &ref2,
		Title:       "Connection accepted",
		Body:        "Sender Student accepted your invitation",
	})
	if err != nil {
		t.Fatalf("Create n2 failed: %v", err)
	}

	page1, hasMore, err := repo.ListByUser(ctx, recipient, 1, nil, nil, false)
	if err != nil {
		t.Fatalf("ListByUser page 1 failed: %v", err)
	}
	if !hasMore || len(page1) != 1 || page1[0].ID != n2.ID {
		t.Fatalf("expected hasMore=true and newest notification n2 on page 1, got hasMore=%v len=%d", hasMore, len(page1))
	}

	page2, hasMore2, err := repo.ListByUser(ctx, recipient, 1, &page1[0].CreatedAt, &page1[0].ID, false)
	if err != nil {
		t.Fatalf("ListByUser page 2 failed: %v", err)
	}
	if hasMore2 || len(page2) != 1 || page2[0].ID != n1.ID {
		t.Fatalf("expected hasMore=false and n1 on page 2, got hasMore=%v len=%d", hasMore2, len(page2))
	}

	// 3. Mark one read, then mark all remaining read
	if err := repo.MarkAsRead(ctx, n2.ID, recipient); err != nil {
		t.Fatalf("MarkAsRead failed: %v", err)
	}
	if cnt, err := repo.GetUnreadCount(ctx, recipient); err != nil || cnt != 1 {
		t.Fatalf("expected unread=1 after MarkAsRead, got %d err=%v", cnt, err)
	}

	marked, err := repo.MarkAllAsRead(ctx, recipient)
	if err != nil || marked != 1 {
		t.Fatalf("expected MarkAllAsRead=1, got %d err=%v", marked, err)
	}
	if cnt, err := repo.GetUnreadCount(ctx, recipient); err != nil || cnt != 0 {
		t.Fatalf("expected unread=0 after MarkAllAsRead, got %d err=%v", cnt, err)
	}
}
