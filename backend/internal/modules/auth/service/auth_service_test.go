package service_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"io"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"sync"
	"testing"
	"time"

	"TemariCom/internal/modules/auth/dto"
	"TemariCom/internal/modules/auth/model"
	"TemariCom/internal/modules/auth/repository"
	"TemariCom/internal/modules/auth/service"
	"TemariCom/internal/platform/utils"

	"github.com/google/uuid"
)

type mockUserRepo struct {
	mu                       sync.Mutex
	usersByID                map[uuid.UUID]*model.User
	usersByGoogle            map[string]*model.User
	usersByEmail             map[string]*model.User
	rolesByUser              map[uuid.UUID][]string
	createRaceErr            error
	createRaceUser           *model.User
	linkErr                  error
	setAvatarShouldSucceed   bool
	setAvatarCallCount       int
	updateLastLoginCallCount int
}

func newMockUserRepo() *mockUserRepo {
	return &mockUserRepo{
		usersByID:              make(map[uuid.UUID]*model.User),
		usersByGoogle:          make(map[string]*model.User),
		usersByEmail:           make(map[string]*model.User),
		rolesByUser:            make(map[uuid.UUID][]string),
		setAvatarShouldSucceed: true,
	}
}

func (m *mockUserRepo) seed(u *model.User, roles ...string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	clone := *u
	m.usersByID[u.ID] = &clone
	if u.GoogleID != nil && *u.GoogleID != "" {
		m.usersByGoogle[*u.GoogleID] = &clone
	}
	if u.Email != nil && *u.Email != "" {
		m.usersByEmail[strings.ToLower(*u.Email)] = &clone
	}
	if len(roles) > 0 {
		m.rolesByUser[u.ID] = roles
	}
}

func (m *mockUserRepo) CreateWithRole(ctx context.Context, user *model.User, roleName string) (*model.User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.createRaceErr != nil {
		err := m.createRaceErr
		m.createRaceErr = nil
		if m.createRaceUser != nil {
			clone := *m.createRaceUser
			m.usersByID[clone.ID] = &clone
			if clone.GoogleID != nil {
				m.usersByGoogle[*clone.GoogleID] = &clone
			}
			if clone.Email != nil {
				m.usersByEmail[strings.ToLower(*clone.Email)] = &clone
			}
		}
		return nil, err
	}
	now := time.Now()
	created := *user
	if created.ID == uuid.Nil {
		created.ID = uuid.New()
	}
	created.CreatedAt = now
	created.UpdatedAt = now
	m.usersByID[created.ID] = &created
	if created.GoogleID != nil {
		m.usersByGoogle[*created.GoogleID] = &created
	}
	if created.Email != nil {
		m.usersByEmail[strings.ToLower(*created.Email)] = &created
	}
	m.rolesByUser[created.ID] = []string{roleName}
	out := created
	return &out, nil
}

func (m *mockUserRepo) GetByID(ctx context.Context, id uuid.UUID) (*model.User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByID[id]
	if !ok {
		return nil, repository.ErrUserNotFound
	}
	out := *u
	return &out, nil
}

func (m *mockUserRepo) GetByEmail(ctx context.Context, email string) (*model.User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByEmail[strings.ToLower(strings.TrimSpace(email))]
	if !ok {
		return nil, repository.ErrUserNotFound
	}
	out := *u
	return &out, nil
}

func (m *mockUserRepo) GetByGoogleID(ctx context.Context, googleID string) (*model.User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByGoogle[strings.TrimSpace(googleID)]
	if !ok {
		return nil, repository.ErrUserNotFound
	}
	out := *u
	return &out, nil
}

func (m *mockUserRepo) GetUserRoles(ctx context.Context, userID uuid.UUID) ([]string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	roles := m.rolesByUser[userID]
	return append([]string(nil), roles...), nil
}

