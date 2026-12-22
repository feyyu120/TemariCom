package push

import (
	"bytes"
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
)

const (
	defaultGoogleTokenURI = "https://oauth2.googleapis.com/token"
	fcmMessagingScope     = "https://www.googleapis.com/auth/firebase.messaging"
	defaultFCMBaseURL     = "https://fcm.googleapis.com/v1"
)

// ErrUnregisteredToken indicates Firebase rejected the registration token as no longer valid.
var ErrUnregisteredToken = errors.New("fcm token is unregistered or invalid")

// Message represents a single outbound push notification.
type Message struct {
	Token     string
	Title     string
	Body      string
	ChannelID string
	Data      map[string]string
}

// Sender dispatches outbound push notifications.
type Sender interface {
	Send(ctx context.Context, msg Message) error
}

type serviceAccountCredentials struct {
	Type        string `json:"type"`
	ProjectID   string `json:"project_id"`
	PrivateKey  string `json:"private_key"`
	ClientEmail string `json:"client_email"`
	TokenURI    string `json:"token_uri"`
}

// FCMSender sends push notifications directly via Firebase Cloud Messaging HTTP v1
// using stdlib RSA JWT assertions and OAuth2 access tokens.
type FCMSender struct {
	projectID   string
	clientEmail string
	privateKey  *rsa.PrivateKey
	tokenURI    string
	fcmEndpoint string
	httpClient  *http.Client

	mu             sync.Mutex
	accessToken    string
	tokenExpiresAt time.Time
}

// Option customizes an FCMSender (primarily for tests).
type Option func(*FCMSender)

// WithHTTPClient overrides the HTTP client used for OAuth2 and FCM calls.
func WithHTTPClient(client *http.Client) Option {
	return func(s *FCMSender) {
		if client != nil {
			s.httpClient = client
		}
	}
}

// WithEndpoints overrides the OAuth2 token URI and FCM send URL.
func WithEndpoints(tokenURI, fcmSendURL string) Option {
	return func(s *FCMSender) {
		if strings.TrimSpace(tokenURI) != "" {
			s.tokenURI = strings.TrimSpace(tokenURI)
		}
		if strings.TrimSpace(fcmSendURL) != "" {
			s.fcmEndpoint = strings.TrimSpace(fcmSendURL)
		}
	}
}

// NewFCMSenderFromConfig resolves credentials from raw/base64 JSON or file path.
// If neither is configured and the default local credentials file does not exist,
// it returns (nil, nil) so non-push environments start cleanly.
func NewFCMSenderFromConfig(rawJSON, credentialsFile string, opts ...Option) (*FCMSender, error) {
	rawJSON = strings.TrimSpace(rawJSON)
	credentialsFile = strings.TrimSpace(credentialsFile)

	var jsonBytes []byte
	switch {
	case rawJSON != "":
		decoded, err := decodeServiceAccountJSON(rawJSON)
		if err != nil {
			return nil, fmt.Errorf("parse FIREBASE_SERVICE_ACCOUNT_JSON: %w", err)
		}
		jsonBytes = decoded
	case credentialsFile != "":
		data, err := os.ReadFile(credentialsFile)
		if err != nil {
			return nil, fmt.Errorf("read FIREBASE_CREDENTIALS_FILE: %w", err)
		}
		jsonBytes = data
	default:
		const defaultLocalPath = "firebase-service-account.json"
		data, err := os.ReadFile(defaultLocalPath)
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				return nil, nil
			}
			return nil, fmt.Errorf("read %s: %w", defaultLocalPath, err)
		}
		jsonBytes = data
	}

	return NewFCMSenderFromJSON(jsonBytes, opts...)
}

// NewFCMSenderFromJSON parses service account JSON bytes and returns a ready FCMSender.
func NewFCMSenderFromJSON(jsonBytes []byte, opts ...Option) (*FCMSender, error) {
	var creds serviceAccountCredentials
	if err := json.Unmarshal(jsonBytes, &creds); err != nil {
		return nil, fmt.Errorf("unmarshal firebase service account: %w", err)
	}

	creds.ProjectID = strings.TrimSpace(creds.ProjectID)
	creds.ClientEmail = strings.TrimSpace(creds.ClientEmail)
	creds.TokenURI = strings.TrimSpace(creds.TokenURI)
	if creds.ProjectID == "" {
		return nil, errors.New("firebase service account missing project_id")
	}
	if creds.ClientEmail == "" {
		return nil, errors.New("firebase service account missing client_email")
	}
	if strings.TrimSpace(creds.PrivateKey) == "" {
		return nil, errors.New("firebase service account missing private_key")
	}

	privateKey, err := parseRSAPrivateKey(creds.PrivateKey)
	if err != nil {
		return nil, err
	}

	tokenURI := creds.TokenURI
	if tokenURI == "" {
		tokenURI = defaultGoogleTokenURI
	}

	sender := &FCMSender{
		projectID:   creds.ProjectID,
		clientEmail: creds.ClientEmail,
		privateKey:  privateKey,
		tokenURI:    tokenURI,
		fcmEndpoint: fmt.Sprintf("%s/projects/%s/messages:send", defaultFCMBaseURL, creds.ProjectID),
		httpClient:  &http.Client{Timeout: 10 * time.Second},
	}
	for _, opt := range opts {
		if opt != nil {
			opt(sender)
		}
	}

	return sender, nil
}

