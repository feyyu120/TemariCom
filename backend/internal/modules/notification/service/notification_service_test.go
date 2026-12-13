package service_test

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"TemariCom/internal/modules/notification/dto"
	"TemariCom/internal/modules/notification/model"
	"TemariCom/internal/modules/notification/repository"
	"TemariCom/internal/modules/notification/service"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

type fakeNotificationRepo struct {
	mu            sync.Mutex
	notifications []model.Notification
	unreadCount   int64
	markReadErr   error
}

func (r *fakeNotificationRepo) Create(ctx context.Context, params model.CreateNotificationParams) (*model.Notification, error) {
	return r.CreateWithDB(ctx, nil, params)
}

func (r *fakeNotificationRepo) CreateWithDB(ctx context.Context, db repository.DBTX, params model.CreateNotificationParams) (*model.Notification, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	avatarKey := "avatars/actor/pic.png"
	n := model.Notification{
		ID:          uuid.New(),
		UserID:      params.UserID,
		ActorID:     params.ActorID,
		Type:        params.Type,
		ReferenceID: params.ReferenceID,
		Title:       params.Title,
		Body:        params.Body,
		Metadata:    params.Metadata,
		IsRead:      false,
		CreatedAt:   time.Now().UTC(),
	}
	if params.ActorID != nil {
		name := "Actor Student"
		n.Actor = &model.ActorInfo{
			ID:        *params.ActorID,
			FullName:  &name,
			AvatarKey: &avatarKey,
		}
	}
	r.notifications = append(r.notifications, n)
	r.unreadCount++
	return &n, nil
}

func (r *fakeNotificationRepo) MarkByReferenceReadWithDB(ctx context.Context, db repository.DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (int64, error) {
	return 0, nil
}

func (r *fakeNotificationRepo) DeleteByReferenceWithDB(ctx context.Context, db repository.DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (*uuid.UUID, error) {
	return nil, nil
}

func (r *fakeNotificationRepo) ListByUser(ctx context.Context, userID uuid.UUID, limit int, beforeTime *time.Time, beforeID *uuid.UUID, unreadOnly bool) ([]model.Notification, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	var filtered []model.Notification
	for _, n := range r.notifications {
		if n.UserID != userID {
			continue
		}
		if unreadOnly && n.IsRead {
			continue
		}
		if beforeTime != nil && beforeID != nil {
			if n.CreatedAt.After(*beforeTime) {
				continue
			}
			if n.CreatedAt.Equal(*beforeTime) && n.ID.String() >= beforeID.String() {
				continue
			}
		}
		filtered = append(filtered, n)
	}

	hasMore := false
	if len(filtered) > limit {
		filtered = filtered[:limit]
		hasMore = true
	}
	return filtered, hasMore, nil
}

func (r *fakeNotificationRepo) GetUnreadCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.unreadCount, nil
}

func (r *fakeNotificationRepo) MarkAsRead(ctx context.Context, notificationID, userID uuid.UUID) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.markReadErr != nil {
		return r.markReadErr
	}
	for i := range r.notifications {
		if r.notifications[i].ID == notificationID && r.notifications[i].UserID == userID {
			if !r.notifications[i].IsRead {
				r.notifications[i].IsRead = true
				r.unreadCount--
			}
			return nil
		}
	}
	return repository.ErrNotFound
}

func (r *fakeNotificationRepo) MarkAllAsRead(ctx context.Context, userID uuid.UUID) (int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var affected int64
	for i := range r.notifications {
		if r.notifications[i].UserID == userID && !r.notifications[i].IsRead {
			r.notifications[i].IsRead = true
			affected++
		}
	}
	r.unreadCount = 0
	return affected, nil
}

type recordedHubEvent struct {
	kind      string
	userID    uuid.UUID
	notif     model.Notification
	reason    string
	removedID *uuid.UUID
}

type recordingHub struct {
	mu     sync.Mutex
	events []recordedHubEvent
}

func (h *recordingHub) EnqueueNew(userID uuid.UUID, notif model.Notification) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.events = append(h.events, recordedHubEvent{
		kind:   "new",
		userID: userID,
		notif:  notif,
	})
}

func (h *recordingHub) EnqueueSync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.events = append(h.events, recordedHubEvent{
		kind:      "sync",
		userID:    userID,
		reason:    reason,
		removedID: removedNotificationID,
	})
}

func (h *recordingHub) snapshot() []recordedHubEvent {
	h.mu.Lock()
	defer h.mu.Unlock()
	cp := make([]recordedHubEvent, len(h.events))
	copy(cp, h.events)
	return cp
}