func (m *mockUserRepo) UpdateLastLogin(ctx context.Context, userID uuid.UUID, ip *netip.Addr) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.updateLastLoginCallCount++
	if u, ok := m.usersByID[userID]; ok {
		now := time.Now()
		u.LastLoginAt = &now
		u.LastLoginIP = ip
	}
	return nil
}

func (m *mockUserRepo) LinkGoogleID(ctx context.Context, userID uuid.UUID, googleID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.linkErr != nil {
		return m.linkErr
	}
	u, ok := m.usersByID[userID]
	if !ok {
		return repository.ErrUserNotFound
	}
	if u.GoogleID != nil && *u.GoogleID != "" && *u.GoogleID != googleID {
		return repository.ErrGoogleAccountMismatch
	}
	g := googleID
	u.GoogleID = &g
	m.usersByGoogle[g] = u
	return nil
}

func (m *mockUserRepo) SetAvatarKeyIfEmpty(ctx context.Context, userID uuid.UUID, avatarKey string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.setAvatarCallCount++
	if !m.setAvatarShouldSucceed {
		return false, nil
	}
	u, ok := m.usersByID[userID]
	if !ok {
		return false, repository.ErrUserNotFound
	}
	if u.AvatarKey != nil && strings.TrimSpace(*u.AvatarKey) != "" {
		return false, nil
	}
	k := avatarKey
	u.AvatarKey = &k
	return true, nil
}

type mockSessionRepo struct {
	mu                 sync.Mutex
	byID               map[uuid.UUID]*model.Session
	byHash             map[string]*model.Session
	getErr             error
	updateLastUsedCnt  int
	revokeCnt          int
	revokeAllUserCalls int
}

func newMockSessionRepo() *mockSessionRepo {
	return &mockSessionRepo{
		byID:   make(map[uuid.UUID]*model.Session),
		byHash: make(map[string]*model.Session),
	}
}

func (m *mockSessionRepo) Create(ctx context.Context, session *model.Session) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	now := time.Now()
	session.ID = uuid.New()
	session.CreatedAt = now
	session.LastUsedAt = now
	clone := *session
	m.byID[session.ID] = &clone
	m.byHash[session.TokenHash] = &clone
	return nil
}

func (m *mockSessionRepo) GetByTokenHash(ctx context.Context, tokenHash string) (*model.Session, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.getErr != nil {
		return nil, m.getErr
	}
	s, ok := m.byHash[tokenHash]
	if !ok || s.RevokedAt != nil {
		return nil, repository.ErrSessionNotFound
	}
	clone := *s
	return &clone, nil
}

func (m *mockSessionRepo) GetActiveSessionsForUser(ctx context.Context, userID uuid.UUID) ([]model.Session, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []model.Session
	for _, s := range m.byID {
		if s.UserID == userID && s.RevokedAt == nil {
			out = append(out, *s)
		}
	}
	return out, nil
}

func (m *mockSessionRepo) CountActiveSessionsForUser(ctx context.Context, userID uuid.UUID) (int, error) {
	list, _ := m.GetActiveSessionsForUser(ctx, userID)
	return len(list), nil
}

func (m *mockSessionRepo) UpdateLastUsed(ctx context.Context, sessionID uuid.UUID, ip *netip.Addr) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.updateLastUsedCnt++
	if s, ok := m.byID[sessionID]; ok && s.RevokedAt == nil {
		s.LastUsedAt = time.Now()
		if ip != nil {
			s.IPAddress = ip
		}
	}
	return nil
}

func (m *mockSessionRepo) Revoke(ctx context.Context, sessionID uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.revokeCnt++
	if s, ok := m.byID[sessionID]; ok && s.RevokedAt == nil {
		now := time.Now()
		s.RevokedAt = &now
	}
	return nil
}

func (m *mockSessionRepo) RevokeAllForUser(ctx context.Context, userID uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.revokeAllUserCalls++
	now := time.Now()
	for _, s := range m.byID {
		if s.UserID == userID && s.RevokedAt == nil {
			s.RevokedAt = &now
		}
	}
	return nil
}