func decodeServiceAccountJSON(raw string) ([]byte, error) {
	trimmed := strings.TrimSpace(raw)
	if strings.HasPrefix(trimmed, "{") {
		return []byte(trimmed), nil
	}
	decoded, err := base64.StdEncoding.DecodeString(trimmed)
	if err == nil && strings.HasPrefix(strings.TrimSpace(string(decoded)), "{") {
		return decoded, nil
	}
	decodedRaw, rawErr := base64.RawStdEncoding.DecodeString(trimmed)
	if rawErr == nil && strings.HasPrefix(strings.TrimSpace(string(decodedRaw)), "{") {
		return decodedRaw, nil
	}
	return nil, errors.New("credentials must be valid JSON or base64-encoded JSON")
}

func parseRSAPrivateKey(pemStr string) (*rsa.PrivateKey, error) {
	normalized := strings.ReplaceAll(strings.TrimSpace(pemStr), `\n`, "\n")
	block, _ := pem.Decode([]byte(normalized))
	if block == nil {
		return nil, errors.New("invalid PEM block in firebase private_key")
	}

	if key, err := x509.ParsePKCS8PrivateKey(block.Bytes); err == nil {
		rsaKey, ok := key.(*rsa.PrivateKey)
		if !ok {
			return nil, errors.New("firebase private_key is not RSA")
		}
		return rsaKey, nil
	}

	if rsaKey, err := x509.ParsePKCS1PrivateKey(block.Bytes); err == nil {
		return rsaKey, nil
	}

	return nil, errors.New("failed to parse RSA private_key")
}

// ProjectID returns the configured Firebase project ID.
func (s *FCMSender) ProjectID() string {
	return s.projectID
}

// Send delivers a single push notification via FCM HTTP v1.
func (s *FCMSender) Send(ctx context.Context, msg Message) error {
	token := strings.TrimSpace(msg.Token)
	if token == "" {
		return errors.New("push token is required")
	}

	bearer, err := s.getAccessToken(ctx, false)
	if err != nil {
		return err
	}

	status, bodyBytes, err := s.postFCM(ctx, bearer, msg)
	if err != nil {
		return err
	}
	if status == http.StatusUnauthorized {
		// Force-refresh once if Google invalidated the cached OAuth token early.
		bearer, err = s.getAccessToken(ctx, true)
		if err != nil {
			return err
		}
		status, bodyBytes, err = s.postFCM(ctx, bearer, msg)
		if err != nil {
			return err
		}
	}

	if status >= 200 && status < 300 {
		return nil
	}

	if isUnregisteredFCMResponse(status, bodyBytes) {
		return fmt.Errorf("%w (status %d)", ErrUnregisteredToken, status)
	}

	return fmt.Errorf("fcm HTTP %d: %s", status, strings.TrimSpace(string(bodyBytes)))
}

