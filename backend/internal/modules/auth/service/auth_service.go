package service

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"TemariCom/internal/modules/auth/dto"
	"TemariCom/internal/modules/auth/model"
	"TemariCom/internal/modules/auth/repository"
	"TemariCom/internal/platform/storage"
	"TemariCom/internal/platform/utils"

	"github.com/google/uuid"
)

const (
	defaultGoogleTokenExchangeURL = "https://oauth2.googleapis.com/token"
	defaultGoogleTokenInfoURL     = "https://oauth2.googleapis.com/tokeninfo"
	maxGoogleResponseBytes        = 1 << 20 // 1 MiB
	maxAvatarDownloadBytes        = 5 * 1024 * 1024
)

var (
	ErrInvalidGoogleToken    = errors.New("invalid or expired Google ID token")
	ErrGoogleEmailUnverified = errors.New("google account email is not verified")
)

type GoogleTokenClaims struct {
	Sub           string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified string `json:"email_verified"` // Google tokeninfo returns string "true" / "false"
	Name          string `json:"name"`
	Picture       string `json:"picture"`
	Aud           string `json:"aud"`
	Iss           string `json:"iss"`
	Exp           string `json:"exp"`
	Nonce         string `json:"nonce,omitempty"`
}

type GoogleTokenResponse struct {
	AccessToken  string `json:"access_token"`
	ExpiresIn    int    `json:"expires_in"`
	Scope        string `json:"scope"`
	TokenType    string `json:"token_type"`
	IDToken      string `json:"id_token"`
	RefreshToken string `json:"refresh_token,omitempty"`
}

type googleErrorResponse struct {
	Error string `json:"error"`
}

// AvatarStorage abstracts R2 avatar operations for auth provisioning and unit testing.
type AvatarStorage interface {
	AvatarURL(key string) string
	GenerateAvatarKey(userID string, extension string) string
	UploadObject(ctx context.Context, key string, contentType string, body io.Reader, size int64) error
	DeleteObject(ctx context.Context, key string) error
}

// AuthServiceOptions configures optional parameters and test hooks for AuthService.
type AuthServiceOptions struct {
	AvatarStorage    AvatarStorage
	HTTPClient       *http.Client
	AvatarHTTPClient *http.Client
	TokenExchangeURL string
	TokenInfoURL     string
	NowFunc          func() time.Time
}

type AuthService interface {
	ContinueWithGoogle(ctx context.Context, req dto.GoogleAuthRequest, ip, userAgent string) (*dto.AuthSessionResponse, error)
	ValidateSession(ctx context.Context, sessionToken string) (*dto.UserResponse, error)
	Logout(ctx context.Context, sessionToken string) error
	GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]model.Session, error)
}

type authService struct {
	userRepo           repository.UserRepository
	sessionRepo        repository.SessionRepository
	loginAttemptRepo   repository.LoginAttemptRepository
	avatarStorage      AvatarStorage
	httpClient         *http.Client
	avatarHTTPClient   *http.Client
	googleClientID     string
	googleClientSecret string
	tokenExchangeURL   string
	tokenInfoURL       string
	nowFunc            func() time.Time
}

func NewAuthService(
	userRepo repository.UserRepository,
	sessionRepo repository.SessionRepository,
	loginAttemptRepo repository.LoginAttemptRepository,
	r2Storage *storage.R2Client,
	googleClientID string,
	googleClientSecret string,
) AuthService {
	var avatarStore AvatarStorage
	if r2Storage != nil {
		avatarStore = r2Storage
	}
	return NewAuthServiceWithOptions(
		userRepo,
		sessionRepo,
		loginAttemptRepo,
		googleClientID,
		googleClientSecret,
		AuthServiceOptions{
			AvatarStorage: avatarStore,
		},
	)
}