type mockLoginAttemptRepo struct {
	mu       sync.Mutex
	attempts []model.LoginAttempt
}

func (m *mockLoginAttemptRepo) Record(ctx context.Context, attempt *model.LoginAttempt) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	attempt.ID = uuid.New()
	attempt.CreatedAt = time.Now()
	m.attempts = append(m.attempts, *attempt)
	return nil
}

type mockAvatarStorage struct {
	mu        sync.Mutex
	uploaded  map[string][]byte
	deleted   []string
	uploadErr error
	baseURL   string
}

func newMockAvatarStorage() *mockAvatarStorage {
	return &mockAvatarStorage{
		uploaded: make(map[string][]byte),
		baseURL:  "https://cdn.temaricom.test",
	}
}

func (m *mockAvatarStorage) AvatarURL(key string) string {
	return m.baseURL + "/" + key
}

func (m *mockAvatarStorage) GenerateAvatarKey(userID string, extension string) string {
	return fmt.Sprintf("avatars/%s/avatar.%s", userID, extension)
}

func (m *mockAvatarStorage) UploadObject(ctx context.Context, key string, contentType string, body io.Reader, size int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.uploadErr != nil {
		return m.uploadErr
	}
	data, err := io.ReadAll(body)
	if err != nil {
		return err
	}
	m.uploaded[key] = data
	return nil
}

func (m *mockAvatarStorage) DeleteObject(ctx context.Context, key string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.deleted = append(m.deleted, key)
	delete(m.uploaded, key)
	return nil
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func makeValidPNG(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 4, 4))
	img.Set(0, 0, color.RGBA{R: 255, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("failed to encode png: %v", err)
	}
	return buf.Bytes()
}

func futureExp() string {
	return fmt.Sprintf("%d", time.Now().Add(time.Hour).Unix())
}

func TestGoogleTokenFailClosedClaims(t *testing.T) {
	const clientID = "expected-client-id.apps.googleusercontent.com"

	t.Run("rejects empty GOOGLE_CLIENT_ID", func(t *testing.T) {
		svc := service.NewAuthServiceWithOptions(
			newMockUserRepo(),
			newMockSessionRepo(),
			&mockLoginAttemptRepo{},
			"",
			"",
			service.AuthServiceOptions{},
		)
		_, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test")
		if !errors.Is(err, service.ErrGoogleClientNotConfigured) {
			t.Fatalf("expected ErrGoogleClientNotConfigured, got %v", err)
		}
	})

	cases := []struct {
		name      string
		payload   string
		wantError error
	}{
		{
			name:      "empty aud fails closed",
			payload:   fmt.Sprintf(`{"sub":"123","email":"a@b.com","email_verified":"true","iss":"https://accounts.google.com","aud":"","exp":%q}`, futureExp()),
			wantError: service.ErrInvalidGoogleToken,
		},
		{
			name:      "mismatched aud fails closed",
			payload:   fmt.Sprintf(`{"sub":"123","email":"a@b.com","email_verified":"true","iss":"https://accounts.google.com","aud":"other-client","exp":%q}`, futureExp()),
			wantError: service.ErrInvalidGoogleToken,
		},
		{
			name:      "empty iss fails closed",
			payload:   fmt.Sprintf(`{"sub":"123","email":"a@b.com","email_verified":"true","iss":"","aud":%q,"exp":%q}`, clientID, futureExp()),
			wantError: service.ErrInvalidGoogleToken,
		},
		{
			name:      "invalid iss fails closed",
			payload:   fmt.Sprintf(`{"sub":"123","email":"a@b.com","email_verified":"true","iss":"https://evil.com","aud":%q,"exp":%q}`, clientID, futureExp()),
			wantError: service.ErrInvalidGoogleToken,
		},
		{
			name:      "empty exp fails closed",
			payload:   fmt.Sprintf(`{"sub":"123","email":"a@b.com","email_verified":"true","iss":"https://accounts.google.com","aud":%q,"exp":""}`, clientID),
			wantError: service.ErrInvalidGoogleToken,
		},
		{
			name:      "non-numeric exp fails closed",
			payload:   fmt.Sprintf(`{"sub":"123","email":"a@b.com","email_verified":"true","iss":"https://accounts.google.com","aud":%q,"exp":"not-a-timestamp"}`, clientID),
			wantError: service.ErrInvalidGoogleToken,
		},
		{
			name:      "expired exp fails closed",
			payload:   fmt.Sprintf(`{"sub":"123","email":"a@b.com","email_verified":"true","iss":"https://accounts.google.com","aud":%q,"exp":%q}`, clientID, fmt.Sprintf("%d", time.Now().Add(-time.Minute).Unix())),
			wantError: service.ErrInvalidGoogleToken,
		},
		{
			name:      "unverified email returns ErrGoogleEmailUnverified",
			payload:   fmt.Sprintf(`{"sub":"123","email":"a@b.com","email_verified":"false","iss":"https://accounts.google.com","aud":%q,"exp":%q}`, clientID, futureExp()),
			wantError: service.ErrGoogleEmailUnverified,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				_, _ = w.Write([]byte(tc.payload))
			}))
			defer srv.Close()

			svc := service.NewAuthServiceWithOptions(
				newMockUserRepo(),
				newMockSessionRepo(),
				&mockLoginAttemptRepo{},
				clientID,
				"",
				service.AuthServiceOptions{TokenInfoURL: srv.URL},
			)
			_, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "header.payload.sig"}, "127.0.0.1", "Test")
			if !errors.Is(err, tc.wantError) {
				t.Fatalf("expected %v, got %v", tc.wantError, err)
			}
		})
	}
}

