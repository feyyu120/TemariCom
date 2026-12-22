package service

import (
	"context"
	"errors"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"

	"TemariCom/internal/modules/notification/dto"
	"TemariCom/internal/modules/notification/model"
	"TemariCom/internal/modules/notification/repository"
	"TemariCom/internal/platform/push"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

var (
	ErrInvalidPushToken    = errors.New("valid push token is required")
	ErrInvalidPushPlatform = errors.New("push platform must be android or ios")
)

const (
	pushWorkerConcurrency = 16
	pushSendTimeout       = 10 * time.Second
)

// DirectMessagePushInput carries the payload needed to send a push notification for a direct chat message.
type DirectMessagePushInput struct {
	RecipientID    uuid.UUID
	ConversationID uuid.UUID
	MessageID      uuid.UUID
	SenderID       uuid.UUID
	SenderName     string
	BodyPreview    string
}

// RealtimeHub dispatches ordered WebSocket notification events per user.
type RealtimeHub interface {
	EnqueueNew(userID uuid.UUID, notif model.Notification)
	EnqueueSync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID)
}

type NotificationService interface {
	AttachHub(hub RealtimeHub)
	AttachPushSender(sender push.Sender)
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
	RegisterPushToken(ctx context.Context, userID uuid.UUID, token, platform string, deviceID *string) error
	UnregisterPushToken(ctx context.Context, userID uuid.UUID, token string) error
	SendDirectChatPush(ctx context.Context, input DirectMessagePushInput)
	Shutdown(ctx context.Context)
}

type notificationService struct {
	repo       repository.NotificationRepository
	storage    *storage.R2Client
	hubMu      sync.RWMutex
	hub        RealtimeHub
	pushMu     sync.RWMutex
	pushSender push.Sender
	pushClosed bool
	pushSem    chan struct{}
	pushWG     sync.WaitGroup
	pushCtx    context.Context
	pushCancel context.CancelFunc
}

func NewNotificationService(repo repository.NotificationRepository, r2Storage *storage.R2Client) NotificationService {
	pushCtx, pushCancel := context.WithCancel(context.Background())
	return &notificationService{
		repo:       repo,
		storage:    r2Storage,
		pushSem:    make(chan struct{}, pushWorkerConcurrency),
		pushCtx:    pushCtx,
		pushCancel: pushCancel,
	}
}

func (s *notificationService) AttachHub(hub RealtimeHub) {
	s.hubMu.Lock()
	defer s.hubMu.Unlock()
	s.hub = hub
}

func (s *notificationService) AttachPushSender(sender push.Sender) {
	s.pushMu.Lock()
	defer s.pushMu.Unlock()
	s.pushSender = sender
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
	if hub := s.getHub(); hub != nil {
		copyNotif := *notif
		if notif.Actor != nil {
			actorCopy := *notif.Actor
			copyNotif.Actor = &actorCopy
		}
		s.resolveActorAvatar(&copyNotif)
		hub.EnqueueNew(userID, copyNotif)
	}

	// Push notifications are intentionally restricted to connection requests and direct chats.
	if notif.Type != model.NotificationTypeConnectionRequest {
		return
	}

	title := strings.TrimSpace(notif.Title)
	if title == "" {
		title = "New connection request"
	}
	body := strings.TrimSpace(notif.Body)
	if body == "" {
		body = "Someone wants to connect with you"
	}

	data := map[string]string{
		"type":            model.NotificationTypeConnectionRequest,
		"notification_id": notif.ID.String(),
	}
	if notif.ReferenceID != nil && *notif.ReferenceID != uuid.Nil {
		data["reference_id"] = notif.ReferenceID.String()
	}
	if notif.ActorID != nil && *notif.ActorID != uuid.Nil {
		data["actor_id"] = notif.ActorID.String()
	}

	s.enqueuePush(userID, push.Message{
		Title:     title,
		Body:      body,
		ChannelID: "connections",
		Data:      data,
	})
}