func NewAuthServiceWithOptions(
	userRepo repository.UserRepository,
	sessionRepo repository.SessionRepository,
	loginAttemptRepo repository.LoginAttemptRepository,
	googleClientID string,
	googleClientSecret string,
	opts AuthServiceOptions,
) AuthService {
	httpClient := opts.HTTPClient
	if httpClient == nil {
		httpClient = &http.Client{
			Timeout: 10 * time.Second,
		}
	}

	avatarHTTPClient := opts.AvatarHTTPClient
	if avatarHTTPClient == nil {
		avatarHTTPClient = &http.Client{
			Timeout: 5 * time.Second,
			CheckRedirect: func(req *http.Request, via []*http.Request) error {
				if len(via) >= 3 {
					return errors.New("too many redirects")
				}
				if _, ok := validateGoogleAvatarURL(req.URL.String()); !ok {
					return errors.New("disallowed avatar redirect host")
				}
				return nil
			},
		}
	}

	tokenExchangeURL := strings.TrimSpace(opts.TokenExchangeURL)
	if tokenExchangeURL == "" {
		tokenExchangeURL = defaultGoogleTokenExchangeURL
	}

	tokenInfoURL := strings.TrimSpace(opts.TokenInfoURL)
	if tokenInfoURL == "" {
		tokenInfoURL = defaultGoogleTokenInfoURL
	}

	nowFunc := opts.NowFunc
	if nowFunc == nil {
		nowFunc = time.Now
	}

	return &authService{
		userRepo:           userRepo,
		sessionRepo:        sessionRepo,
		loginAttemptRepo:   loginAttemptRepo,
		avatarStorage:      opts.AvatarStorage,
		httpClient:         httpClient,
		avatarHTTPClient:   avatarHTTPClient,
		googleClientID:     strings.TrimSpace(googleClientID),
		googleClientSecret: strings.TrimSpace(googleClientSecret),
		tokenExchangeURL:   tokenExchangeURL,
		tokenInfoURL:       tokenInfoURL,
		nowFunc:            nowFunc,
	}
}