func TestNewGoogleUserRemainsUnverifiedAndChecksAccountStatus(t *testing.T) {
	const clientID = "test-client-id"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = fmt.Fprintf(w, `{"sub":"sub-1","email":"student@temaricom.com","email_verified":"true","name":"Abebe","iss":"https://accounts.google.com","aud":%q,"exp":%q}`, clientID, futureExp())
	}))
	defer srv.Close()

	userRepo := newMockUserRepo()
	sessionRepo := newMockSessionRepo()
	svc := service.NewAuthServiceWithOptions(
		userRepo,
		sessionRepo,
		&mockLoginAttemptRepo{},
		clientID,
		"",
		service.AuthServiceOptions{TokenInfoURL: srv.URL},
	)

	res, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.User.IsVerified {
		t.Fatal("expected IsVerified to be false until manual verification approval")
	}
	if res.User.AccountStatus != string(model.AccountStatusActive) {
		t.Fatalf("expected active account status, got %q", res.User.AccountStatus)
	}
	if res.User.LastLoginAt == nil {
		t.Fatal("expected LastLoginAt to be populated")
	}

	// Now suspend user and verify both ValidateSession and ContinueWithGoogle reject and revoke sessions
	u, _ := userRepo.GetByID(context.Background(), res.User.ID)
	u.AccountStatus = model.AccountStatusSuspended
	userRepo.seed(u, model.RoleStudent)

	if _, err := svc.ValidateSession(context.Background(), res.SessionToken); !errors.Is(err, service.ErrAccountSuspended) {
		t.Fatalf("expected ErrAccountSuspended from ValidateSession, got %v", err)
	}
	if sessionRepo.revokeAllUserCalls == 0 {
		t.Fatal("expected active sessions to be revoked for suspended user")
	}

	if _, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test"); !errors.Is(err, service.ErrAccountSuspended) {
		t.Fatalf("expected ErrAccountSuspended from ContinueWithGoogle, got %v", err)
	}
}

