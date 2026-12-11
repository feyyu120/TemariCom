package service

import (
	"context"
	"errors"
	"fmt"
	"io"

	notifModel "TemariCom/internal/modules/notification/model"
	"TemariCom/internal/modules/profile/dto"
	"TemariCom/internal/modules/profile/model"
	"TemariCom/internal/modules/profile/repository"
	"TemariCom/internal/platform/storage"

	"github.com/google/uuid"
)

var (
	ErrInvalidInput = errors.New("invalid profile input")
)

// ConnectionNotifier emits post-commit WebSocket notification events.
type ConnectionNotifier interface {
	NotifyNew(userID uuid.UUID, notif *notifModel.Notification)
	NotifySync(userID uuid.UUID, reason string, removedNotificationID *uuid.UUID)
}

type ProfileService interface {
	GetMyProfile(ctx context.Context, userID uuid.UUID) (*model.FullStudentProfileResponse, error)
	GetUserProfile(ctx context.Context, viewerID *uuid.UUID, targetUserID uuid.UUID) (*model.FullStudentProfileResponse, error)
	UpdateProfile(ctx context.Context, userID uuid.UUID, req dto.UpdateProfileRequest) (*model.FullStudentProfileResponse, error)
	ListCampusStudents(ctx context.Context, institutionID uuid.UUID, departmentID *uuid.UUID, studyLevel *string, page, limit int) ([]model.FullStudentProfileResponse, error)
	DeleteAccount(ctx context.Context, userID uuid.UUID) error
	GenerateAvatarUploadURL(ctx context.Context, userID uuid.UUID, extension, contentType string) (*dto.PresignAvatarResponse, error)
	UploadAvatar(ctx context.Context, userID uuid.UUID, extension, contentType string, reader io.Reader, size int64) (*dto.PresignAvatarResponse, error)
	ToggleFollow(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, int64, error)
	IsFollowing(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, error)
	GetConnectionStatus(ctx context.Context, viewerID, targetUserID uuid.UUID) (*dto.ConnectionStatusResponse, error)
	SendConnectionRequest(ctx context.Context, requesterID, recipientID uuid.UUID) (*dto.ConnectionActionResponse, error)
	AcceptConnectionRequest(ctx context.Context, recipientID, requesterID uuid.UUID) (*dto.ConnectionActionResponse, error)
	DeclineConnectionRequest(ctx context.Context, recipientID, requesterID uuid.UUID) (*dto.ConnectionActionResponse, error)
	CancelConnectionRequest(ctx context.Context, requesterID, recipientID uuid.UUID) (*dto.ConnectionActionResponse, error)
	RemoveConnection(ctx context.Context, userID, targetUserID uuid.UUID) (*dto.ConnectionActionResponse, error)
	ListConnections(ctx context.Context, userID uuid.UUID, page, limit int) (*dto.ConnectionsListResponse, error)
	ListConnectionRequests(ctx context.Context, userID uuid.UUID, direction string, page, limit int) (*dto.ConnectionsListResponse, error)
}

type profileService struct {
	repo     repository.StudentProfileRepository
	storage  *storage.R2Client
	notifier ConnectionNotifier
}

func NewProfileService(repo repository.StudentProfileRepository, r2Storage *storage.R2Client) ProfileService {
	return NewProfileServiceWithNotifications(repo, r2Storage, nil)
}

func NewProfileServiceWithNotifications(
	repo repository.StudentProfileRepository,
	r2Storage *storage.R2Client,
	notifier ConnectionNotifier,
) ProfileService {
	return &profileService{
		repo:     repo,
		storage:  r2Storage,
		notifier: notifier,
	}
}

func (s *profileService) resolveAvatarURL(res *model.FullStudentProfileResponse) {
	if res == nil || s.storage == nil {
		return
	}
	if res.User.AvatarKey != nil && *res.User.AvatarKey != "" {
		resolved := s.storage.AvatarURL(*res.User.AvatarKey)
		res.User.AvatarKey = &resolved
		res.User.AvatarURL = &resolved
	}
}

func (s *profileService) GetMyProfile(ctx context.Context, userID uuid.UUID) (*model.FullStudentProfileResponse, error) {
	res, err := s.repo.GetFullProfile(ctx, userID)
	if err != nil {
		return nil, err
	}
	res.IsOwnProfile = true
	res.ConnectionStatus = model.ConnectionStatusNone
	if pending, pErr := s.repo.GetPendingConnectionRequestsCount(ctx, userID); pErr == nil {
		res.SocialCounts.PendingRequestsCount = pending
	}
	s.resolveAvatarURL(res)
	return res, nil
}

