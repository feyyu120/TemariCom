package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"TemariCom/internal/auth/dto"
	"TemariCom/internal/auth/model"
	"TemariCom/internal/auth/repository"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/infrastructure/utils"

	"github.com/google/uuid"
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
	r2Storage          *storage.R2Client
	httpClient         *http.Client
	googleClientID     string
	googleClientSecret string
}

func NewAuthService(
	userRepo repository.UserRepository,
	sessionRepo repository.SessionRepository,
	loginAttemptRepo repository.LoginAttemptRepository,
	r2Storage *storage.R2Client,
	googleClientID string,
	googleClientSecret string,
) AuthService {
	return &authService{
		userRepo:           userRepo,
		sessionRepo:        sessionRepo,
		loginAttemptRepo:   loginAttemptRepo,
		r2Storage:          r2Storage,
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
		googleClientID:     strings.TrimSpace(googleClientID),
		googleClientSecret: strings.TrimSpace(googleClientSecret),
	}
}

// exchangeCodeForTokens securely exchanges the Authorization Code and PKCE code_verifier with Google.
func (s *authService) exchangeCodeForTokens(ctx context.Context, code, codeVerifier, redirectURI string) (*GoogleTokenResponse, error) {
	data := url.Values{}
	data.Set("code", strings.TrimSpace(code))
	data.Set("code_verifier", strings.TrimSpace(codeVerifier))
	data.Set("client_id", s.googleClientID)
	data.Set("client_secret", s.googleClientSecret)
	data.Set("grant_type", "authorization_code")
	if strings.TrimSpace(redirectURI) != "" {
		data.Set("redirect_uri", strings.TrimSpace(redirectURI))
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://oauth2.googleapis.com/token", strings.NewReader(data.Encode()))
	if err != nil {
		return nil, fmt.Errorf("failed to create token exchange request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("network error during token exchange: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read token exchange response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		log.Printf("[AuthService.exchangeCodeForTokens] Token exchange failed (status %d): %s", resp.StatusCode, string(body))
		return nil, ErrInvalidGoogleToken
	}

	var tokenResp GoogleTokenResponse
	if err := json.Unmarshal(body, &tokenResp); err != nil {
		return nil, fmt.Errorf("failed to decode token response: %w", err)
	}

	if tokenResp.IDToken == "" {
		return nil, errors.New("no id_token returned from google token exchange")
	}

	return &tokenResp, nil
}

// verifyGoogleIDToken contacts Google's verified tokeninfo endpoint to validate the ID token cryptographically,
// and enforces signature, issuer, audience, and expiry checks.
func (s *authService) verifyGoogleIDToken(ctx context.Context, idToken string) (*GoogleTokenClaims, error) {
	cleanToken := strings.TrimSpace(idToken)
	if cleanToken == "" {
		return nil, ErrInvalidGoogleToken
	}

	tokenURL := fmt.Sprintf("https://oauth2.googleapis.com/tokeninfo?id_token=%s", url.QueryEscape(cleanToken))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, tokenURL, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to create google token verification request: %w", err)
	}

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("network error during google token verification: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		log.Printf("[AuthService.verifyGoogleIDToken] Google tokeninfo rejected token (status %d): %s", resp.StatusCode, string(body))
		return nil, ErrInvalidGoogleToken
	}

	var claims GoogleTokenClaims
	if err := json.NewDecoder(resp.Body).Decode(&claims); err != nil {
		return nil, fmt.Errorf("failed to decode google token claims: %w", err)
	}

	// 1. Mandatory Identity Fields
	if claims.Sub == "" || claims.Email == "" {
		return nil, ErrInvalidGoogleToken
	}

	// 2. Email Verified Invariant
	if claims.EmailVerified != "true" {
		return nil, ErrGoogleEmailUnverified
	}

	// 3. Issuer Validation
	if claims.Iss != "" && claims.Iss != "https://accounts.google.com" && claims.Iss != "accounts.google.com" {
		log.Printf("[AuthService.verifyGoogleIDToken] Invalid issuer: %s", claims.Iss)
		return nil, ErrInvalidGoogleToken
	}

	// 4. Audience Validation (Prevents cross-app token substitution)
	if s.googleClientID != "" && claims.Aud != "" && claims.Aud != s.googleClientID {
		log.Printf("[AuthService.verifyGoogleIDToken] Audience mismatch: expected %s, got %s", s.googleClientID, claims.Aud)
		return nil, ErrInvalidGoogleToken
	}

	// 5. Expiry Check
	if claims.Exp != "" {
		expInt, err := strconv.ParseInt(claims.Exp, 10, 64)
		if err == nil && time.Now().Unix() > expInt {
			log.Printf("[AuthService.verifyGoogleIDToken] Token expired at %d, current time %d", expInt, time.Now().Unix())
			return nil, ErrInvalidGoogleToken
		}
	}

	return &claims, nil
}

// ContinueWithGoogle implements frictionless student registration and login via Google OpenID Connect (PKCE & Direct ID token).
func (s *authService) ContinueWithGoogle(ctx context.Context, req dto.GoogleAuthRequest, ip, userAgent string) (*dto.AuthSessionResponse, error) {
	idToken := strings.TrimSpace(req.IDToken)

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

	// 2. If not found by google_id, check if existing user with matching verified email exists
	if user == nil {
		user, err = s.userRepo.GetByEmail(ctx, cleanEmail)
		if err != nil && !errors.Is(err, repository.ErrUserNotFound) {
			return nil, fmt.Errorf("failed to query user by email: %w", err)
		}

		if user != nil {
			// Existing user found by email: link their Google ID for future fast logins
			if linkErr := s.userRepo.LinkGoogleID(ctx, user.ID, googleSub); linkErr != nil {
				log.Printf("[AuthService] Warning: Failed to link google ID to existing user: %v", linkErr)
			}
			user.GoogleID = &googleSub
		}
	}

	// 3. If user still does not exist, provision a new user automatically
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
			IsVerified:    true, // Google emails are pre-verified
		}

		createdUser, createErr := s.userRepo.CreateWithRole(ctx, newUser, model.RoleStudent)
		if createErr != nil {
			_ = s.recordLoginAttempt(ctx, nil, cleanEmail, ip, userAgent, false, "Failed to provision user")
			return nil, fmt.Errorf("failed to provision user with role: %w", createErr)
		}
		user = createdUser
		log.Printf("[AuthService] Provisioned new student account via Google: %s (id: %s)", cleanEmail, user.ID)
	}

	// 4. Create authenticated session in PostgreSQL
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

	// 5. Update user last login and record successful audit log
	_ = s.userRepo.UpdateLastLogin(ctx, user.ID, ipAddr)
	_ = s.recordLoginAttempt(ctx, &user.ID, cleanEmail, ip, userAgent, true, "")

	// 6. Retrieve assigned user roles
	roles, err := s.userRepo.GetUserRoles(ctx, user.ID)
	if err != nil || len(roles) == 0 {
		roles = []string{model.RoleStudent}
	}

	return &dto.AuthSessionResponse{
		SessionToken:    rawSessionToken,
		RequiresTwoStep: false,
		User:            s.toUserResponse(user, roles),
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

// ValidateSession verifies the raw session token, updates its last_used_at timestamp, and returns the current user profile.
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

	roles, err := s.userRepo.GetUserRoles(ctx, user.ID)
	if err != nil || len(roles) == 0 {
		roles = []string{model.RoleStudent}
	}

	resp := s.toUserResponse(user, roles)
	return &resp, nil
}

func (s *authService) resolveAvatarURL(avatarKey *string) *string {
	if avatarKey == nil || *avatarKey == "" {
		return nil
	}
	if s.r2Storage != nil {
		resolved := s.r2Storage.AvatarURL(*avatarKey)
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
		return nil
	}
	return s.sessionRepo.Revoke(ctx, session.ID)
}

func (s *authService) GetActiveSessions(ctx context.Context, userID uuid.UUID) ([]model.Session, error) {
	return s.sessionRepo.GetActiveSessionsForUser(ctx, userID)
}

func (s *authService) recordLoginAttempt(ctx context.Context, userID *uuid.UUID, identifier, ip, userAgent string, success bool, failureReason string) error {
	var cleanReason *string
	if failureReason != "" {
		cleanReason = &failureReason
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