func TestLinkGoogleIDMismatchFailsClosed(t *testing.T) {
	const clientID = "test-client-id"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = fmt.Fprintf(w, `{"sub":"new-sub","email":"linked@temaricom.com","email_verified":"true","iss":"https://accounts.google.com","aud":%q,"exp":%q}`, clientID, futureExp())
	}))
	defer srv.Close()

	userRepo := newMockUserRepo()
	existingSub := "original-sub"
	email := "linked@temaricom.com"
	userRepo.seed(&model.User{
		ID:            uuid.New(),
		GoogleID:      &existingSub,
		Email:         &email,
		AccountStatus: model.AccountStatusActive,
	}, model.RoleStudent)

	svc := service.NewAuthServiceWithOptions(
		userRepo,
		newMockSessionRepo(),
		&mockLoginAttemptRepo{},
		clientID,
		"",
		service.AuthServiceOptions{TokenInfoURL: srv.URL},
	)

	_, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test")
	if !errors.Is(err, service.ErrGoogleAccountMismatch) {
		t.Fatalf("expected ErrGoogleAccountMismatch, got %v", err)
	}
}

func TestConcurrentSignupRaceRecovers(t *testing.T) {
	const clientID = "test-client-id"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = fmt.Fprintf(w, `{"sub":"race-sub","email":"race@temaricom.com","email_verified":"true","iss":"https://accounts.google.com","aud":%q,"exp":%q}`, clientID, futureExp())
	}))
	defer srv.Close()

	userRepo := newMockUserRepo()
	sub := "race-sub"
	email := "race@temaricom.com"
	winner := &model.User{
		ID:            uuid.New(),
		GoogleID:      &sub,
		Email:         &email,
		AccountStatus: model.AccountStatusActive,
		IsVerified:    false,
	}
	userRepo.createRaceErr = repository.ErrDuplicateGoogleID
	userRepo.createRaceUser = winner

	svc := service.NewAuthServiceWithOptions(
		userRepo,
		newMockSessionRepo(),
		&mockLoginAttemptRepo{},
		clientID,
		"",
		service.AuthServiceOptions{TokenInfoURL: srv.URL},
	)

	res, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test")
	if err != nil {
		t.Fatalf("expected concurrent race recovery, got %v", err)
	}
	if res.User.ID != winner.ID {
		t.Fatalf("expected winner ID %s, got %s", winner.ID, res.User.ID)
	}
	if res.User.IsVerified {
		t.Fatal("expected IsVerified false")
	}
}

