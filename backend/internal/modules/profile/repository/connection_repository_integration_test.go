//go:build integration

package repository_test

import (
	"context"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	notifModel "TemariCom/internal/modules/notification/model"
	notifRepo "TemariCom/internal/modules/notification/repository"
	notifService "TemariCom/internal/modules/notification/service"
	"TemariCom/internal/modules/profile/model"
	"TemariCom/internal/modules/profile/repository"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func openConnectionIntegrationDB(t *testing.T) *pgxpool.Pool {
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

func seedConnectionTestUser(t *testing.T, pool *pgxpool.Pool, name string) uuid.UUID {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	id := uuid.New()
	suffix := strings.ReplaceAll(id.String()[:8], "-", "")
	email := fmt.Sprintf("conn_it_%s@temaricom.test", suffix)
	username := fmt.Sprintf("conn_it_%s", suffix)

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
		_, _ = pool.Exec(cleanupCtx, `
			DELETE FROM notifications WHERE user_id = $1 OR actor_id = $1
		`, id)
		_, _ = pool.Exec(cleanupCtx, `DELETE FROM users WHERE id = $1`, id)
	})

	return id
}

func TestConnectionRepositoryIntegration_MutualLifecycleAndAutoAccept(t *testing.T) {
	pool := openConnectionIntegrationDB(t)
	ctx := context.Background()

	nRepo := notifRepo.NewNotificationRepository(pool)
	nSvc := notifService.NewNotificationService(nRepo, nil)
	repo := repository.NewStudentProfileRepositoryWithNotifications(pool, nSvc)

	userA := seedConnectionTestUser(t, pool, "Abebe Kebede")
	userB := seedConnectionTestUser(t, pool, "Meron Tadesse")

	// 1. A sends connection request to B -> pending + incoming notification persisted
	res, err := repo.SendConnectionRequest(ctx, userA, userB)
	if err != nil {
		t.Fatalf("SendConnectionRequest(A->B) failed: %v", err)
	}
	if res.Status != model.ConnectionStatusPendingSent || res.CreatedNotification == nil {
		t.Fatalf("expected pending_sent with notification, got %+v", res)
	}

	if st, err := repo.GetConnectionStatus(ctx, userB, userA); err != nil || st != model.ConnectionStatusPendingReceived {
		t.Fatalf("expected B->A status pending_received, got %q err=%v", st, err)
	}

	// 2. B reciprocating with SendConnectionRequest(B->A) auto-accepts atomically
	autoRes, err := repo.SendConnectionRequest(ctx, userB, userA)
	if err != nil {
		t.Fatalf("SendConnectionRequest(B->A) failed: %v", err)
	}
	if !autoRes.AutoAccepted || autoRes.Status != model.ConnectionStatusConnected {
		t.Fatalf("expected mutual auto-accept -> connected, got %+v", autoRes)
	}
	if autoRes.TargetConnectionsCnt != 1 || autoRes.ActorConnectionsCnt != 1 {
		t.Fatalf("expected connection counts=1 for both, got target=%d actor=%d", autoRes.TargetConnectionsCnt, autoRes.ActorConnectionsCnt)
	}

	// Verify connection row and notifications in PostgreSQL
	var connCount int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM connections
		WHERE LEAST(requester_id, recipient_id) = LEAST($1::uuid, $2::uuid)
		  AND GREATEST(requester_id, recipient_id) = GREATEST($1::uuid, $2::uuid)
		  AND status = 'accepted'
	`, userA, userB).Scan(&connCount); err != nil || connCount != 1 {
		t.Fatalf("expected exactly 1 accepted connection row, got %d err=%v", connCount, err)
	}

	var acceptedNotifs int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM notifications
		WHERE user_id = $1 AND actor_id = $2 AND type = $3
	`, userA, userB, notifModel.NotificationTypeConnectionAccepted).Scan(&acceptedNotifs); err != nil || acceptedNotifs != 1 {
		t.Fatalf("expected 1 connection_accepted notification for A, got %d err=%v", acceptedNotifs, err)
	}

	// 3. Remove connection clears relation cleanly and drops counts to 0
	remRes, err := repo.RemoveConnection(ctx, userA, userB)
	if err != nil {
		t.Fatalf("RemoveConnection failed: %v", err)
	}
	if remRes.Status != model.ConnectionStatusNone || remRes.TargetConnectionsCnt != 0 || remRes.ActorConnectionsCnt != 0 {
		t.Fatalf("expected status none and counts 0 after removal, got %+v", remRes)
	}
}

