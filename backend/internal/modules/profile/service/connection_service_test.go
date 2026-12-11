package service_test

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	notifModel "TemariCom/internal/modules/notification/model"
	"TemariCom/internal/modules/profile/dto"
	"TemariCom/internal/modules/profile/model"
	"TemariCom/internal/modules/profile/repository"
	"TemariCom/internal/modules/profile/service"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

type notifCall struct {
	kind      string // "new" | "sync"
	userID    uuid.UUID
	notif     *notifModel.Notification
	reason    string
	removedID *uuid.UUID
}

type spyConnectionNotifier struct {
	mu    sync.Mutex
	calls []notifCall
}

func (s *spyConnectionNotifier) NotifyNew(userID uuid.UUID, notif *notifModel.Notification) {
	s.mu.Lock()
	defer s.mu.Unlock()
	cp := *notif
	s.calls = append(s.calls, notifCall{
		kind:   "new",
		userID: userID,
		notif:  &cp,
	})
}

func (s *spyConnectionNotifier) NotifySync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.calls = append(s.calls, notifCall{
		kind:      "sync",
		userID:    userID,
		reason:    reason,
		removedID: removedNotificationID,
	})
}

func (s *spyConnectionNotifier) reset() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.calls = nil
}

func (s *spyConnectionNotifier) snapshot() []notifCall {
	s.mu.Lock()
	defer s.mu.Unlock()
	cp := make([]notifCall, len(s.calls))
	copy(cp, s.calls)
	return cp
}

type pairKey struct {
	low  uuid.UUID
	high uuid.UUID
}

func makePairKey(a, b uuid.UUID) pairKey {
	if a.String() < b.String() {
		return pairKey{low: a, high: b}
	}
	return pairKey{low: b, high: a}
}

type fakePairConn struct {
	id             uuid.UUID
	requesterID    uuid.UUID
	recipientID    uuid.UUID
	status         string
	createdAt      time.Time
	acceptedAt     *time.Time
	reqNotifID     uuid.UUID
	reqNotifUnread bool
}

type inMemoryProfileRepo struct {
	mu       sync.Mutex
	users    map[uuid.UUID]string
	conns    map[pairKey]*fakePairConn
	forceErr error
}

func newInMemoryProfileRepo(userIDs ...uuid.UUID) *inMemoryProfileRepo {
	users := make(map[uuid.UUID]string, len(userIDs))
	for i, id := range userIDs {
		users[id] = fmt.Sprintf("Student %d", i+1)
	}
	return &inMemoryProfileRepo{
		users: users,
		conns: make(map[pairKey]*fakePairConn),
	}
}

func (r *inMemoryProfileRepo) countAcceptedLocked(userID uuid.UUID) int64 {
	var cnt int64
	for _, c := range r.conns {
		if c.status == "accepted" && (c.requesterID == userID || c.recipientID == userID) {
			cnt++
		}
	}
	return cnt
}

func (r *inMemoryProfileRepo) countPendingIncomingLocked(userID uuid.UUID) int64 {
	var cnt int64
	for _, c := range r.conns {
		if c.status == "pending" && c.recipientID == userID {
			cnt++
		}
	}
	return cnt
}

func (r *inMemoryProfileRepo) GetFullProfile(ctx context.Context, userID uuid.UUID) (*model.FullStudentProfileResponse, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	name, ok := r.users[userID]
	if !ok {
		return nil, repository.ErrUserNotFound
	}
	avatar := fmt.Sprintf("avatars/%s/pic.png", userID)
	return &model.FullStudentProfileResponse{
		User: model.UserProfileSummary{
			ID:        userID,
			FullName:  &name,
			AvatarKey: &avatar,
		},
		SocialCounts: model.SocialCounts{
			FollowersCount:   r.countAcceptedLocked(userID),
			FollowingCount:   r.countAcceptedLocked(userID),
			ConnectionsCount: r.countAcceptedLocked(userID),
		},
	}, nil
}