func TestGoogleAvatarSeedingToR2(t *testing.T) {
	const clientID = "test-client-id"
	pngBytes := makeValidPNG(t)

	t.Run("seeds avatar from Google only when avatar_key is empty", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			_, _ = fmt.Fprintf(w, `{"sub":"pic-sub","email":"pic@temaricom.com","email_verified":"true","picture":"https://lh3.googleusercontent.com/a/photo.png","iss":"https://accounts.google.com","aud":%q,"exp":%q}`, clientID, futureExp())
		}))
		defer srv.Close()

		var fetchedCount int
		avatarClient := &http.Client{
			Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
				fetchedCount++
				return &http.Response{
					StatusCode: http.StatusOK,
					Header:     http.Header{"Content-Type": []string{"image/png"}},
					Body:       io.NopCloser(bytes.NewReader(pngBytes)),
				}, nil
			}),
		}

		store := newMockAvatarStorage()
		userRepo := newMockUserRepo()
		svc := service.NewAuthServiceWithOptions(
			userRepo,
			newMockSessionRepo(),
			&mockLoginAttemptRepo{},
			clientID,
			"",
			service.AuthServiceOptions{
				TokenInfoURL:     srv.URL,
				AvatarStorage:    store,
				AvatarHTTPClient: avatarClient,
			},
		)

		res, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if fetchedCount != 1 {
			t.Fatalf("expected 1 avatar fetch, got %d", fetchedCount)
		}
		if res.User.AvatarURL == nil || !strings.HasPrefix(*res.User.AvatarURL, "https://cdn.temaricom.test/avatars/") {
			t.Fatalf("expected resolved R2 avatar URL, got %v", res.User.AvatarURL)
		}

		// Subsequent login when avatar_key is already set MUST NOT fetch Google picture or upload to R2
		res2, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test")
		if err != nil {
			t.Fatalf("unexpected error on second login: %v", err)
		}
		if fetchedCount != 1 {
			t.Fatalf("expected avatar fetch to be skipped when avatar_key exists, got count %d", fetchedCount)
		}
		if res2.User.AvatarURL == nil || *res2.User.AvatarURL != *res.User.AvatarURL {
			t.Fatalf("expected existing avatar URL preserved, got %v", res2.User.AvatarURL)
		}
	})

	t.Run("rejects SSRF non-allowlisted URL and non-image payload without failing login", func(t *testing.T) {
		for _, picURL := range []string{"http://lh3.googleusercontent.com/a.png", "https://169.254.169.254/latest", "https://evil.example.com/a.png"} {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				_, _ = fmt.Fprintf(w, `{"sub":"ssrf-sub","email":"ssrf@temaricom.com","email_verified":"true","picture":%q,"iss":"https://accounts.google.com","aud":%q,"exp":%q}`, picURL, clientID, futureExp())
			}))

			fetched := false
			avatarClient := &http.Client{
				Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
					fetched = true
					return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(bytes.NewReader(pngBytes))}, nil
				}),
			}
			store := newMockAvatarStorage()
			svc := service.NewAuthServiceWithOptions(
				newMockUserRepo(),
				newMockSessionRepo(),
				&mockLoginAttemptRepo{},
				clientID,
				"",
				service.AuthServiceOptions{
					TokenInfoURL:     srv.URL,
					AvatarStorage:    store,
					AvatarHTTPClient: avatarClient,
				},
			)
			res, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test")
			srv.Close()
			if err != nil {
				t.Fatalf("expected login to succeed even with rejected avatar URL %q, got %v", picURL, err)
			}
			if fetched {
				t.Fatalf("SSRF URL %q should not have been fetched", picURL)
			}
			if res.User.AvatarURL != nil {
				t.Fatalf("expected nil AvatarURL for rejected URL %q", picURL)
			}
		}
	})

	t.Run("cleans up R2 object if concurrent update wins avatar_key race", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			_, _ = fmt.Fprintf(w, `{"sub":"race-pic-sub","email":"racepic@temaricom.com","email_verified":"true","picture":"https://lh3.googleusercontent.com/a/photo.png","iss":"https://accounts.google.com","aud":%q,"exp":%q}`, clientID, futureExp())
		}))
		defer srv.Close()

		avatarClient := &http.Client{
			Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
				return &http.Response{
					StatusCode: http.StatusOK,
					Header:     http.Header{"Content-Type": []string{"image/png"}},
					Body:       io.NopCloser(bytes.NewReader(pngBytes)),
				}, nil
			}),
		}

		store := newMockAvatarStorage()
		userRepo := newMockUserRepo()
		userRepo.setAvatarShouldSucceed = false

		svc := service.NewAuthServiceWithOptions(
			userRepo,
			newMockSessionRepo(),
			&mockLoginAttemptRepo{},
			clientID,
			"",
			service.AuthServiceOptions{
				TokenInfoURL:     srv.URL,
				AvatarStorage:    store,
				AvatarHTTPClient: avatarClient,
			},
		)

		res, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{IDToken: "a.b.c"}, "127.0.0.1", "Test")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if res.User.AvatarURL != nil {
			t.Fatalf("expected nil AvatarURL when SetAvatarKeyIfEmpty returns false, got %v", res.User.AvatarURL)
		}
		if len(store.deleted) != 1 {
			t.Fatalf("expected orphaned R2 object cleanup, deleted=%v", store.deleted)
		}
	})
}

