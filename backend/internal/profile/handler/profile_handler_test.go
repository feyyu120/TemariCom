package handler_test

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	authDTO "TemariCom/internal/auth/dto"
	authModel "TemariCom/internal/auth/model"
	"TemariCom/internal/profile/dto"
	"TemariCom/internal/profile/handler"
	"TemariCom/internal/profile/model"
	"TemariCom/internal/profile/repository"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

type stubProfileAuthService struct {
	user *authDTO.UserResponse
}

func (s *stubProfileAuthService) ContinueWithGoogle(ctx context.Context, req authDTO.GoogleAuthRequest, ip, userAgent string) (*authDTO.AuthSessionResponse, error) {
	return nil, nil
}

func (s *stubProfileAuthService) ValidateSession(ctx context.Context, sessionToken string) (*authDTO.UserResponse, error) {
	if sessionToken != "valid-token" || s.user == nil {
		return nil, errors.New("unauthorized")
	}
	return s.user, nil
}

func (s *stubProfileAuthService) Logout(ctx context.Context, sessionToken string) error {
	return nil
}

func (s *stubProfileAuthService) GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]authModel.Session, error) {
	return nil, nil
}

type stubProfileService struct {
	getUserFn  func(ctx context.Context, viewerID *uuid.UUID, targetID uuid.UUID) (*model.FullStudentProfileResponse, error)
	sendFn     func(ctx context.Context, requesterID, recipientID uuid.UUID) (*dto.ConnectionActionResponse, error)
	acceptFn   func(ctx context.Context, recipientID, requesterID uuid.UUID) (*dto.ConnectionActionResponse, error)
	declineFn  func(ctx context.Context, recipientID, requesterID uuid.UUID) (*dto.ConnectionActionResponse, error)
	cancelFn   func(ctx context.Context, requesterID, recipientID uuid.UUID) (*dto.ConnectionActionResponse, error)
	removeFn   func(ctx context.Context, userID, targetID uuid.UUID) (*dto.ConnectionActionResponse, error)
	statusFn   func(ctx context.Context, viewerID, targetID uuid.UUID) (*dto.ConnectionStatusResponse, error)
	listConnFn func(ctx context.Context, userID uuid.UUID, page, limit int) (*dto.ConnectionsListResponse, error)
	listReqFn  func(ctx context.Context, userID uuid.UUID, direction string, page, limit int) (*dto.ConnectionsListResponse, error)
	followFn   func(ctx context.Context, followerID, followingID uuid.UUID) (bool, int64, error)
}