func (r *inMemoryProfileRepo) UpsertPartialProfile(ctx context.Context, userID uuid.UUID, req *dto.UpdateProfileRequest) (*model.FullStudentProfileResponse, error) {
	return nil, nil
}
func (r *inMemoryProfileRepo) ListByInstitution(ctx context.Context, institutionID uuid.UUID, departmentID *uuid.UUID, studyLevel *string, limit, offset int) ([]model.FullStudentProfileResponse, error) {
	return nil, nil
}
func (r *inMemoryProfileRepo) Delete(ctx context.Context, userID uuid.UUID) error        { return nil }
func (r *inMemoryProfileRepo) DeleteAccount(ctx context.Context, userID uuid.UUID) error { return nil }
func (r *inMemoryProfileRepo) ToggleFollow(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, int64, error) {
	status, err := r.GetConnectionStatus(ctx, followerID, followingID)
	if err != nil {
		return false, 0, err
	}
	var res *repository.ConnectionMutationResult
	switch status {
	case model.ConnectionStatusConnected:
		res, err = r.RemoveConnection(ctx, followerID, followingID)
	case model.ConnectionStatusPendingSent:
		res, err = r.CancelConnectionRequest(ctx, followerID, followingID)
	case model.ConnectionStatusPendingReceived:
		res, err = r.AcceptConnectionRequest(ctx, followerID, followingID)
	default:
		res, err = r.SendConnectionRequest(ctx, followerID, followingID)
	}
	if err != nil {
		return false, 0, err
	}
	return res.Status == model.ConnectionStatusConnected || res.Status == model.ConnectionStatusPendingSent, res.TargetConnectionsCnt, nil
}
func (r *inMemoryProfileRepo) IsFollowing(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, error) {
	if followerID == uuid.Nil || followingID == uuid.Nil || followerID == followingID {
		return false, nil
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	c, ok := r.conns[makePairKey(followerID, followingID)]
	if !ok {
		return false, nil
	}
	return c.status == "accepted" || (c.status == "pending" && c.requesterID == followerID), nil
}
func (r *inMemoryProfileRepo) GetFollowersCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	return r.GetConnectionsCount(ctx, userID)
}

func (r *inMemoryProfileRepo) GetConnectionStatus(ctx context.Context, viewerID, targetUserID uuid.UUID) (model.ConnectionStatus, error) {
	if viewerID == targetUserID {
		return model.ConnectionStatusNone, nil
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	c, ok := r.conns[makePairKey(viewerID, targetUserID)]
	if !ok {
		return model.ConnectionStatusNone, nil
	}
	if c.status == "accepted" {
		return model.ConnectionStatusConnected, nil
	}
	if c.requesterID == viewerID {
		return model.ConnectionStatusPendingSent, nil
	}
	return model.ConnectionStatusPendingReceived, nil
}

func (r *inMemoryProfileRepo) GetConnectionsCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.countAcceptedLocked(userID), nil
}

func (r *inMemoryProfileRepo) GetPendingConnectionRequestsCount(ctx context.Context, userID uuid.UUID) (int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.countPendingIncomingLocked(userID), nil
}