func TestValidateSessionLifecycleAndLogout(t *testing.T) {
	userRepo := newMockUserRepo()
	sessionRepo := newMockSessionRepo()
	uid := uuid.New()
	email := "sess@temaricom.com"
	userRepo.seed(&model.User{
		ID:            uid,
		Email:         &email,
		AccountStatus: model.AccountStatusActive,
	}, model.RoleStudent)

	now := time.Now()
	svc := service.NewAuthServiceWithOptions(
		userRepo,
		sessionRepo,
		&mockLoginAttemptRepo{},
		"client-id",
		"",
		service.AuthServiceOptions{
			NowFunc: func() time.Time { return now },
		},
	)

	rawToken := "valid-raw-token"
	hash := utils.HashSessionToken(rawToken)
	sess := &model.Session{
		UserID:    uid,
		TokenHash: hash,
	}
	if err := sessionRepo.Create(context.Background(), sess); err != nil {
		t.Fatal(err)
	}

	if _, err := svc.ValidateSession(context.Background(), rawToken); err != nil {
		t.Fatalf("expected valid session, got %v", err)
	}
	if sessionRepo.updateLastUsedCnt != 1 {
		t.Fatalf("expected UpdateLastUsed called once, got %d", sessionRepo.updateLastUsedCnt)
	}

	// Sessions never expire by time alone (even 1 year later) until user explicitly logs out
	now = now.Add(365 * 24 * time.Hour)
	if _, err := svc.ValidateSession(context.Background(), rawToken); err != nil {
		t.Fatalf("expected session to remain valid indefinitely until logout, got %v", err)
	}
	if sessionRepo.updateLastUsedCnt != 2 {
		t.Fatalf("expected UpdateLastUsed called twice, got %d", sessionRepo.updateLastUsedCnt)
	}

	// Explicit logout revokes session
	if err := svc.Logout(context.Background(), rawToken); err != nil {
		t.Fatalf("unexpected logout error: %v", err)
	}
	if _, err := svc.ValidateSession(context.Background(), rawToken); !errors.Is(err, repository.ErrSessionNotFound) {
		t.Fatalf("expected ErrSessionNotFound after logout, got %v", err)
	}

	// Logout returns DB errors instead of swallowing them
	sessionRepo.getErr = errors.New("db connection refused")
	if err := svc.Logout(context.Background(), "any-token"); err == nil {
		t.Fatal("expected Logout to propagate DB errors")
	}
}

func TestPKCECodeExchangeAndFailClosedClientSecret(t *testing.T) {
	const clientID = "pkce-client-id"
	var sawSecret bool
	tokenExchangeSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		_, sawSecret = r.PostForm["client_secret"]
		if r.PostForm.Get("code") != "auth-code" || r.PostForm.Get("code_verifier") == "" {
			http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
			return
		}
		_, _ = w.Write([]byte(`{"access_token":"at","id_token":"exchanged.id.token"}`))
	}))
	defer tokenExchangeSrv.Close()

	tokenInfoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("id_token") != "exchanged.id.token" {
			http.Error(w, `{"error":"invalid_token"}`, http.StatusBadRequest)
			return
		}
		_, _ = fmt.Fprintf(w, `{"sub":"pkce-sub","email":"pkce@temaricom.com","email_verified":"true","iss":"accounts.google.com","aud":%q,"exp":%q}`, clientID, futureExp())
	}))
	defer tokenInfoSrv.Close()

	svc := service.NewAuthServiceWithOptions(
		newMockUserRepo(),
		newMockSessionRepo(),
		&mockLoginAttemptRepo{},
		clientID,
		"",
		service.AuthServiceOptions{
			TokenExchangeURL: tokenExchangeSrv.URL,
			TokenInfoURL:     tokenInfoSrv.URL,
		},
	)

	res, err := svc.ContinueWithGoogle(context.Background(), dto.GoogleAuthRequest{
		Code:         "auth-code",
		CodeVerifier: strings.Repeat("a", 43),
		RedirectURI:  "temaricom://auth",
	}, "127.0.0.1", "Test")
	if err != nil {
		t.Fatalf("unexpected PKCE error: %v", err)
	}
	if sawSecret {
		t.Fatal("expected client_secret not to be sent when googleClientSecret is empty")
	}
	if res.User.IsVerified {
		t.Fatal("expected IsVerified false")
	}
}
