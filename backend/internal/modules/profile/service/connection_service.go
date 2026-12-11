package service

import (
	"context"

	"TemariCom/internal/modules/profile/dto"
	"TemariCom/internal/modules/profile/model"
	"TemariCom/internal/modules/profile/repository"

	"github.com/google/uuid"
)

func (s *profileService) GetConnectionStatus(
	ctx context.Context,
	viewerID, targetUserID uuid.UUID,
) (*dto.ConnectionStatusResponse, error) {
	status, err := s.repo.GetConnectionStatus(ctx, viewerID, targetUserID)
	if err != nil {
		return nil, err
	}
	count, err := s.repo.GetConnectionsCount(ctx, targetUserID)
	if err != nil {
		return nil, err
	}
	return &dto.ConnectionStatusResponse{
		TargetUserID:     targetUserID,
		Status:           string(status),
		ConnectionsCount: count,
		IsConnected:      status == model.ConnectionStatusConnected,
	}, nil
}

func (s *profileService) SendConnectionRequest(
	ctx context.Context,
	requesterID, recipientID uuid.UUID,
) (*dto.ConnectionActionResponse, error) {
	res, err := s.repo.SendConnectionRequest(ctx, requesterID, recipientID)
	if err != nil {
		return nil, err
	}
	return s.finishConnectionMutation(res), nil
}

func (s *profileService) AcceptConnectionRequest(
	ctx context.Context,
	recipientID, requesterID uuid.UUID,
) (*dto.ConnectionActionResponse, error) {
	res, err := s.repo.AcceptConnectionRequest(ctx, recipientID, requesterID)
	if err != nil {
		return nil, err
	}
	return s.finishConnectionMutation(res), nil
}

func (s *profileService) DeclineConnectionRequest(
	ctx context.Context,
	recipientID, requesterID uuid.UUID,
) (*dto.ConnectionActionResponse, error) {
	res, err := s.repo.DeclineConnectionRequest(ctx, recipientID, requesterID)
	if err != nil {
		return nil, err
	}
	return s.finishConnectionMutation(res), nil
}

func (s *profileService) CancelConnectionRequest(
	ctx context.Context,
	requesterID, recipientID uuid.UUID,
) (*dto.ConnectionActionResponse, error) {
	res, err := s.repo.CancelConnectionRequest(ctx, requesterID, recipientID)
	if err != nil {
		return nil, err
	}
	return s.finishConnectionMutation(res), nil
}

func (s *profileService) RemoveConnection(
	ctx context.Context,
	userID, targetUserID uuid.UUID,
) (*dto.ConnectionActionResponse, error) {
	res, err := s.repo.RemoveConnection(ctx, userID, targetUserID)
	if err != nil {
		return nil, err
	}
	return s.finishConnectionMutation(res), nil
}

func (s *profileService) ListConnections(
	ctx context.Context,
	userID uuid.UUID,
	page, limit int,
) (*dto.ConnectionsListResponse, error) {
	page, limit, offset := normalizeConnectionPagination(page, limit)
	items, totalCount, err := s.repo.ListConnections(ctx, userID, limit, offset)
	if err != nil {
		return nil, err
	}
	s.resolveConnectionItemAvatars(items)
	return &dto.ConnectionsListResponse{
		Items:      items,
		TotalCount: totalCount,
		Page:       page,
		Limit:      limit,
		HasMore:    int64(offset+len(items)) < totalCount,
	}, nil
}

func (s *profileService) ListConnectionRequests(
	ctx context.Context,
	userID uuid.UUID,
	direction string,
	page, limit int,
) (*dto.ConnectionsListResponse, error) {
	page, limit, offset := normalizeConnectionPagination(page, limit)
	items, totalCount, err := s.repo.ListConnectionRequests(ctx, userID, direction, limit, offset)
	if err != nil {
		return nil, err
	}
	s.resolveConnectionItemAvatars(items)
	return &dto.ConnectionsListResponse{
		Items:      items,
		TotalCount: totalCount,
		Page:       page,
		Limit:      limit,
		HasMore:    int64(offset+len(items)) < totalCount,
	}, nil
}

func (s *profileService) finishConnectionMutation(res *repository.ConnectionMutationResult) *dto.ConnectionActionResponse {
	if s.notifier != nil {
		// Repository commits transactions before returning, so WS dispatches never race uncommitted reads.
		if res.SyncRecipientID != nil && *res.SyncRecipientID != uuid.Nil {
			s.notifier.NotifySync(*res.SyncRecipientID, res.SyncReason, res.RemovedNotifID)
		}
		if res.CreatedNotification != nil {
			s.notifier.NotifyNew(res.CreatedNotification.UserID, res.CreatedNotification)
		}
	}

	var connIDStr *string
	if res.ConnectionID != uuid.Nil && res.Status != model.ConnectionStatusNone {
		id := res.ConnectionID.String()
		connIDStr = &id
	}
	return &dto.ConnectionActionResponse{
		TargetUserID:       res.TargetUserID,
		Status:             string(res.Status),
		ConnectionID:       connIDStr,
		ConnectionsCount:   res.TargetConnectionsCnt,
		MyConnectionsCount: res.ActorConnectionsCnt,
	}
}

func (s *profileService) resolveConnectionItemAvatars(items []dto.ConnectionUserItem) {
	if s.storage == nil {
		return
	}
	for i := range items {
		if items[i].AvatarKey != nil && *items[i].AvatarKey != "" {
			resolved := s.storage.AvatarURL(*items[i].AvatarKey)
			items[i].AvatarURL = &resolved
		}
	}
}

func normalizeConnectionPagination(page, limit int) (int, int, int) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 50 {
		limit = 20
	}
	return page, limit, (page - 1) * limit
}