func readBoundedBody(r io.Reader, limit int64) ([]byte, error) {
	body, err := io.ReadAll(io.LimitReader(r, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(body)) > limit {
		return nil, fmt.Errorf("response body exceeded %d bytes", limit)
	}
	return body, nil
}

func extractSafeGoogleErrorCode(body []byte) string {
	var errResp googleErrorResponse
	if err := json.Unmarshal(body, &errResp); err == nil && errResp.Error != "" {
		code := strings.TrimSpace(errResp.Error)
		if len(code) > 64 {
			code = code[:64]
		}
		return code
	}
	return "unknown_error"
}

// exchangeCodeForTokens securely exchanges the Authorization Code and PKCE code_verifier with Google.
func (s *authService) exchangeCodeForTokens(ctx context.Context, code, codeVerifier, redirectURI string) (*GoogleTokenResponse, error) {
	if s.googleClientID == "" {
		return nil, ErrGoogleClientNotConfigured
	}

	data := url.Values{}
	data.Set("code", strings.TrimSpace(code))
	data.Set("code_verifier", strings.TrimSpace(codeVerifier))
	data.Set("client_id", s.googleClientID)
	if s.googleClientSecret != "" {
		data.Set("client_secret", s.googleClientSecret)
	}
	data.Set("grant_type", "authorization_code")
	if strings.TrimSpace(redirectURI) != "" {
		data.Set("redirect_uri", strings.TrimSpace(redirectURI))
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.tokenExchangeURL, strings.NewReader(data.Encode()))
	if err != nil {
		return nil, fmt.Errorf("failed to create token exchange request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("network error during token exchange: %w", err)
	}
	defer resp.Body.Close()

	body, err := readBoundedBody(resp.Body, maxGoogleResponseBytes)
	if err != nil {
		log.Printf("[AuthService.exchangeCodeForTokens] Failed reading bounded Google token response: %v", err)
		return nil, ErrInvalidGoogleToken
	}

	if resp.StatusCode != http.StatusOK {
		log.Printf("[AuthService.exchangeCodeForTokens] Token exchange failed (status=%d, error=%s)", resp.StatusCode, extractSafeGoogleErrorCode(body))
		return nil, ErrInvalidGoogleToken
	}

	var tokenResp GoogleTokenResponse
	if err := json.Unmarshal(body, &tokenResp); err != nil {
		return nil, fmt.Errorf("failed to decode token response: %w", err)
	}

	if strings.TrimSpace(tokenResp.IDToken) == "" {
		return nil, ErrInvalidGoogleToken
	}

	return &tokenResp, nil
}

// verifyGoogleIDToken contacts Google's verified tokeninfo endpoint to validate the ID token,
// failing closed if GOOGLE_CLIENT_ID is unset or if mandatory sub, email, email_verified, iss, aud, or exp claims fail.
func (s *authService) verifyGoogleIDToken(ctx context.Context, idToken string) (*GoogleTokenClaims, error) {
	if s.googleClientID == "" {
		return nil, ErrGoogleClientNotConfigured
	}

	cleanToken := strings.TrimSpace(idToken)
	if cleanToken == "" {
		return nil, ErrInvalidGoogleToken
	}

	sep := "?"
	if strings.Contains(s.tokenInfoURL, "?") {
		sep = "&"
	}
	tokenURL := fmt.Sprintf("%s%sid_token=%s", s.tokenInfoURL, sep, url.QueryEscape(cleanToken))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, tokenURL, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to create google token verification request: %w", err)
	}

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("network error during google token verification: %w", err)
	}
	defer resp.Body.Close()

	body, err := readBoundedBody(resp.Body, maxGoogleResponseBytes)
	if err != nil {
		log.Printf("[AuthService.verifyGoogleIDToken] Failed reading bounded tokeninfo response: %v", err)
		return nil, ErrInvalidGoogleToken
	}

	if resp.StatusCode != http.StatusOK {
		log.Printf("[AuthService.verifyGoogleIDToken] Google tokeninfo rejected token (status=%d, error=%s)", resp.StatusCode, extractSafeGoogleErrorCode(body))
		return nil, ErrInvalidGoogleToken
	}

	var claims GoogleTokenClaims
	if err := json.Unmarshal(body, &claims); err != nil {
		return nil, fmt.Errorf("failed to decode google token claims: %w", err)
	}

	// 1. Mandatory Identity Fields
	if strings.TrimSpace(claims.Sub) == "" || strings.TrimSpace(claims.Email) == "" {
		return nil, ErrInvalidGoogleToken
	}

	// 2. Email Verified Invariant
	if claims.EmailVerified != "true" {
		return nil, ErrGoogleEmailUnverified
	}

	// 3. Issuer Validation (fail closed when empty or unknown)
	if claims.Iss != "https://accounts.google.com" && claims.Iss != "accounts.google.com" {
		log.Printf("[AuthService.verifyGoogleIDToken] Invalid or missing issuer")
		return nil, ErrInvalidGoogleToken
	}

	// 4. Audience Validation (fail closed when empty or mismatched)
	if claims.Aud == "" || claims.Aud != s.googleClientID {
		log.Printf("[AuthService.verifyGoogleIDToken] Audience mismatch or missing aud")
		return nil, ErrInvalidGoogleToken
	}

	// 5. Expiry Check (fail closed when missing, malformed, or expired)
	if strings.TrimSpace(claims.Exp) == "" {
		return nil, ErrInvalidGoogleToken
	}
	expInt, err := strconv.ParseInt(strings.TrimSpace(claims.Exp), 10, 64)
	if err != nil || s.nowFunc().Unix() >= expInt {
		log.Printf("[AuthService.verifyGoogleIDToken] Token expired or invalid exp claim")
		return nil, ErrInvalidGoogleToken
	}

	return &claims, nil
}

func (s *authService) enforceAccountStatus(ctx context.Context, user *model.User) error {
	if user == nil {
		return repository.ErrUserNotFound
	}
	switch user.AccountStatus {
	case model.AccountStatusActive, model.AccountStatusPending:
		return nil
	case model.AccountStatusSuspended:
		_ = s.sessionRepo.RevokeAllForUser(ctx, user.ID)
		return ErrAccountSuspended
	case model.AccountStatusBanned:
		_ = s.sessionRepo.RevokeAllForUser(ctx, user.ID)
		return ErrAccountBanned
	case model.AccountStatusDeactivated:
		_ = s.sessionRepo.RevokeAllForUser(ctx, user.ID)
		return ErrAccountDeactivated
	default:
		_ = s.sessionRepo.RevokeAllForUser(ctx, user.ID)
		return ErrAccountDeactivated
	}
}