func (s *notificationService) RegisterPushToken(
	ctx context.Context,
	userID uuid.UUID,
	token, platform string,
	deviceID *string,
) error {
	cleanToken := strings.TrimSpace(token)
	if len(cleanToken) < 16 || len(cleanToken) > 4096 {
		return ErrInvalidPushToken
	}

	cleanPlatform := strings.ToLower(strings.TrimSpace(platform))
	if cleanPlatform != model.PushPlatformAndroid && cleanPlatform != model.PushPlatformIOS {
		return ErrInvalidPushPlatform
	}

	var cleanDeviceID *string
	if deviceID != nil {
		trimmed := strings.TrimSpace(*deviceID)
		if trimmed != "" {
			if len(trimmed) > 255 {
				trimmed = trimmed[:255]
			}
			cleanDeviceID = &trimmed
		}
	}

	return s.repo.UpsertPushToken(ctx, model.UpsertPushTokenParams{
		UserID:   userID,
		Token:    cleanToken,
		Platform: cleanPlatform,
		DeviceID: cleanDeviceID,
	})
}

func (s *notificationService) UnregisterPushToken(ctx context.Context, userID uuid.UUID, token string) error {
	cleanToken := strings.TrimSpace(token)
	if cleanToken == "" || len(cleanToken) > 4096 {
		return ErrInvalidPushToken
	}
	return s.repo.DeletePushToken(ctx, userID, cleanToken)
}

func (s *notificationService) SendDirectChatPush(_ context.Context, input DirectMessagePushInput) {
	if input.RecipientID == uuid.Nil || input.ConversationID == uuid.Nil {
		return
	}

	title := strings.TrimSpace(input.SenderName)
	if title == "" {
		title = "New message"
	}
	body := strings.TrimSpace(input.BodyPreview)
	if body == "" {
		body = "Sent you a message"
	}

	data := map[string]string{
		"type":            "direct_chat",
		"conversation_id": input.ConversationID.String(),
	}
	if input.MessageID != uuid.Nil {
		data["message_id"] = input.MessageID.String()
	}
	if input.SenderID != uuid.Nil {
		data["sender_id"] = input.SenderID.String()
	}

	s.enqueuePush(input.RecipientID, push.Message{
		Title:     title,
		Body:      body,
		ChannelID: "chat",
		Data:      data,
	})
}

func (s *notificationService) Shutdown(ctx context.Context) {
	s.pushMu.Lock()
	s.pushClosed = true
	s.pushMu.Unlock()

	done := make(chan struct{})
	go func() {
		s.pushWG.Wait()
		close(done)
	}()

	select {
	case <-done:
	case <-ctx.Done():
	}

	s.pushCancel()
}

func (s *notificationService) enqueuePush(userID uuid.UUID, msg push.Message) {
	if userID == uuid.Nil {
		return
	}

	s.pushMu.RLock()
	sender := s.pushSender
	closed := s.pushClosed
	s.pushMu.RUnlock()
	if sender == nil || closed {
		return
	}

	select {
	case s.pushSem <- struct{}{}:
	default:
		log.Printf("[Push] dropping push notification for user=%s: worker pool saturated", userID)
		return
	}

	s.pushWG.Add(1)
	go func() {
		defer s.pushWG.Done()
		defer func() { <-s.pushSem }()

		sendCtx, cancel := context.WithTimeout(s.pushCtx, pushSendTimeout)
		defer cancel()

		s.sendPushToUser(sendCtx, sender, userID, msg)
	}()
}

func (s *notificationService) sendPushToUser(
	ctx context.Context,
	sender push.Sender,
	userID uuid.UUID,
	template push.Message,
) {
	tokens, err := s.repo.ListPushTokensByUser(ctx, userID)
	if err != nil {
		log.Printf("[Push] failed listing tokens user=%s: %v", userID, err)
		return
	}
	if len(tokens) == 0 {
		return
	}

	for _, tok := range tokens {
		msg := template
		msg.Token = tok
		if sendErr := sender.Send(ctx, msg); sendErr != nil {
			if errors.Is(sendErr, push.ErrUnregisteredToken) {
				if delErr := s.repo.DeletePushTokensByToken(ctx, tok); delErr != nil {
					log.Printf("[Push] failed deleting unregistered token user=%s: %v", userID, delErr)
				}
				continue
			}
			log.Printf("[Push] send error user=%s channel=%s: %v", userID, template.ChannelID, sendErr)
		}
	}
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