func TestNotificationService_CursorPaginationAndAvatarResolution(t *testing.T) {
	repo := &fakeNotificationRepo{}
	r2 := &storage.R2Client{BucketName: "temaricom", MediaBaseURL: "https://cdn.example.com"}
	svc := service.NewNotificationService(repo, r2)

	userID := uuid.New()
	actorID := uuid.New()
	t1 := time.Date(2026, 11, 29, 10, 0, 2, 0, time.UTC)
	t2 := time.Date(2026, 11, 29, 10, 0, 1, 0, time.UTC)
	key := "avatars/actor/photo.jpg"
	repo.notifications = []model.Notification{
		{
			ID:        uuid.MustParse("00000000-0000-0000-0000-000000000002"),
			UserID:    userID,
			ActorID:   &actorID,
			Actor:     &model.ActorInfo{ID: actorID, AvatarKey: &key},
			Type:      model.NotificationTypeConnectionRequest,
			Title:     "Newest",
			CreatedAt: t1,
		},
		{
			ID:        uuid.MustParse("00000000-0000-0000-0000-000000000001"),
			UserID:    userID,
			ActorID:   &actorID,
			Actor:     &model.ActorInfo{ID: actorID, AvatarKey: &key},
			Type:      model.NotificationTypeConnectionRequest,
			Title:     "Older",
			CreatedAt: t2,
		},
	}
	repo.unreadCount = 2

	page1, err := svc.ListNotifications(context.Background(), userID, 1, "", false)
	if err != nil {
		t.Fatalf("ListNotifications page1 failed: %v", err)
	}
	if !page1.HasMore || page1.NextCursor == nil {
		t.Fatalf("expected has_more=true and non-nil next_cursor")
	}
	if len(page1.Notifications) != 1 || page1.Notifications[0].Title != "Newest" {
		t.Fatalf("unexpected page1 items: %+v", page1.Notifications)
	}
	if page1.Notifications[0].Actor == nil || page1.Notifications[0].Actor.AvatarURL == nil ||
		*page1.Notifications[0].Actor.AvatarURL != "https://cdn.example.com/avatars/actor/photo.jpg" {
		t.Fatalf("expected resolved actor avatar_url, got %+v", page1.Notifications[0].Actor)
	}

	page2, err := svc.ListNotifications(context.Background(), userID, 1, *page1.NextCursor, false)
	if err != nil {
		t.Fatalf("ListNotifications page2 failed: %v", err)
	}
	if page2.HasMore || len(page2.Notifications) != 1 || page2.Notifications[0].Title != "Older" {
		t.Fatalf("unexpected page2 response: %+v", page2)
	}

	if _, err := svc.ListNotifications(context.Background(), userID, 10, "not-base64!", false); !errors.Is(err, dto.ErrInvalidCursor) {
		t.Fatalf("expected ErrInvalidCursor, got %v", err)
	}
}

func TestNotificationService_TxVsNotifyAndMarkReadSync(t *testing.T) {
	repo := &fakeNotificationRepo{}
	r2 := &storage.R2Client{BucketName: "temaricom", MediaBaseURL: "https://cdn.example.com"}
	hub := &recordingHub{}
	svc := service.NewNotificationService(repo, r2)
	svc.AttachHub(hub)

	userID := uuid.New()
	actorID := uuid.New()
	refID := uuid.New()

	// CreateInTx must NOT emit to hub before caller commits.
	n, err := svc.CreateInTx(context.Background(), nil, model.CreateNotificationParams{
		UserID:      userID,
		ActorID:     &actorID,
		Type:        model.NotificationTypeConnectionRequest,
		ReferenceID: &refID,
		Title:       "New connection request",
		Body:        "Alice wants to connect with you",
	})
	if err != nil {
		t.Fatalf("CreateInTx failed: %v", err)
	}
	if len(hub.snapshot()) != 0 {
		t.Fatalf("expected 0 hub events inside tx before commit")
	}

	svc.NotifyNew(userID, n)
	events := hub.snapshot()
	if len(events) != 1 || events[0].kind != "new" || events[0].notif.Actor == nil || events[0].notif.Actor.AvatarURL == nil {
		t.Fatalf("expected 1 new event with resolved avatar URL, got %+v", events)
	}

	// Missing notification should NOT sync hub.
	if _, err := svc.MarkAsRead(context.Background(), uuid.New(), userID); !errors.Is(err, repository.ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
	if len(hub.snapshot()) != 1 {
		t.Fatalf("expected no hub sync on missing notification")
	}

	unread, err := svc.MarkAsRead(context.Background(), n.ID, userID)
	if err != nil {
		t.Fatalf("MarkAsRead failed: %v", err)
	}
	if unread != 0 {
		t.Fatalf("expected unread=0 after MarkAsRead, got %d", unread)
	}
	events = hub.snapshot()
	if len(events) != 2 || events[1].kind != "sync" || events[1].reason != "marked_read" {
		t.Fatalf("expected sync event with reason marked_read, got %+v", events)
	}

	_, _ = svc.CreateNotification(context.Background(), model.CreateNotificationParams{
		UserID: userID,
		Type:   model.NotificationTypeSystem,
		Title:  "Welcome",
	})
	unread, err = svc.MarkAllAsRead(context.Background(), userID)
	if err != nil || unread != 0 {
		t.Fatalf("MarkAllAsRead unexpected result: unread=%d err=%v", unread, err)
	}
	events = hub.snapshot()
	last := events[len(events)-1]
	if last.kind != "sync" || last.reason != "marked_all_read" {
		t.Fatalf("expected marked_all_read sync event, got %+v", last)
	}
}