// ContinueWithGoogle implements frictionless student registration and login via Google OpenID Connect (PKCE & Direct ID token).
func (s *authService) ContinueWithGoogle(ctx context.Context, req dto.GoogleAuthRequest, ip, userAgent string) (*dto.AuthSessionResponse, error) {
	req.Normalize()

	if s.googleClientID == "" {
		return nil, ErrGoogleClientNotConfigured
	}

	if (req.Code != "" && req.CodeVerifier == "") || (req.Code == "" && req.CodeVerifier != "") {
		_ = s.recordLoginAttempt(ctx, nil, "google_auth", ip, userAgent, false, "incomplete PKCE parameters")
		return nil, ErrInvalidGoogleToken
	}

	idToken := req.IDToken

	// If Authorization Code and PKCE code_verifier provided, exchange securely with Google
	if req.Code != "" && req.CodeVerifier != "" {
		tokenResp, err := s.exchangeCodeForTokens(ctx, req.Code, req.CodeVerifier, req.RedirectURI)
		if err != nil {
			_ = s.recordLoginAttempt(ctx, nil, "google_auth", ip, userAgent, false, err.Error())
			return nil, err
		}
		idToken = tokenResp.IDToken
	}

	if idToken == "" {
		_ = s.recordLoginAttempt(ctx, nil, "google_auth", ip, userAgent, false, "empty ID token and code")
		return nil, ErrInvalidGoogleToken
	}

	claims, err := s.verifyGoogleIDToken(ctx, idToken)
	if err != nil {
		_ = s.recordLoginAttempt(ctx, nil, "google_auth", ip, userAgent, false, err.Error())
		return nil, err
	}

	googleSub := strings.TrimSpace(claims.Sub)
	cleanEmail := strings.ToLower(strings.TrimSpace(claims.Email))
	ipAddr := utils.ParseIPAddress(ip)

	// 1. First look up user by Google Subject ID (Google sub is immutable)
	user, err := s.userRepo.GetByGoogleID(ctx, googleSub)
	if err != nil && !errors.Is(err, repository.ErrUserNotFound) {
		return nil, fmt.Errorf("failed to query user by google id: %w", err)
	}

	if user != nil {
		if statusErr := s.enforceAccountStatus(ctx, user); statusErr != nil {
			_ = s.recordLoginAttempt(ctx, &user.ID, cleanEmail, ip, userAgent, false, statusErr.Error())
			return nil, statusErr
		}
	}

	// 2. If not found by google_id, check if existing user with matching verified email exists
	if user == nil {
		user, err = s.userRepo.GetByEmail(ctx, cleanEmail)
		if err != nil && !errors.Is(err, repository.ErrUserNotFound) {
			return nil, fmt.Errorf("failed to query user by email: %w", err)
		}

		if user != nil {
			if statusErr := s.enforceAccountStatus(ctx, user); statusErr != nil {
				_ = s.recordLoginAttempt(ctx, &user.ID, cleanEmail, ip, userAgent, false, statusErr.Error())
				return nil, statusErr
			}

			if user.GoogleID != nil && strings.TrimSpace(*user.GoogleID) != "" && *user.GoogleID != googleSub {
				_ = s.recordLoginAttempt(ctx, &user.ID, cleanEmail, ip, userAgent, false, ErrGoogleAccountMismatch.Error())
				return nil, ErrGoogleAccountMismatch
			}

			if user.GoogleID == nil || strings.TrimSpace(*user.GoogleID) == "" {
				if linkErr := s.userRepo.LinkGoogleID(ctx, user.ID, googleSub); linkErr != nil {
					if errors.Is(linkErr, repository.ErrGoogleAccountMismatch) || errors.Is(linkErr, repository.ErrDuplicateGoogleID) {
						_ = s.recordLoginAttempt(ctx, &user.ID, cleanEmail, ip, userAgent, false, ErrGoogleAccountMismatch.Error())
						return nil, ErrGoogleAccountMismatch
					}
					_ = s.recordLoginAttempt(ctx, &user.ID, cleanEmail, ip, userAgent, false, "failed to link google id")
					return nil, fmt.Errorf("failed to link google id to existing user: %w", linkErr)
				}
				user.GoogleID = &googleSub
			}
		}
	}

	// 3. If user still does not exist, provision a new user automatically (handling concurrent signup races)
	if user == nil {
		var namePtr *string
		if cleanName := strings.TrimSpace(claims.Name); cleanName != "" {
			namePtr = &cleanName
		}

		newUser := &model.User{
			GoogleID:      &googleSub,
			Email:         &cleanEmail,
			FullName:      namePtr,
			AccountStatus: model.AccountStatusActive,
			IsVerified:    false, // Remains false until manually approved via the verification module
		}

		createdUser, createErr := s.userRepo.CreateWithRole(ctx, newUser, model.RoleStudent)
		if createErr != nil {
			if errors.Is(createErr, repository.ErrDuplicateGoogleID) || errors.Is(createErr, repository.ErrDuplicateEmail) {
				resolvedUser, resolveErr := s.resolveConcurrentSignup(ctx, googleSub, cleanEmail)
				if resolveErr != nil {
					_ = s.recordLoginAttempt(ctx, nil, cleanEmail, ip, userAgent, false, resolveErr.Error())
					return nil, resolveErr
				}
				if statusErr := s.enforceAccountStatus(ctx, resolvedUser); statusErr != nil {
					_ = s.recordLoginAttempt(ctx, &resolvedUser.ID, cleanEmail, ip, userAgent, false, statusErr.Error())
					return nil, statusErr
				}
				user = resolvedUser
			} else {
				_ = s.recordLoginAttempt(ctx, nil, cleanEmail, ip, userAgent, false, "Failed to provision user")
				return nil, fmt.Errorf("failed to provision user with role: %w", createErr)
			}
		} else {
			user = createdUser
			log.Printf("[AuthService] Provisioned new student account via Google: user_id=%s", user.ID)
		}
	}

	// 4. Seed initial profile avatar from Google ONLY if user currently has no avatar_key (outside any DB tx)
	s.seedGoogleAvatarIfEmpty(ctx, user, claims.Picture)

	// 5. Create authenticated session in PostgreSQL
	rawSessionToken, err := utils.GenerateSessionToken(32)
	if err != nil {
		return nil, fmt.Errorf("failed to generate session token: %w", err)
	}
	tokenHash := utils.HashSessionToken(rawSessionToken)

	var uaPtr *string
	if cleanUA := strings.TrimSpace(userAgent); cleanUA != "" {
		uaPtr = &cleanUA
	}

	deviceName, deviceType := utils.ParseUserAgent(userAgent)

	sessionModel := &model.Session{
		UserID:     user.ID,
		TokenHash:  tokenHash,
		DeviceName: &deviceName,
		DeviceType: &deviceType,
		IPAddress:  ipAddr,
		UserAgent:  uaPtr,
	}

	if err := s.sessionRepo.Create(ctx, sessionModel); err != nil {
		return nil, fmt.Errorf("failed to create session: %w", err)
	}

	// 6. Update user last login and record successful audit log
	if err := s.userRepo.UpdateLastLogin(ctx, user.ID, ipAddr); err != nil {
		log.Printf("[AuthService] Warning: failed to update last login for user_id=%s: %v", user.ID, err)
	} else {
		loginAt := s.nowFunc()
		user.LastLoginAt = &loginAt
		user.LastLoginIP = ipAddr
	}
	_ = s.recordLoginAttempt(ctx, &user.ID, cleanEmail, ip, userAgent, true, "")

	// 7. Retrieve assigned user roles
	roles, err := s.userRepo.GetUserRoles(ctx, user.ID)
	if err != nil {
		return nil, fmt.Errorf("failed to retrieve user roles: %w", err)
	}
	if len(roles) == 0 {
		roles = []string{model.RoleStudent}
	}

	return &dto.AuthSessionResponse{
		SessionToken: rawSessionToken,
		User:         s.toUserResponse(user, roles),
		Session: dto.SessionResponse{
			ID:         sessionModel.ID,
			DeviceName: sessionModel.DeviceName,
			DeviceType: sessionModel.DeviceType,
			IPAddress:  sessionModel.IPAddress,
			UserAgent:  sessionModel.UserAgent,
			LastUsedAt: sessionModel.LastUsedAt,
			CreatedAt:  sessionModel.CreatedAt,
			IsCurrent:  true,
		},
	}, nil
}

