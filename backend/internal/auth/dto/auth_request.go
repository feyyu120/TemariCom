package dto

import "github.com/google/uuid"

// RegisterRequest holds data required to register a new user.
type RegisterRequest struct {
	Email    string `json:"email" validate:"required,email"`
	Username string `json:"username" validate:"required,alphanum,min=3,max=50"`
	Password string `json:"password" validate:"required,min=8,max=72"`
	Phone    string `json:"phone" validate:"required,min=7,max=20"`
}

// LoginRequest holds credentials to authenticate a user.
// Identifier can be an email, phone number, or username.
type LoginRequest struct {
	Identifier string `json:"identifier" validate:"required"`
	Password   string `json:"password" validate:"required"`
}

// RefreshTokenRequest holds a refresh token to obtain a new access token.
type RefreshTokenRequest struct {
	RefreshToken string `json:"refresh_token" validate:"required"`
}

// ForgotPasswordRequest holds the identifier to trigger a password reset email/SMS.
type ForgotPasswordRequest struct {
	Identifier string `json:"identifier" validate:"required"`
}

// ResetPasswordRequest holds the reset token and the new password.
type ResetPasswordRequest struct {
	Token       string `json:"token" validate:"required"`
	NewPassword string `json:"new_password" validate:"required,min=8,max=72"`
}

// ChangePasswordRequest holds user's old password and the new replacement password.
type ChangePasswordRequest struct {
	CurrentPassword string `json:"current_password" validate:"required"`
	NewPassword     string `json:"new_password" validate:"required,min=8,max=72"`
}

// VerifyEmailRequest holds the token sent to the user's email.
type VerifyEmailRequest struct {
	Token string `json:"token" validate:"required"`
}

// // VerifyPhoneRequest holds the OTP verification code for a phone number.
// type VerifyPhoneRequest struct {
// 	Phone string `json:"phone" validate:"required"`
// 	Code  string `json:"code" validate:"required,len=6"`
// }

// CreateRoleRequest is used by admins to create a new role.
type CreateRoleRequest struct {
	Name        string `json:"name" validate:"required,min=2,max=50"`
	Description string `json:"description,omitempty"`
}

// AssignRoleRequest is used by admins to assign a role to a user.
type AssignRoleRequest struct {
	UserID uuid.UUID `json:"user_id" validate:"required"`
	RoleID uuid.UUID `json:"role_id" validate:"required"`
}