func (s *stubProfileService) GetMyProfile(ctx context.Context, userID uuid.UUID) (*model.FullStudentProfileResponse, error) {
	return &model.FullStudentProfileResponse{}, nil
}
func (s *stubProfileService) GetUserProfile(ctx context.Context, viewerID *uuid.UUID, targetUserID uuid.UUID) (*model.FullStudentProfileResponse, error) {
	return s.getUserFn(ctx, viewerID, targetUserID)
}
func (s *stubProfileService) UpdateProfile(ctx context.Context, userID uuid.UUID, req dto.UpdateProfileRequest) (*model.FullStudentProfileResponse, error) {
	return nil, nil
}
func (s *stubProfileService) ListCampusStudents(ctx context.Context, institutionID uuid.UUID, departmentID *uuid.UUID, studyLevel *string, page, limit int) ([]model.FullStudentProfileResponse, error) {
	return nil, nil
}
func (s *stubProfileService) DeleteAccount(ctx context.Context, userID uuid.UUID) error { return nil }
func (s *stubProfileService) GenerateAvatarUploadURL(ctx context.Context, userID uuid.UUID, extension, contentType string) (*dto.PresignAvatarResponse, error) {
	return nil, nil
}
func (s *stubProfileService) UploadAvatar(ctx context.Context, userID uuid.UUID, extension, contentType string, reader io.Reader, size int64) (*dto.PresignAvatarResponse, error) {
	return nil, nil
}
func (s *stubProfileService) ToggleFollow(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, int64, error) {
	return s.followFn(ctx, followerID, followingID)
}
func (s *stubProfileService) IsFollowing(ctx context.Context, followerID uuid.UUID, followingID uuid.UUID) (bool, error) {
	return false, nil
}
func (s *stubProfileService) GetConnectionStatus(ctx context.Context, viewerID, targetUserID uuid.UUID) (*dto.ConnectionStatusResponse, error) {
	return s.statusFn(ctx, viewerID, targetUserID)
}
func (s *stubProfileService) SendConnectionRequest(ctx context.Context, requesterID, recipientID uuid.UUID) (*dto.ConnectionActionResponse, error) {
	return s.sendFn(ctx, requesterID, recipientID)
}
func (s *stubProfileService) AcceptConnectionRequest(ctx context.Context, recipientID, requesterID uuid.UUID) (*dto.ConnectionActionResponse, error) {
	return s.acceptFn(ctx, recipientID, requesterID)
}
func (s *stubProfileService) DeclineConnectionRequest(ctx context.Context, recipientID, requesterID uuid.UUID) (*dto.ConnectionActionResponse, error) {
	return s.declineFn(ctx, recipientID, requesterID)
}
func (s *stubProfileService) CancelConnectionRequest(ctx context.Context, requesterID, recipientID uuid.UUID) (*dto.ConnectionActionResponse, error) {
	return s.cancelFn(ctx, requesterID, recipientID)
}
func (s *stubProfileService) RemoveConnection(ctx context.Context, userID, targetUserID uuid.UUID) (*dto.ConnectionActionResponse, error) {
	return s.removeFn(ctx, userID, targetUserID)
}
func (s *stubProfileService) ListConnections(ctx context.Context, userID uuid.UUID, page, limit int) (*dto.ConnectionsListResponse, error) {
	return s.listConnFn(ctx, userID, page, limit)
}
func (s *stubProfileService) ListConnectionRequests(ctx context.Context, userID uuid.UUID, direction string, page, limit int) (*dto.ConnectionsListResponse, error) {
	return s.listReqFn(ctx, userID, direction, page, limit)
}

func setupProfileConnectionTestApp(callerID uuid.UUID, svc *stubProfileService) *fiber.App {
	app := fiber.New()
	api := app.Group("/api/v1")
	h := handler.NewProfileHandler(svc, &stubProfileAuthService{
		user: &authDTO.UserResponse{ID: callerID},
	})
	group := api.Group("/profile")

	// Mirror exact registration order from profile/routes.go
	group.Get("/me", h.GetMyProfile)
	group.Get("/connections", h.ListConnections)
	group.Get("/connections/requests", h.ListConnectionRequests)
	group.Post("/connections/request/:id", h.SendConnectionRequest)
	group.Post("/connections/accept/:id", h.AcceptConnectionRequest)
	group.Post("/connections/decline/:id", h.DeclineConnectionRequest)
	group.Delete("/connections/request/:id", h.CancelConnectionRequest)
	group.Delete("/connections/:id", h.RemoveConnection)
	group.Get("/:id", h.GetUserProfile)
	group.Get("/:id/connection-status", h.GetConnectionStatus)
	group.Post("/:id/follow", h.ToggleFollow)
	group.Get("/:id/follow-status", h.GetFollowStatus)
	return app
}