func (s *authService) resolveConcurrentSignup(ctx context.Context, googleSub, cleanEmail string) (*model.User, error) {
	user, err := s.userRepo.GetByGoogleID(ctx, googleSub)
	if err == nil {
		return user, nil
	}
	if !errors.Is(err, repository.ErrUserNotFound) {
		return nil, fmt.Errorf("failed to resolve concurrent signup by google id: %w", err)
	}

	user, err = s.userRepo.GetByEmail(ctx, cleanEmail)
	if err != nil {
		return nil, fmt.Errorf("failed to resolve concurrent signup by email: %w", err)
	}

	if user.GoogleID != nil && strings.TrimSpace(*user.GoogleID) != "" && *user.GoogleID != googleSub {
		return nil, ErrGoogleAccountMismatch
	}
	if user.GoogleID == nil || strings.TrimSpace(*user.GoogleID) == "" {
		if linkErr := s.userRepo.LinkGoogleID(ctx, user.ID, googleSub); linkErr != nil {
			if errors.Is(linkErr, repository.ErrGoogleAccountMismatch) || errors.Is(linkErr, repository.ErrDuplicateGoogleID) {
				return nil, ErrGoogleAccountMismatch
			}
			return nil, fmt.Errorf("failed to link google id after concurrent signup: %w", linkErr)
		}
		user.GoogleID = &googleSub
	}
	return user, nil
}

