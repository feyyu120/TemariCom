package utils

import (
	"errors"
	"fmt"

	"golang.org/x/crypto/bcrypt"
)

var (
	ErrPasswordTooLong = errors.New("password exceeds maximum allowed length of 72 bytes")
)

const (
	// DefaultCost defines the bcrypt hashing cost
	DefaultCost = bcrypt.DefaultCost
	// MaxPasswordBytes is the maximum bcrypt input size (72 bytes)
	MaxPasswordBytes = 72
)

// HashPassword hashes a plaintext password using bcrypt with standard cost.
func HashPassword(password string) (string, error) {
	if len([]byte(password)) > MaxPasswordBytes {
		return "", ErrPasswordTooLong
	}

	hashedBytes, err := bcrypt.GenerateFromPassword([]byte(password), DefaultCost)
	if err != nil {
		return "", fmt.Errorf("failed to hash password: %w", err)
	}

	return string(hashedBytes), nil
}

// ComparePassword compares a hashed password with a plaintext password.
// Returns nil if passwords match, or bcrypt.ErrMismatchedHashAndPassword on mismatch.
func ComparePassword(hashedPassword, password string) error {
	return bcrypt.CompareHashAndPassword([]byte(hashedPassword), []byte(password))
}

// CheckPasswordHash returns true if the plaintext password matches the hash.
func CheckPasswordHash(hashedPassword, password string) bool {
	return ComparePassword(hashedPassword, password) == nil
}