func (r *inMemoryProfileRepo) SendConnectionRequest(ctx context.Context, requesterID, recipientID uuid.UUID) (*repository.ConnectionMutationResult, error) {
	if requesterID == recipientID {
		return nil, repository.ErrCannotConnectSelf
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.forceErr != nil {
		return nil, r.forceErr
	}
	actorName, ok1 := r.users[requesterID]
	_, ok2 := r.users[recipientID]
	if !ok1 || !ok2 {
		return nil, repository.ErrUserNotFound
	}

	pk := makePairKey(requesterID, recipientID)
	existing, exists := r.conns[pk]
	if !exists {
		connID := uuid.New()
		notifID := uuid.New()
		r.conns[pk] = &fakePairConn{
			id:             connID,
			requesterID:    requesterID,
			recipientID:    recipientID,
			status:         "pending",
			createdAt:      time.Now().UTC(),
			reqNotifID:     notifID,
			reqNotifUnread: true,
		}
		return &repository.ConnectionMutationResult{
			ConnectionID:         connID,
			Status:               model.ConnectionStatusPendingSent,
			TargetUserID:         recipientID,
			TargetConnectionsCnt: r.countAcceptedLocked(recipientID),
			ActorConnectionsCnt:  r.countAcceptedLocked(requesterID),
			CreatedNotification: &notifModel.Notification{
				ID:          notifID,
				UserID:      recipientID,
				ActorID:     &requesterID,
				Type:        notifModel.NotificationTypeConnectionRequest,
				ReferenceID: &connID,
				Title:       "New connection request",
				Body:        fmt.Sprintf("%s wants to connect with you", actorName),
			},
		}, nil
	}

	if existing.status == "accepted" {
		return &repository.ConnectionMutationResult{
			ConnectionID:         existing.id,
			Status:               model.ConnectionStatusConnected,
			TargetUserID:         recipientID,
			TargetConnectionsCnt: r.countAcceptedLocked(recipientID),
			ActorConnectionsCnt:  r.countAcceptedLocked(requesterID),
			Idempotent:           true,
		}, nil
	}
	if existing.requesterID == requesterID {
		return &repository.ConnectionMutationResult{
			ConnectionID:         existing.id,
			Status:               model.ConnectionStatusPendingSent,
			TargetUserID:         recipientID,
			TargetConnectionsCnt: r.countAcceptedLocked(recipientID),
			ActorConnectionsCnt:  r.countAcceptedLocked(requesterID),
			Idempotent:           true,
		}, nil
	}

	// Simultaneous inverse mutual connect -> auto-accept!
	now := time.Now().UTC()
	existing.status = "accepted"
	existing.acceptedAt = &now
	res := &repository.ConnectionMutationResult{
		ConnectionID:         existing.id,
		Status:               model.ConnectionStatusConnected,
		TargetUserID:         recipientID,
		TargetConnectionsCnt: r.countAcceptedLocked(recipientID),
		ActorConnectionsCnt:  r.countAcceptedLocked(requesterID),
		AutoAccepted:         true,
		CreatedNotification: &notifModel.Notification{
			ID:          uuid.New(),
			UserID:      recipientID,
			ActorID:     &requesterID,
			Type:        notifModel.NotificationTypeConnectionAccepted,
			ReferenceID: &existing.id,
			Title:       "Connection accepted",
			Body:        fmt.Sprintf("%s accepted your connection request", actorName),
		},
	}
	if existing.reqNotifUnread {
		existing.reqNotifUnread = false
		syncUser := requesterID
		res.SyncRecipientID = &syncUser
		res.SyncReason = "connection_request_auto_accepted"
	}
	return res, nil
}

func (r *inMemoryProfileRepo) AcceptConnectionRequest(ctx context.Context, recipientID, requesterID uuid.UUID) (*repository.ConnectionMutationResult, error) {
	if recipientID == requesterID {
		return nil, repository.ErrCannotConnectSelf
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.forceErr != nil {
		return nil, r.forceErr
	}
	actorName, ok := r.users[recipientID]
	if !ok {
		return nil, repository.ErrUserNotFound
	}
	existing, exists := r.conns[makePairKey(recipientID, requesterID)]
	if !exists {
		return nil, repository.ErrConnectionRequestNotFound
	}
	if existing.status == "accepted" {
		return &repository.ConnectionMutationResult{
			ConnectionID:         existing.id,
			Status:               model.ConnectionStatusConnected,
			TargetUserID:         requesterID,
			TargetConnectionsCnt: r.countAcceptedLocked(requesterID),
			ActorConnectionsCnt:  r.countAcceptedLocked(recipientID),
			Idempotent:           true,
		}, nil
	}
	if existing.requesterID == recipientID {
		return nil, repository.ErrCannotAcceptOwnRequest
	}
	now := time.Now().UTC()
	existing.status = "accepted"
	existing.acceptedAt = &now
	res := &repository.ConnectionMutationResult{
		ConnectionID:         existing.id,
		Status:               model.ConnectionStatusConnected,
		TargetUserID:         requesterID,
		TargetConnectionsCnt: r.countAcceptedLocked(requesterID),
		ActorConnectionsCnt:  r.countAcceptedLocked(recipientID),
		CreatedNotification: &notifModel.Notification{
			ID:          uuid.New(),
			UserID:      requesterID,
			ActorID:     &recipientID,
			Type:        notifModel.NotificationTypeConnectionAccepted,
			ReferenceID: &existing.id,
			Title:       "Connection accepted",
			Body:        fmt.Sprintf("%s accepted your connection request", actorName),
		},
	}
	if existing.reqNotifUnread {
		existing.reqNotifUnread = false
		syncUser := recipientID
		res.SyncRecipientID = &syncUser
		res.SyncReason = "connection_request_accepted"
	}
	return res, nil
}

func (r *inMemoryProfileRepo) DeclineConnectionRequest(ctx context.Context, recipientID, requesterID uuid.UUID) (*repository.ConnectionMutationResult, error) {
	if recipientID == requesterID {
		return nil, repository.ErrCannotConnectSelf
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	pk := makePairKey(recipientID, requesterID)
	existing, exists := r.conns[pk]
	if !exists {
		return nil, repository.ErrConnectionRequestNotFound
	}
	if existing.status == "accepted" {
		return nil, repository.ErrConnectionAlreadyAccepted
	}
	if existing.requesterID == recipientID {
		return nil, repository.ErrCannotDeclineOwnRequest
	}
	delete(r.conns, pk)
	notifID := existing.reqNotifID
	syncUser := recipientID
	return &repository.ConnectionMutationResult{
		ConnectionID:         existing.id,
		Status:               model.ConnectionStatusNone,
		TargetUserID:         requesterID,
		TargetConnectionsCnt: r.countAcceptedLocked(requesterID),
		ActorConnectionsCnt:  r.countAcceptedLocked(recipientID),
		SyncRecipientID:      &syncUser,
		SyncReason:           "connection_request_declined",
		RemovedNotifID:       &notifID,
	}, nil
}

func (r *inMemoryProfileRepo) CancelConnectionRequest(ctx context.Context, requesterID, recipientID uuid.UUID) (*repository.ConnectionMutationResult, error) {
	if requesterID == recipientID {
		return nil, repository.ErrCannotConnectSelf
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	pk := makePairKey(requesterID, recipientID)
	existing, exists := r.conns[pk]
	if !exists {
		return nil, repository.ErrConnectionRequestNotFound
	}
	if existing.status == "accepted" {
		return nil, repository.ErrConnectionAlreadyAccepted
	}
	if existing.requesterID != requesterID {
		return nil, repository.ErrConnectionRequestNotFound
	}
	delete(r.conns, pk)
	notifID := existing.reqNotifID
	syncUser := recipientID
	return &repository.ConnectionMutationResult{
		ConnectionID:         existing.id,
		Status:               model.ConnectionStatusNone,
		TargetUserID:         recipientID,
		TargetConnectionsCnt: r.countAcceptedLocked(recipientID),
		ActorConnectionsCnt:  r.countAcceptedLocked(requesterID),
		SyncRecipientID:      &syncUser,
		SyncReason:           "connection_request_canceled",
		RemovedNotifID:       &notifID,
	}, nil
}

func (r *inMemoryProfileRepo) RemoveConnection(ctx context.Context, userID, targetUserID uuid.UUID) (*repository.ConnectionMutationResult, error) {
	if userID == targetUserID {
		return nil, repository.ErrCannotConnectSelf
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	pk := makePairKey(userID, targetUserID)
	existing, exists := r.conns[pk]
	if !exists || existing.status != "accepted" {
		return nil, repository.ErrConnectionNotFound
	}
	delete(r.conns, pk)
	return &repository.ConnectionMutationResult{
		ConnectionID:         existing.id,
		Status:               model.ConnectionStatusNone,
		TargetUserID:         targetUserID,
		TargetConnectionsCnt: r.countAcceptedLocked(targetUserID),
		ActorConnectionsCnt:  r.countAcceptedLocked(userID),
	}, nil
}

func (r *inMemoryProfileRepo) ListConnections(ctx context.Context, userID uuid.UUID, limit, offset int) ([]dto.ConnectionUserItem, int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var all []dto.ConnectionUserItem
	for _, c := range r.conns {
		if c.status == "accepted" && (c.requesterID == userID || c.recipientID == userID) {
			peer := c.recipientID
			if peer == userID {
				peer = c.requesterID
			}
			avatar := fmt.Sprintf("avatars/%s/pic.png", peer)
			all = append(all, dto.ConnectionUserItem{
				ConnectionID: c.id,
				UserID:       peer,
				AvatarKey:    &avatar,
				Status:       c.status,
				Direction:    "connected",
				CreatedAt:    c.createdAt,
				AcceptedAt:   c.acceptedAt,
			})
		}
	}
	return all, int64(len(all)), nil
}

func (r *inMemoryProfileRepo) ListConnectionRequests(ctx context.Context, userID uuid.UUID, direction string, limit, offset int) ([]dto.ConnectionUserItem, int64, error) {
	if direction != "incoming" && direction != "outgoing" {
		return nil, 0, repository.ErrInvalidConnectionDirection
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	var all []dto.ConnectionUserItem
	for _, c := range r.conns {
		if c.status != "pending" {
			continue
		}
		if direction == "incoming" && c.recipientID == userID {
			avatar := fmt.Sprintf("avatars/%s/pic.png", c.requesterID)
			all = append(all, dto.ConnectionUserItem{
				ConnectionID: c.id,
				UserID:       c.requesterID,
				AvatarKey:    &avatar,
				Status:       c.status,
				Direction:    "incoming",
				CreatedAt:    c.createdAt,
			})
		} else if direction == "outgoing" && c.requesterID == userID {
			avatar := fmt.Sprintf("avatars/%s/pic.png", c.recipientID)
			all = append(all, dto.ConnectionUserItem{
				ConnectionID: c.id,
				UserID:       c.recipientID,
				AvatarKey:    &avatar,
				Status:       c.status,
				Direction:    "outgoing",
				CreatedAt:    c.createdAt,
			})
		}
	}
	return all, int64(len(all)), nil
}

func TestConnectionService_PostCommitNotificationsAndLifecycle(t *testing.T) {
	ctx := context.Background()
	userA, userB := uuid.New(), uuid.New()
	repo := newInMemoryProfileRepo(userA, userB)
	notifier := &spyConnectionNotifier{}
	r2 := &storage.R2Client{BucketName: "temaricom", MediaBaseURL: "https://cdn.example.com"}
	svc := service.NewProfileServiceWithNotifications(repo, r2, notifier)

	// 1. Repository failure must emit zero notifications
	repo.forceErr = errors.New("db unavailable")
	if _, err := svc.SendConnectionRequest(ctx, userA, userB); err == nil {
		t.Fatal("expected error when repo fails")
	}
	if len(notifier.snapshot()) != 0 {
		t.Fatalf("expected 0 notifications on repo error")
	}
	repo.forceErr = nil

	// 2. Send request A -> B emits NotifyNew to B
	resp, err := svc.SendConnectionRequest(ctx, userA, userB)
	if err != nil {
		t.Fatalf("SendConnectionRequest failed: %v", err)
	}
	if resp.Status != "pending_sent" {
		t.Fatalf("expected pending_sent, got %s", resp.Status)
	}
	calls := notifier.snapshot()
	if len(calls) != 1 || calls[0].kind != "new" || calls[0].userID != userB {
		t.Fatalf("expected 1 new notification to userB, got %+v", calls)
	}

	// Verify profile endpoints show directional statuses & private pending_requests_count
	profileBForA, _ := svc.GetUserProfile(ctx, &userA, userB)
	if profileBForA.ConnectionStatus != model.ConnectionStatusPendingSent || profileBForA.SocialCounts.PendingRequestsCount != 0 {
		t.Fatalf("expected A viewing B to see pending_sent and 0 pending_requests_count leak, got %+v", profileBForA)
	}
	profileAForB, _ := svc.GetUserProfile(ctx, &userB, userA)
	if profileAForB.ConnectionStatus != model.ConnectionStatusPendingReceived {
		t.Fatalf("expected B viewing A to see pending_received, got %s", profileAForB.ConnectionStatus)
	}
	myProfileB, _ := svc.GetMyProfile(ctx, userB)
	if myProfileB.SocialCounts.PendingRequestsCount != 1 {
		t.Fatalf("expected B own profile pending_requests_count=1, got %d", myProfileB.SocialCounts.PendingRequestsCount)
	}

	// 3. Double-tap SendConnectionRequest must be idempotent with NO duplicate notification
	notifier.reset()
	resp, err = svc.SendConnectionRequest(ctx, userA, userB)
	if err != nil || resp.Status != "pending_sent" || len(notifier.snapshot()) != 0 {
		t.Fatalf("expected idempotent double-tap with 0 notifications, got resp=%+v calls=%+v err=%v", resp, notifier.snapshot(), err)
	}

	// 4. Cancel request A -> B emits NotifySync to B with removed notification ID
	resp, err = svc.CancelConnectionRequest(ctx, userA, userB)
	if err != nil || resp.Status != "none" {
		t.Fatalf("CancelConnectionRequest failed: resp=%+v err=%v", resp, err)
	}
	calls = notifier.snapshot()
	if len(calls) != 1 || calls[0].kind != "sync" || calls[0].userID != userB || calls[0].removedID == nil {
		t.Fatalf("expected sync with removed_notification_id to B, got %+v", calls)
	}

	// 5. Re-send then Accept emits NotifySync(B) + NotifyNew(A), both have 1 connection
	_, _ = svc.SendConnectionRequest(ctx, userA, userB)
	notifier.reset()
	resp, err = svc.AcceptConnectionRequest(ctx, userB, userA)
	if err != nil || resp.Status != "connected" || resp.ConnectionsCount != 1 || resp.MyConnectionsCount != 1 {
		t.Fatalf("AcceptConnectionRequest failed: resp=%+v err=%v", resp, err)
	}
	calls = notifier.snapshot()
	if len(calls) != 2 || calls[0].kind != "sync" || calls[0].userID != userB || calls[1].kind != "new" || calls[1].userID != userA {
		t.Fatalf("expected sync(B) + new(A), got %+v", calls)
	}

	// Double-tap Accept must be idempotent with NO duplicate notification
	notifier.reset()
	resp, err = svc.AcceptConnectionRequest(ctx, userB, userA)
	if err != nil || resp.Status != "connected" || len(notifier.snapshot()) != 0 {
		t.Fatalf("expected idempotent double Accept with 0 notifications")
	}

	// Cancel or Decline after acceptance fails with ErrConnectionAlreadyAccepted
	if _, err := svc.CancelConnectionRequest(ctx, userA, userB); !errors.Is(err, repository.ErrConnectionAlreadyAccepted) {
		t.Fatalf("expected ErrConnectionAlreadyAccepted on late cancel, got %v", err)
	}
	if _, err := svc.DeclineConnectionRequest(ctx, userB, userA); !errors.Is(err, repository.ErrConnectionAlreadyAccepted) {
		t.Fatalf("expected ErrConnectionAlreadyAccepted on late decline, got %v", err)
	}

	// ListConnections resolves avatars
	connsA, err := svc.ListConnections(ctx, userA, 1, 20)
	if err != nil || len(connsA.Items) != 1 || connsA.Items[0].AvatarURL == nil {
		t.Fatalf("expected 1 connection with resolved AvatarURL, got %+v err=%v", connsA, err)
	}

	// RemoveConnection drops both counts to 0
	resp, err = svc.RemoveConnection(ctx, userA, userB)
	if err != nil || resp.Status != "none" || resp.ConnectionsCount != 0 || resp.MyConnectionsCount != 0 {
		t.Fatalf("RemoveConnection failed: resp=%+v err=%v", resp, err)
	}
}

func TestConnectionService_ConcurrentMutualConnectAndAcceptCancelRace(t *testing.T) {
	ctx := context.Background()

	// Part 1: Simultaneous A -> B and B -> A converges to single mutual connection with 1 accepted notification.
	userA, userB := uuid.New(), uuid.New()
	repo := newInMemoryProfileRepo(userA, userB)
	notifier := &spyConnectionNotifier{}
	svc := service.NewProfileServiceWithNotifications(repo, nil, notifier)

	start := make(chan struct{})
	var wg sync.WaitGroup
	errs := make(chan error, 2)
	wg.Add(2)
	go func() {
		defer wg.Done()
		<-start
		_, err := svc.SendConnectionRequest(ctx, userA, userB)
		errs <- err
	}()
	go func() {
		defer wg.Done()
		<-start
		_, err := svc.SendConnectionRequest(ctx, userB, userA)
		errs <- err
	}()
	close(start)
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("unexpected error during concurrent mutual connect: %v", err)
		}
	}

	status, _ := svc.GetConnectionStatus(ctx, userA, userB)
	cntA, _ := repo.GetConnectionsCount(ctx, userA)
	cntB, _ := repo.GetConnectionsCount(ctx, userB)
	if status.Status != "connected" || cntA != 1 || cntB != 1 {
		t.Fatalf("expected connected with symmetric count 1, got status=%s cntA=%d cntB=%d", status.Status, cntA, cntB)
	}

	acceptedNotifs := 0
	for _, c := range notifier.snapshot() {
		if c.kind == "new" && c.notif.Type == notifModel.NotificationTypeConnectionAccepted {
			acceptedNotifs++
		}
	}
	if acceptedNotifs != 1 {
		t.Fatalf("expected exactly 1 connection_accepted notification, got %d", acceptedNotifs)
	}

	// Part 2: Concurrent Accept(B, A) vs Cancel(A, B) race across 25 trials.
	for trial := 0; trial < 25; trial++ {
		u1, u2 := uuid.New(), uuid.New()
		r := newInMemoryProfileRepo(u1, u2)
		s := service.NewProfileServiceWithNotifications(r, nil, &spyConnectionNotifier{})
		if _, err := s.SendConnectionRequest(ctx, u1, u2); err != nil {
			t.Fatalf("setup request failed: %v", err)
		}

		raceStart := make(chan struct{})
		var acceptErr, cancelErr error
		var raceWG sync.WaitGroup
		raceWG.Add(2)
		go func() {
			defer raceWG.Done()
			<-raceStart
			_, acceptErr = s.AcceptConnectionRequest(ctx, u2, u1)
		}()
		go func() {
			defer raceWG.Done()
			<-raceStart
			_, cancelErr = s.CancelConnectionRequest(ctx, u1, u2)
		}()
		close(raceStart)
		raceWG.Wait()

		st, _ := s.GetConnectionStatus(ctx, u1, u2)
		c1, _ := r.GetConnectionsCount(ctx, u1)
		c2, _ := r.GetConnectionsCount(ctx, u2)

		switch {
		case acceptErr == nil:
			if !errors.Is(cancelErr, repository.ErrConnectionAlreadyAccepted) {
				t.Fatalf("trial %d: accept won so cancel must fail ErrConnectionAlreadyAccepted, got %v", trial, cancelErr)
			}
			if st.Status != "connected" || c1 != 1 || c2 != 1 {
				t.Fatalf("trial %d: invalid state after accept won: st=%s c1=%d c2=%d", trial, st.Status, c1, c2)
			}
		case cancelErr == nil:
			if !errors.Is(acceptErr, repository.ErrConnectionRequestNotFound) {
				t.Fatalf("trial %d: cancel won so accept must fail ErrConnectionRequestNotFound, got %v", trial, acceptErr)
			}
			if st.Status != "none" || c1 != 0 || c2 != 0 {
				t.Fatalf("trial %d: invalid state after cancel won: st=%s c1=%d c2=%d", trial, st.Status, c1, c2)
			}
		default:
			t.Fatalf("trial %d: both accept and cancel failed: accept=%v cancel=%v", trial, acceptErr, cancelErr)
		}
	}
}

func TestLegacyFollowCompatibility_DerivedFromConnections(t *testing.T) {
	ctx := context.Background()
	userA, userB := uuid.New(), uuid.New()
	repo := newInMemoryProfileRepo(userA, userB)
	notifier := &spyConnectionNotifier{}
	svc := service.NewProfileServiceWithNotifications(repo, nil, notifier)

	// 1. ToggleFollow from none sends a connection request -> following=true, count=0
	following, cnt, err := svc.ToggleFollow(ctx, userA, userB)
	if err != nil || !following || cnt != 0 {
		t.Fatalf("expected following=true cnt=0 on initial ToggleFollow, got following=%v cnt=%d err=%v", following, cnt, err)
	}
	if ok, _ := svc.IsFollowing(ctx, userA, userB); !ok {
		t.Fatalf("expected IsFollowing(A, B) to be true while request pending_sent")
	}
	if ok, _ := svc.IsFollowing(ctx, userB, userA); ok {
		t.Fatalf("expected IsFollowing(B, A) to be false while request is only pending_received")
	}

	// 2. Reciprocal ToggleFollow from userB accepts the connection -> both connected, count=1
	following, cnt, err = svc.ToggleFollow(ctx, userB, userA)
	if err != nil || !following || cnt != 1 {
		t.Fatalf("expected following=true cnt=1 on reciprocal ToggleFollow, got following=%v cnt=%d err=%v", following, cnt, err)
	}
	profileB, err := svc.GetUserProfile(ctx, &userA, userB)
	if err != nil {
		t.Fatalf("GetUserProfile failed: %v", err)
	}
	if !profileB.IsFollowing || profileB.SocialCounts.FollowersCount != 1 || profileB.SocialCounts.FollowingCount != 1 || profileB.SocialCounts.ConnectionsCount != 1 {
		t.Fatalf("expected legacy profile fields derived from connections=1, got %+v", profileB)
	}

	// 3. ToggleFollow while connected removes the connection -> following=false, count=0
	following, cnt, err = svc.ToggleFollow(ctx, userA, userB)
	if err != nil || following || cnt != 0 {
		t.Fatalf("expected following=false cnt=0 after unfollow/remove, got following=%v cnt=%d err=%v", following, cnt, err)
	}
	if ok, _ := svc.IsFollowing(ctx, userA, userB); ok {
		t.Fatalf("expected IsFollowing(A, B) to be false after removal")
	}

	// 4. ToggleFollow when pending_sent cancels the request -> following=false
	if _, _, err := svc.ToggleFollow(ctx, userA, userB); err != nil {
		t.Fatalf("setup request failed: %v", err)
	}
	following, cnt, err = svc.ToggleFollow(ctx, userA, userB)
	if err != nil || following || cnt != 0 {
		t.Fatalf("expected following=false cnt=0 after canceling pending request, got following=%v cnt=%d err=%v", following, cnt, err)
	}
	if st, _ := svc.GetConnectionStatus(ctx, userA, userB); st.Status != "none" {
		t.Fatalf("expected connection status none after cancel, got %s", st.Status)
	}
}