func (s *authService) seedGoogleAvatarIfEmpty(ctx context.Context, user *model.User, pictureURL string) {
	if user == nil || s.avatarStorage == nil {
		return
	}
	if user.AvatarKey != nil && strings.TrimSpace(*user.AvatarKey) != "" {
		return
	}
	cleanPic := strings.TrimSpace(pictureURL)
	if cleanPic == "" {
		return
	}

	parsedURL, ok := validateGoogleAvatarURL(cleanPic)
	if !ok {
		log.Printf("[AuthService] Skipping non-allowlisted Google picture URL for user_id=%s", user.ID)
		return
	}

	fetchCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(fetchCtx, http.MethodGet, parsedURL.String(), nil)
	if err != nil {
		log.Printf("[AuthService] Warning: failed to build Google avatar request for user_id=%s: %v", user.ID, err)
		return
	}

	resp, err := s.avatarHTTPClient.Do(req)
	if err != nil {
		log.Printf("[AuthService] Warning: failed to fetch Google avatar for user_id=%s: %v", user.ID, err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		log.Printf("[AuthService] Warning: Google avatar fetch returned HTTP %d for user_id=%s", resp.StatusCode, user.ID)
		return
	}

	data, err := readBoundedBody(resp.Body, maxAvatarDownloadBytes)
	if err != nil || len(data) == 0 {
		log.Printf("[AuthService] Warning: invalid or oversized Google avatar body for user_id=%s: %v", user.ID, err)
		return
	}

	headerCT := resp.Header.Get("Content-Type")
	if strings.TrimSpace(headerCT) != "" {
		if _, ok := storage.ImageExtensionForContentType(headerCT); !ok {
			log.Printf("[AuthService] Warning: unsupported Google avatar Content-Type %q for user_id=%s", headerCT, user.ID)
			return
		}
	}

	sniffedCT := http.DetectContentType(data)
	ext, ok := storage.ImageExtensionForContentType(sniffedCT)
	if !ok {
		log.Printf("[AuthService] Warning: Google avatar content sniff mismatch (%q) for user_id=%s", sniffedCT, user.ID)
		return
	}

	key := s.avatarStorage.GenerateAvatarKey(user.ID.String(), ext)
	if err := s.avatarStorage.UploadObject(fetchCtx, key, sniffedCT, bytes.NewReader(data), int64(len(data))); err != nil {
		log.Printf("[AuthService] Warning: failed to upload Google avatar to R2 for user_id=%s: %v", user.ID, err)
		return
	}

	updated, err := s.userRepo.SetAvatarKeyIfEmpty(ctx, user.ID, key)
	if err != nil {
		log.Printf("[AuthService] Warning: failed to persist Google avatar key for user_id=%s: %v", user.ID, err)
		_ = s.avatarStorage.DeleteObject(fetchCtx, key)
		return
	}
	if !updated {
		// Another request or user upload set avatar_key first; keep user's avatar and remove orphan object.
		_ = s.avatarStorage.DeleteObject(fetchCtx, key)
		return
	}

	user.AvatarKey = &key
}

func validateGoogleAvatarURL(raw string) (*url.URL, bool) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return nil, false
	}
	if !strings.EqualFold(u.Scheme, "https") || u.User != nil || u.Port() != "" {
		return nil, false
	}
	host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
	if host == "" || net.ParseIP(host) != nil {
		return nil, false
	}
	if !strings.HasSuffix(host, ".googleusercontent.com") || len(host) <= len(".googleusercontent.com") {
		return nil, false
	}
	return u, true
}