func (s *FCMSender) postFCM(ctx context.Context, bearer string, msg Message) (int, []byte, error) {
	type androidNotification struct {
		ChannelID string `json:"channel_id,omitempty"`
	}
	type androidConfig struct {
		Priority     string               `json:"priority,omitempty"`
		Notification *androidNotification `json:"notification,omitempty"`
	}
	type fcmNotification struct {
		Title string `json:"title,omitempty"`
		Body  string `json:"body,omitempty"`
	}
	type fcmMessage struct {
		Token        string            `json:"token"`
		Notification *fcmNotification  `json:"notification,omitempty"`
		Data         map[string]string `json:"data,omitempty"`
		Android      *androidConfig    `json:"android,omitempty"`
	}
	type sendRequest struct {
		Message fcmMessage `json:"message"`
	}

	var androidCfg *androidConfig
	if msg.ChannelID != "" {
		androidCfg = &androidConfig{
			Priority: "HIGH",
			Notification: &androidNotification{
				ChannelID: msg.ChannelID,
			},
		}
	} else {
		androidCfg = &androidConfig{Priority: "HIGH"}
	}

	var cleanData map[string]string
	if len(msg.Data) > 0 {
		cleanData = make(map[string]string, len(msg.Data))
		for k, v := range msg.Data {
			if strings.TrimSpace(k) != "" && v != "" {
				cleanData[k] = v
			}
		}
	}

	var notif *fcmNotification
	if msg.Title != "" || msg.Body != "" {
		notif = &fcmNotification{
			Title: msg.Title,
			Body:  msg.Body,
		}
	}

	payload := sendRequest{
		Message: fcmMessage{
			Token:        msg.Token,
			Notification: notif,
			Data:         cleanData,
			Android:      androidCfg,
		},
	}

	encoded, err := json.Marshal(payload)
	if err != nil {
		return 0, nil, fmt.Errorf("marshal fcm request: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.fcmEndpoint, bytes.NewReader(encoded))
	if err != nil {
		return 0, nil, fmt.Errorf("build fcm request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+bearer)
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return 0, nil, fmt.Errorf("execute fcm request: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, err := io.ReadAll(io.LimitReader(resp.Body, 16*1024))
	if err != nil {
		return resp.StatusCode, nil, fmt.Errorf("read fcm response: %w", err)
	}
	return resp.StatusCode, bodyBytes, nil
}

func (s *FCMSender) getAccessToken(ctx context.Context, forceRefresh bool) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !forceRefresh && s.accessToken != "" && time.Now().Add(2*time.Minute).Before(s.tokenExpiresAt) {
		return s.accessToken, nil
	}

	assertion, err := s.buildJWTAssertion(time.Now().UTC())
	if err != nil {
		return "", err
	}

	form := url.Values{}
	form.Set("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer")
	form.Set("assertion", assertion)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.tokenURI, strings.NewReader(form.Encode()))
	if err != nil {
		return "", fmt.Errorf("build oauth token request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("request google oauth token: %w", err)
	}
	defer resp.Body.Close()

	rawBody, err := io.ReadAll(io.LimitReader(resp.Body, 16*1024))
	if err != nil {
		return "", fmt.Errorf("read google oauth response: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("google oauth HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(rawBody)))
	}

	var tokenResp struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int64  `json:"expires_in"`
	}
	if err := json.Unmarshal(rawBody, &tokenResp); err != nil {
		return "", fmt.Errorf("decode google oauth response: %w", err)
	}
	if strings.TrimSpace(tokenResp.AccessToken) == "" {
		return "", errors.New("google oauth response missing access_token")
	}

	ttl := time.Duration(tokenResp.ExpiresIn) * time.Second
	if ttl <= 0 {
		ttl = time.Hour
	}

	s.accessToken = tokenResp.AccessToken
	s.tokenExpiresAt = time.Now().Add(ttl)
	return s.accessToken, nil
}

func (s *FCMSender) buildJWTAssertion(now time.Time) (string, error) {
	headerBytes, err := json.Marshal(map[string]string{
		"alg": "RS256",
		"typ": "JWT",
	})
	if err != nil {
		return "", fmt.Errorf("marshal jwt header: %w", err)
	}

	claimsBytes, err := json.Marshal(map[string]any{
		"iss":   s.clientEmail,
		"scope": fcmMessagingScope,
		"aud":   s.tokenURI,
		"iat":   now.Unix(),
		"exp":   now.Add(time.Hour).Unix(),
	})
	if err != nil {
		return "", fmt.Errorf("marshal jwt claims: %w", err)
	}

	signingInput := base64.RawURLEncoding.EncodeToString(headerBytes) + "." +
		base64.RawURLEncoding.EncodeToString(claimsBytes)

	digest := sha256.Sum256([]byte(signingInput))
	sig, err := rsa.SignPKCS1v15(rand.Reader, s.privateKey, crypto.SHA256, digest[:])
	if err != nil {
		return "", fmt.Errorf("sign jwt assertion: %w", err)
	}

	return signingInput + "." + base64.RawURLEncoding.EncodeToString(sig), nil
}

func isUnregisteredFCMResponse(status int, body []byte) bool {
	if status == http.StatusNotFound {
		return true
	}

	var parsed struct {
		Error struct {
			Status  string `json:"status"`
			Details []struct {
				ErrorCode string `json:"errorCode"`
			} `json:"details"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return false
	}

	if parsed.Error.Status == "NOT_FOUND" {
		return true
	}
	for _, detail := range parsed.Error.Details {
		if detail.ErrorCode == "UNREGISTERED" {
			return true
		}
	}
	return false
}