func TestProfileConnectionRoutesAndStatusCodes(t *testing.T) {
	callerID := uuid.New()
	targetID := uuid.New()
	getUserProfileCalled := false

	svc := &stubProfileService{
		getUserFn: func(ctx context.Context, viewerID *uuid.UUID, tid uuid.UUID) (*model.FullStudentProfileResponse, error) {
			getUserProfileCalled = true
			return &model.FullStudentProfileResponse{}, nil
		},
		listConnFn: func(ctx context.Context, uid uuid.UUID, page, limit int) (*dto.ConnectionsListResponse, error) {
			return &dto.ConnectionsListResponse{
				Items:      []dto.ConnectionUserItem{{UserID: targetID, Status: "accepted", Direction: "connected"}},
				TotalCount: 1,
				Page:       page,
				Limit:      limit,
			}, nil
		},
		listReqFn: func(ctx context.Context, uid uuid.UUID, direction string, page, limit int) (*dto.ConnectionsListResponse, error) {
			if direction != "incoming" && direction != "outgoing" {
				return nil, repository.ErrInvalidConnectionDirection
			}
			return &dto.ConnectionsListResponse{Items: []dto.ConnectionUserItem{}, Page: page, Limit: limit}, nil
		},
		sendFn: func(ctx context.Context, requesterID, recipientID uuid.UUID) (*dto.ConnectionActionResponse, error) {
			if requesterID == recipientID {
				return nil, repository.ErrCannotConnectSelf
			}
			return &dto.ConnectionActionResponse{TargetUserID: recipientID, Status: "pending_sent"}, nil
		},
		acceptFn: func(ctx context.Context, recipientID, requesterID uuid.UUID) (*dto.ConnectionActionResponse, error) {
			return nil, repository.ErrCannotAcceptOwnRequest
		},
		declineFn: func(ctx context.Context, recipientID, requesterID uuid.UUID) (*dto.ConnectionActionResponse, error) {
			return nil, repository.ErrConnectionRequestNotFound
		},
		cancelFn: func(ctx context.Context, requesterID, recipientID uuid.UUID) (*dto.ConnectionActionResponse, error) {
			return nil, repository.ErrConnectionAlreadyAccepted
		},
		removeFn: func(ctx context.Context, userID, tid uuid.UUID) (*dto.ConnectionActionResponse, error) {
			return &dto.ConnectionActionResponse{TargetUserID: tid, Status: "none"}, nil
		},
		statusFn: func(ctx context.Context, viewerID, tid uuid.UUID) (*dto.ConnectionStatusResponse, error) {
			return &dto.ConnectionStatusResponse{TargetUserID: tid, Status: "connected", ConnectionsCount: 4, IsConnected: true}, nil
		},
		followFn: func(ctx context.Context, followerID, followingID uuid.UUID) (bool, int64, error) {
			return true, 3, nil
		},
	}

	app := setupProfileConnectionTestApp(callerID, svc)

	// 1. Static /connections MUST NOT be shadowed by /:id
	req := httptest.NewRequest(http.MethodGet, "/api/v1/profile/connections", nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, err := app.Test(req)
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on /connections, got status=%d err=%v", resp.StatusCode, err)
	}
	if getUserProfileCalled {
		t.Fatal("GET /profile/connections was wrongly routed to /:id")
	}

	// 2. /connections/requests validates direction and routes properly
	req = httptest.NewRequest(http.MethodGet, "/api/v1/profile/connections/requests?direction=weird", nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 on invalid direction, got %d", resp.StatusCode)
	}

	// 3. Self connect returns 400
	req = httptest.NewRequest(http.MethodPost, "/api/v1/profile/connections/request/"+callerID.String(), nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 on self connect, got %d", resp.StatusCode)
	}

	// 4. Valid connect returns 200 with pending_sent
	req = httptest.NewRequest(http.MethodPost, "/api/v1/profile/connections/request/"+targetID.String(), nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on valid connect, got %d", resp.StatusCode)
	}
	var actionResp dto.ConnectionActionResponse
	_ = json.NewDecoder(resp.Body).Decode(&actionResp)
	if actionResp.Status != "pending_sent" {
		t.Fatalf("expected pending_sent, got %s", actionResp.Status)
	}

	// 5. Accept own request -> 403
	req = httptest.NewRequest(http.MethodPost, "/api/v1/profile/connections/accept/"+targetID.String(), nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 on accept own request, got %d", resp.StatusCode)
	}

	// 6. Missing request on decline -> 404
	req = httptest.NewRequest(http.MethodPost, "/api/v1/profile/connections/decline/"+targetID.String(), nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 on missing decline, got %d", resp.StatusCode)
	}

	// 7. Cancel already accepted -> 409 Conflict
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/profile/connections/request/"+targetID.String(), nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 on cancel after accept, got %d", resp.StatusCode)
	}

	// 8. Remove connection -> 200
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/profile/connections/"+targetID.String(), nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on remove connection, got %d", resp.StatusCode)
	}

	// 9. GET /:id/connection-status -> 200
	req = httptest.NewRequest(http.MethodGet, "/api/v1/profile/"+targetID.String()+"/connection-status", nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on connection-status, got %d", resp.StatusCode)
	}

	// 10. Legacy POST /:id/follow remains functional for existing clients
	req = httptest.NewRequest(http.MethodPost, "/api/v1/profile/"+targetID.String()+"/follow", nil)
	req.Header.Set("Authorization", "Bearer valid-token")
	resp, _ = app.Test(req)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected legacy follow endpoint 200, got %d", resp.StatusCode)
	}
}
