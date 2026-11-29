package dto

import "strings"

// GoogleAuthRequest submits either an Authorization Code with PKCE code_verifier,
// or a verified Google OpenID Connect ID token.
type GoogleAuthRequest struct {
	Code         string `json:"code,omitempty" validate:"required_without=IDToken,required_with=CodeVerifier,omitempty,max=4096"`
	CodeVerifier string `json:"code_verifier,omitempty" validate:"required_with=Code,omitempty,min=43,max=128,pkce_verifier"`
	RedirectURI  string `json:"redirect_uri,omitempty" validate:"omitempty,max=2048,redirect_uri"`
	IDToken      string `json:"id_token,omitempty" validate:"required_without=Code,omitempty,max=8192"`
}

// Normalize trims surrounding whitespace on input fields before validation.
func (r *GoogleAuthRequest) Normalize() {
	r.Code = strings.TrimSpace(r.Code)
	r.CodeVerifier = strings.TrimSpace(r.CodeVerifier)
	r.RedirectURI = strings.TrimSpace(r.RedirectURI)
	r.IDToken = strings.TrimSpace(r.IDToken)
}

// LogoutRequest optionally supplies the session token when not provided in the Authorization header.
type LogoutRequest struct {
	SessionToken string `json:"session_token,omitempty" validate:"omitempty,max=512"`
}