func (s *profileService) GetUserProfile(ctx context.Context, viewerID *uuid.UUID, targetUserID uuid.UUID) (*model.FullStudentProfileResponse, error) {
	res, err := s.repo.GetFullProfile(ctx, targetUserID)
	if err != nil {
		return nil, err
	}
	res.ConnectionStatus = model.ConnectionStatusNone
	if viewerID != nil && *viewerID == targetUserID {
		res.IsOwnProfile = true
		if pending, pErr := s.repo.GetPendingConnectionRequestsCount(ctx, targetUserID); pErr == nil {
			res.SocialCounts.PendingRequestsCount = pending
		}
	} else if viewerID != nil {
		if status, cErr := s.repo.GetConnectionStatus(ctx, *viewerID, targetUserID); cErr == nil {
			res.ConnectionStatus = status
		}
		if following, fErr := s.repo.IsFollowing(ctx, *viewerID, targetUserID); fErr == nil {
			res.IsFollowing = following
		}
	}
	s.resolveAvatarURL(res)
	return res, nil
}

func (s *profileService) UpdateProfile(ctx context.Context, userID uuid.UUID, req dto.UpdateProfileRequest) (*model.FullStudentProfileResponse, error) {
	// Support both avatar_key and avatar_url
	if req.AvatarKey == nil && req.AvatarURL != nil {
		req.AvatarKey = req.AvatarURL
	}

	// Normalize avatar_key to storage key before persisting in PostgreSQL
	if req.AvatarKey != nil && *req.AvatarKey != "" && s.storage != nil {
		key := s.storage.ExtractKey(*req.AvatarKey)
		req.AvatarKey = &key
	}

	res, err := s.repo.UpsertPartialProfile(ctx, userID, &req)
	if err != nil {
		return nil, err
	}
	res.IsOwnProfile = true
	s.resolveAvatarURL(res)
	return res, nil
}

func (s *profileService) ListCampusStudents(
	ctx context.Context,
	institutionID uuid.UUID,
	departmentID *uuid.UUID,
	studyLevel *string,
	page, limit int,
) ([]model.FullStudentProfileResponse, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 50 {
		limit = 20
	}
	offset := (page - 1) * limit

	list, err := s.repo.ListByInstitution(ctx, institutionID, departmentID, studyLevel, limit, offset)
	if err != nil {
		return nil, err
	}
	for i := range list {
		s.resolveAvatarURL(&list[i])
	}
	return list, nil
}

func (s *profileService) DeleteAccount(ctx context.Context, userID uuid.UUID) error {
	return s.repo.DeleteAccount(ctx, userID)
}

func (s *profileService) GenerateAvatarUploadURL(
	ctx context.Context,
	userID uuid.UUID,
	extension, contentType string,
) (*dto.PresignAvatarResponse, error) {
	if s.storage == nil {
		return nil, errors.New("cloud storage is not configured")
	}

	key := s.storage.GenerateAvatarKey(userID.String(), extension)
	uploadURL, err := s.storage.GenerateAvatarUploadURL(ctx, key, contentType)
	if err != nil {
		return nil, err
	}

	publicURL := s.storage.AvatarURL(key)

	return &dto.PresignAvatarResponse{
		UploadURL: uploadURL,
		Key:       key,
		PublicURL: publicURL,
	}, nil
}

func (s *profileService) UploadAvatar(
	ctx context.Context,
	userID uuid.UUID,
	extension, contentType string,
	reader io.Reader,
	size int64,
) (*dto.PresignAvatarResponse, error) {
	if s.storage == nil {
		return nil, errors.New("cloud storage is not configured")
	}

	key := s.storage.GenerateAvatarKey(userID.String(), extension)
	if err := s.storage.UploadObject(ctx, key, contentType, reader, size); err != nil {
		return nil, fmt.Errorf("failed to upload avatar to storage: %w", err)
	}

	publicURL := s.storage.AvatarURL(key)

	// Persist the avatar key in PostgreSQL immediately
	cleanKey := key
	_, _ = s.repo.UpsertPartialProfile(ctx, userID, &dto.UpdateProfileRequest{
		AvatarKey: &cleanKey,
	})

	return &dto.PresignAvatarResponse{
		Key:       key,
		PublicURL: publicURL,
	}, nil
}

func (s *profileService) ToggleFollow(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, int64, error) {
	if followerID == followingID {
		return false, 0, errors.New("cannot follow yourself")
	}

	status, err := s.repo.GetConnectionStatus(ctx, followerID, followingID)
	if err != nil {
		return false, 0, err
	}

	var res *repository.ConnectionMutationResult
	switch status {
	case model.ConnectionStatusConnected:
		res, err = s.repo.RemoveConnection(ctx, followerID, followingID)
	case model.ConnectionStatusPendingSent:
		res, err = s.repo.CancelConnectionRequest(ctx, followerID, followingID)
	case model.ConnectionStatusPendingReceived:
		res, err = s.repo.AcceptConnectionRequest(ctx, followerID, followingID)
	default:
		res, err = s.repo.SendConnectionRequest(ctx, followerID, followingID)
	}
	if err != nil {
		return false, 0, err
	}

	_ = s.finishConnectionMutation(res)
	following := res.Status == model.ConnectionStatusConnected || res.Status == model.ConnectionStatusPendingSent
	return following, res.TargetConnectionsCnt, nil
}

func (s *profileService) IsFollowing(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, error) {
	return s.repo.IsFollowing(ctx, followerID, followingID)
}
