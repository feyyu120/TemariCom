package push_test

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"TemariCom/internal/platform/push"
)

func generateTestServiceAccountJSON(t *testing.T) []byte {
	t.Helper()

	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("generate rsa key: %v", err)
	}
	pkcs8Bytes, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		t.Fatalf("marshal pkcs8 key: %v", err)
	}
	pemBytes := pem.EncodeToMemory(&pem.Block{
		Type:  "PRIVATE KEY",
		Bytes: pkcs8Bytes,
	})

	payload, err := json.Marshal(map[string]string{
		"type":         "service_account",
		"project_id":   "temaricom-test",
		"private_key":  string(pemBytes),
		"client_email": "fcm-test@temaricom-test.iam.gserviceaccount.com",
	})
	if err != nil {
		t.Fatalf("marshal service account json: %v", err)
	}
	return payload
}

func TestFCMSender_OAuthCacheAndSendSuccess(t *testing.T) {
	var oauthCalls atomic.Int32
	var fcmCalls atomic.Int32

	oauthSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		oauthCalls.Add(1)
		if err := r.ParseForm(); err != nil {
			t.Fatalf("parse oauth form: %v", err)
		}
		if got := r.FormValue("grant_type"); got != "urn:ietf:params:oauth:grant-type:jwt-bearer" {
			t.Fatalf("unexpected grant_type: %q", got)
		}
		if got := r.FormValue("assertion"); got == "" {
			t.Fatalf("expected non-empty jwt assertion")
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"access_token": "oauth-access-token-1",
			"expires_in":   3600,
			"token_type":   "Bearer",
		})
	}))
	defer oauthSrv.Close()

	fcmSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fcmCalls.Add(1)
		if got := r.Header.Get("Authorization"); got != "Bearer oauth-access-token-1" {
			t.Fatalf("unexpected authorization header: %q", got)
		}
		var req struct {
			Message struct {
				Token        string            `json:"token"`
				Notification map[string]string `json:"notification"`
				Data         map[string]string `json:"data"`
			} `json:"message"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Fatalf("decode fcm body: %v", err)
		}
		if req.Message.Token != "device-fcm-token-1" {
			t.Fatalf("unexpected device token: %q", req.Message.Token)
		}
		if req.Message.Data["type"] != "direct_chat" {
			t.Fatalf("unexpected data payload: %+v", req.Message.Data)
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"name":"projects/temaricom-test/messages/1"}`))
	}))
	defer fcmSrv.Close()

	saJSON := generateTestServiceAccountJSON(t)
	encoded := base64.StdEncoding.EncodeToString(saJSON)

	sender, err := push.NewFCMSenderFromConfig(encoded, "", push.WithEndpoints(oauthSrv.URL, fcmSrv.URL))
	if err != nil {
		t.Fatalf("NewFCMSenderFromConfig failed: %v", err)
	}
	if sender == nil {
		t.Fatalf("expected non-nil sender")
	}

	msg := push.Message{
		Token:     "device-fcm-token-1",
		Title:     "Abebe",
		Body:      "Hey there!",
		ChannelID: "chat",
		Data: map[string]string{
			"type":            "direct_chat",
			"conversation_id": "conv-123",
		},
	}

	if err := sender.Send(context.Background(), msg); err != nil {
		t.Fatalf("first Send failed: %v", err)
	}
	if err := sender.Send(context.Background(), msg); err != nil {
		t.Fatalf("second Send failed: %v", err)
	}

	if oauthCalls.Load() != 1 {
		t.Fatalf("expected cached oauth token (1 call), got %d", oauthCalls.Load())
	}
	if fcmCalls.Load() != 2 {
		t.Fatalf("expected 2 fcm send calls, got %d", fcmCalls.Load())
	}
}

func TestFCMSender_UnregisteredTokenError(t *testing.T) {
	oauthSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"access_token": "oauth-access-token-2",
			"expires_in":   3600,
		})
	}))
	defer oauthSrv.Close()

	fcmSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte(`{
			"error": {
				"code": 404,
				"message": "Requested entity was not found.",
				"status": "NOT_FOUND",
				"details": [{"@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", "errorCode": "UNREGISTERED"}]
			}
		}`))
	}))
	defer fcmSrv.Close()

	sender, err := push.NewFCMSenderFromJSON(generateTestServiceAccountJSON(t), push.WithEndpoints(oauthSrv.URL, fcmSrv.URL))
	if err != nil {
		t.Fatalf("NewFCMSenderFromJSON failed: %v", err)
	}

	err = sender.Send(context.Background(), push.Message{
		Token: "dead-token",
		Title: "Ping",
		Body:  "Test",
	})
	if !errors.Is(err, push.ErrUnregisteredToken) {
		t.Fatalf("expected ErrUnregisteredToken, got %v", err)
	}
}
