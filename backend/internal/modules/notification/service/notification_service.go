package service

import (
	"context"
	"fmt"
	"sync"

	"TemariCom/internal/modules/notification/dto"
	"TemariCom/internal/modules/notification/model"
	"TemariCom/internal/modules/notification/repository"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

// RealtimeHub dispatches ordered WebSocket notification events per user.
type RealtimeHub interface {
	EnqueueNew(userID uuid.UUID, notif model.Notification)
	EnqueueSync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID)
}

type NotificationService interface {
	AttachHub(hub RealtimeHub)
	CreateNotification(ctx context.Context, params model.CreateNotificationParams) (*model.Notification, error)
	CreateInTx(ctx context.Context, db repository.DBTX, params model.CreateNotificationParams) (*model.Notification, error)
	MarkByReferenceReadInTx(ctx context.Context, db repository.DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (int64, error)
	DeleteByReferenceInTx(ctx context.Context, db repository.DBTX, userID uuid.UUID, notifType string, referenceID uuid.UUID) (*uuid.UUID, error)
	NotifyNew(userID uuid.UUID, notif *model.Notification)
	NotifySync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID)
	ListNotifications(ctx context.Context, userID uuid.UUID, limit int, cursor string, unreadOnly bool) (*dto.NotificationListResponse, error)
	GetUnreadCount(ctx context.Context, userID uuid.UUID) (int64, error)
	MarkAsRead(ctx context.Context, notificationID, userID uuid.UUID) (int64, error)
	MarkAllAsRead(ctx context.Context, userID uuid.UUID) (int64, error)
}

type notificationService struct {
	repo    repository.NotificationRepository
	storage *storage.R2Client
	hubMu   sync.RWMutex
	hub     RealtimeHub
}

func NewNotificationService(repo repository.NotificationRepository, r2Storage *storage.R2Client) NotificationService {
	return &notificationService{
		repo:    repo,
		storage: r2Storage,
	}
}

func (s *notificationService) AttachHub(hub RealtimeHub) {
	s.hubMu.Lock()
	defer s.hubMu.Unlock()
	s.hub = hub
}

func (s *notificationService) getHub() RealtimeHub {
	s.hubMu.RLock()
	defer s.hubMu.RUnlock()
	return s.hub
}

func (s *notificationService) resolveActorAvatar(n *model.Notification) {
	if n == nil || n.Actor == nil || s.storage == nil {
		return
	}
	if n.Actor.AvatarKey != nil && *n.Actor.AvatarKey != "" {
		resolved := s.storage.AvatarURL(*n.Actor.AvatarKey)
		n.Actor.AvatarURL = &resolved
	}
}

func (s *notificationService) CreateInTx(
	ctx context.Context,
	db repository.DBTX,
	params model.CreateNotificationParams,
) (*model.Notification, error) {
	n, err := s.repo.CreateWithDB(ctx, db, params)
	if err != nil {
		return nil, err
	}
	s.resolveActorAvatar(n)
	return n, nil
}

func (s *notificationService) CreateNotification(
	ctx context.Context,
	params model.CreateNotificationParams,
) (*model.Notification, error) {
	n, err := s.repo.Create(ctx, params)
	if err != nil {
		return nil, err
	}
	s.resolveActorAvatar(n)
	s.NotifyNew(params.UserID, n)
	return n, nil
}

func (s *notificationService) MarkByReferenceReadInTx(
	ctx context.Context,
	db repository.DBTX,
	userID uuid.UUID,
	notifType string,
	referenceID uuid.UUID,
) (int64, error) {
	return s.repo.MarkByReferenceReadWithDB(ctx, db, userID, notifType, referenceID)
}

func (s *notificationService) DeleteByReferenceInTx(
	ctx context.Context,
	db repository.DBTX,
	userID uuid.UUID,
	notifType string,
	referenceID uuid.UUID,
) (*uuid.UUID, error) {
	return s.repo.DeleteByReferenceWithDB(ctx, db, userID, notifType, referenceID)
}

func (s *notificationService) NotifyNew(userID uuid.UUID, notif *model.Notification) {
	if notif == nil {
		return
	}
	hub := s.getHub()
	if hub == nil {
		return
	}
	copyNotif := *notif
	if notif.Actor != nil {
		actorCopy := *notif.Actor
		copyNotif.Actor = &actorCopy
	}
	s.resolveActorAvatar(&copyNotif)
	hub.EnqueueNew(userID, copyNotif)
}

func (s *notificationService) NotifySync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID) {
	hub := s.getHub()
	if hub == nil {
		return
	}
	hub.EnqueueSync(userID, reason, removedNotificationID)
}

func (s *notificationService) ListNotifications(
	ctx context.Context,
	userID uuid.UUID,
	limit int,
	cursor string,
	unreadOnly bool,
) (*dto.NotificationListResponse, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}

	var beforeTimePtr = (*struct {
		t  interface{}
		id uuid.UUID
	})(nil)
	_ = beforeTimePtr

	var err error
	if cursor != "" {
		beforeTime, beforeID, decErr := dto.DecodeCursor(cursor)
		if decErr != nil {
			return nil, decErr
		}
		items, hasMore, listErr := s.repo.ListByUser(ctx, userID, limit, &beforeTime, &beforeID, unreadOnly)
		if listErr != nil {
			return nil, listErr
		}
		unreadCount, countErr := s.repo.GetUnreadCount(ctx, userID)
		if countErr != nil {
			return nil, countErr
		}
		return s.buildListResponse(items, hasMore, unreadCount), nil
	}

	items, hasMore, err := s.repo.ListByUser(ctx, userID, limit, nil, nil, unreadOnly)
	if err != nil {
		return nil, err
	}
	unreadCount, err := s.repo.GetUnreadCount(ctx, userID)
	if err != nil {
		return nil, err
	}
	return s.buildListResponse(items, hasMore, unreadCount), nil
}

func (s *notificationService) buildListResponse(
	items []model.Notification,
	hasMore bool,
	unreadCount int64,
) *dto.NotificationListResponse {
	for i := range items {
		s.resolveActorAvatar(&items[i])
	}
	var nextCursor *string
	if hasMore && len(items) > 0 {
		last := items[len(items)-1]
		encoded := dto.EncodeCursor(last.CreatedAt, last.ID)
		nextCursor = &encoded
	}
	return &dto.NotificationListResponse{
		Notifications: items,
		UnreadCount:   unreadCount,
		HasMore:       hasMore,
		NextCursor:    nextCursor,
	}
}

func (s *notificationService) GetUnreadCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	return s.repo.GetUnreadCount(ctx, userID)
}

func (s *notificationService) MarkAsRead(ctx context.Context, notificationID, userID uuid.UUID) (int64, error) {
	if notificationID == uuid.Nil {
		return 0, fmt.Errorf("invalid notification id: %w", repository.ErrNotFound)
	}
	if err := s.repo.MarkAsRead(ctx, notificationID, userID); err != nil {
		return 0, err
	}
	unreadCount, err := s.repo.GetUnreadCount(ctx, userID)
	if err != nil {
		return 0, err
	}
	s.NotifySync(userID, "marked_read", nil)
	return unreadCount, nil
}

func (s *notificationService) MarkAllAsRead(ctx context.Context, userID uuid.UUID) (int64, error) {
	if _, err := s.repo.MarkAllAsRead(ctx, userID); err != nil {
		return 0, err
	}
	unreadCount, err := s.repo.GetUnreadCount(ctx, userID)
	if err != nil {
		return 0, err
	}
	s.NotifySync(userID, "marked_all_read", nil)
	return unreadCount, nil
}
