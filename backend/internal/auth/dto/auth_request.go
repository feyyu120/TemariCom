package dto

import "github.com/google/uuid"

// GoogleAuthRequest submits either an Authorization Code with PKCE code_verifier,
// or a verified Google OpenID Connect ID token.
type GoogleAuthRequest struct {
	Code         string `json:"code,omitempty"`
	CodeVerifier string `json:"code_verifier,omitempty"`
	RedirectURI  string `json:"redirect_uri,omitempty"`
	IDToken      string `json:"id_token,omitempty"`
}

// ApproveLoginRequest is used by an existing device to approve or reject a new device login request.
type ApproveLoginRequest struct {
	RequestID uuid.UUID `json:"request_id" validate:"required"`
	Approved  bool      `json:"approved"`
}

// EnableTwoStepRequest sets a password for two-step verification.
type EnableTwoStepRequest struct {
	Password string `json:"password" validate:"required,min=8,max=72"`
}

// VerifyTwoStepRequest submits the optional two-step verification password.
type VerifyTwoStepRequest struct {
	Password string `json:"password" validate:"required"`
}

// CreateRoleRequest is used by admins to define a system role.
type CreateRoleRequest struct {
	Name        string `json:"name" validate:"required,min=2,max=50"`
	Description string `json:"description,omitempty"`
}

// AssignRoleRequest is used by admins to assign a role to a user.
type AssignRoleRequest struct {
	UserID uuid.UUID `json:"user_id" validate:"required"`
	RoleID uuid.UUID `json:"role_id" validate:"required"`
}
