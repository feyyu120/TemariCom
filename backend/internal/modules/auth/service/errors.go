package service

import "errors"

var (
	ErrInvalidCredentials        = errors.New("invalid credentials")
	ErrAccountSuspended          = errors.New("account has been suspended, please contact support")
	ErrAccountBanned             = errors.New("account has been permanently banned")
	ErrAccountDeactivated        = errors.New("account is deactivated")
	ErrUserAlreadyExists         = errors.New("a user with this email or phone already exists")
	ErrGoogleAccountMismatch     = errors.New("this email is already linked to a different Google account")
	ErrGoogleClientNotConfigured = errors.New("google OAuth client ID is not configured")
)