// ValidateSession verifies the raw session token, enforces AccountStatus,
// updates last_used_at, and returns the current user profile.
// Sessions do not time-expire and remain valid until explicitly revoked/logged out.
func (s *authService) ValidateSession(ctx context.Context, rawSessionToken string) (*dto.UserResponse, error) {
	token := strings.TrimSpace(rawSessionToken)
	if token == "" {
		return nil, repository.ErrSessionNotFound
	}

	tokenHash := utils.HashSessionToken(token)
	session, err := s.sessionRepo.GetByTokenHash(ctx, tokenHash)
	if err != nil {
		return nil, err
	}

	user, err := s.userRepo.GetByID(ctx, session.UserID)
	if err != nil {
		return nil, err
	}

	if statusErr := s.enforceAccountStatus(ctx, user); statusErr != nil {
		return nil, statusErr
	}

	if err := s.sessionRepo.UpdateLastUsed(ctx, session.ID, nil); err != nil {
		log.Printf("[AuthService.ValidateSession] Warning: failed to update last_used_at for session_id=%s: %v", session.ID, err)
	}

	roles, err := s.userRepo.GetUserRoles(ctx, user.ID)
	if err != nil {
		return nil, fmt.Errorf("failed to retrieve user roles: %w", err)
	}
	if len(roles) == 0 {
		roles = []string{model.RoleStudent}
	}

	resp := s.toUserResponse(user, roles)
	return &resp, nil
}

func (s *authService) resolveAvatarURL(avatarKey *string) *string {
	if avatarKey == nil || *avatarKey == "" {
		return nil
	}
	if s.avatarStorage != nil {
		resolved := s.avatarStorage.AvatarURL(*avatarKey)
		return &resolved
	}
	return avatarKey
}

func (s *authService) toUserResponse(user *model.User, roles []string) dto.UserResponse {
	return dto.UserResponse{
		ID:            user.ID,
		Email:         user.Email,
		Phone:         user.Phone,
		Username:      user.Username,
		FullName:      user.FullName,
		AvatarURL:     s.resolveAvatarURL(user.AvatarKey),
		Bio:           user.Bio,
		AccountStatus: string(user.AccountStatus),
		IsVerified:    user.IsVerified,
		Roles:         roles,
		LastLoginAt:   user.LastLoginAt,
		LastLoginIP:   user.LastLoginIP,
		CreatedAt:     user.CreatedAt,
		UpdatedAt:     user.UpdatedAt,
	}
}

func (s *authService) Logout(ctx context.Context, rawSessionToken string) error {
	token := strings.TrimSpace(rawSessionToken)
	if token == "" {
		return nil
	}
	tokenHash := utils.HashSessionToken(token)
	session, err := s.sessionRepo.GetByTokenHash(ctx, tokenHash)
	if err != nil {
		if errors.Is(err, repository.ErrSessionNotFound) {
			return nil
		}
		return err
	}
	return s.sessionRepo.Revoke(ctx, session.ID)
}

func (s *authService) GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]model.Session, error) {
	return s.sessionRepo.GetActiveSessionsForUser(ctx, userID)
}

func (s *authService) recordLoginAttempt(ctx context.Context, userID *uuid.UUID, identifier, ip, userAgent string, success bool, failureReason string) error {
	var cleanReason *string
	if failureReason != "" {
		trimmed := strings.TrimSpace(failureReason)
		if len(trimmed) > 100 {
			trimmed = trimmed[:100]
		}
		cleanReason = &trimmed
	}
	var uaPtr *string
	if userAgent != "" {
		uaPtr = &userAgent
	}
	ipAddr := utils.ParseIPAddress(ip)

	attempt := &model.LoginAttempt{
		UserID:        userID,
		Identifier:    identifier,
		IPAddress:     ipAddr,
		UserAgent:     uaPtr,
		Success:       success,
		FailureReason: cleanReason,
	}
	return s.loginAttemptRepo.Record(ctx, attempt)
}