func TestConnectionRepositoryIntegration_ConcurrentMutualConnectRace(t *testing.T) {
	pool := openConnectionIntegrationDB(t)
	ctx := context.Background()

	nSvc := notifService.NewNotificationService(notifRepo.NewNotificationRepository(pool), nil)
	repo := repository.NewStudentProfileRepositoryWithNotifications(pool, nSvc)

	userA := seedConnectionTestUser(t, pool, "Concurrent A")
	userB := seedConnectionTestUser(t, pool, "Concurrent B")

	var wg sync.WaitGroup
	errs := make(chan error, 2)
	wg.Add(2)
	go func() {
		defer wg.Done()
		_, err := repo.SendConnectionRequest(ctx, userA, userB)
		errs <- err
	}()
	go func() {
		defer wg.Done()
		_, err := repo.SendConnectionRequest(ctx, userB, userA)
		errs <- err
	}()
	wg.Wait()
	close(errs)

	for err := range errs {
		if err != nil {
			t.Fatalf("unexpected concurrent SendConnectionRequest error: %v", err)
		}
	}

	statusAB, err := repo.GetConnectionStatus(ctx, userA, userB)
	if err != nil {
		t.Fatalf("GetConnectionStatus(A, B) failed: %v", err)
	}
	statusBA, err := repo.GetConnectionStatus(ctx, userB, userA)
	if err != nil {
		t.Fatalf("GetConnectionStatus(B, A) failed: %v", err)
	}
	if statusAB != model.ConnectionStatusConnected || statusBA != model.ConnectionStatusConnected {
		t.Fatalf("expected both peers connected after concurrent mutual requests, got AB=%s BA=%s", statusAB, statusBA)
	}
}

func TestConnectionRepositoryIntegration_DeactivatedUserExcludedAndCancelDeletesNotif(t *testing.T) {
	pool := openConnectionIntegrationDB(t)
	ctx := context.Background()

	nSvc := notifService.NewNotificationService(notifRepo.NewNotificationRepository(pool), nil)
	repo := repository.NewStudentProfileRepositoryWithNotifications(pool, nSvc)

	userA := seedConnectionTestUser(t, pool, "Active User")
	userB := seedConnectionTestUser(t, pool, "Pending User")
	userC := seedConnectionTestUser(t, pool, "Deactivated Friend")

	// Request A->B then cancel it: notification should be deleted
	if _, err := repo.SendConnectionRequest(ctx, userA, userB); err != nil {
		t.Fatalf("SendConnectionRequest(A->B) failed: %v", err)
	}
	cancelRes, err := repo.CancelConnectionRequest(ctx, userA, userB)
	if err != nil {
		t.Fatalf("CancelConnectionRequest failed: %v", err)
	}
	if cancelRes.RemovedNotifID == nil {
		t.Fatalf("expected RemovedNotifID when canceling pending request")
	}

	// Connect A<->C then deactivate C: list and count must exclude C cleanly
	if _, err := repo.SendConnectionRequest(ctx, userA, userC); err != nil {
		t.Fatalf("SendConnectionRequest(A->C) failed: %v", err)
	}
	if _, err := repo.AcceptConnectionRequest(ctx, userC, userA); err != nil {
		t.Fatalf("AcceptConnectionRequest(C<-A) failed: %v", err)
	}
	if _, err := pool.Exec(ctx, `UPDATE users SET account_status = 'deactivated' WHERE id = $1`, userC); err != nil {
		t.Fatalf("deactivate user C: %v", err)
	}

	items, total, err := repo.ListConnections(ctx, userA, 20, 0)
	if err != nil {
		t.Fatalf("ListConnections failed: %v", err)
	}
	if total != 0 || len(items) != 0 {
		t.Fatalf("expected deactivated user excluded from ListConnections, got total=%d len=%d", total, len(items))
	}

	// Pending incoming request from B->A after B is deactivated must also be excluded from count
	if _, err := repo.SendConnectionRequest(ctx, userB, userA); err != nil {
		t.Fatalf("SendConnectionRequest(B->A) failed: %v", err)
	}
	if _, err := pool.Exec(ctx, `UPDATE users SET account_status = 'deactivated' WHERE id = $1`, userB); err != nil {
		t.Fatalf("deactivate user B: %v", err)
	}
	pendingCnt, err := repo.GetPendingConnectionRequestsCount(ctx, userA)
	if err != nil {
		t.Fatalf("GetPendingConnectionRequestsCount failed: %v", err)
	}
	if pendingCnt != 0 {
		t.Fatalf("expected deactivated requester excluded from pending count, got %d", pendingCnt)
	}
}
