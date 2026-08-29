package service

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"TemariCom/internal/auth/dto"
	"TemariCom/internal/auth/model"
	"TemariCom/internal/auth/repository"
	"TemariCom/pkg/utils"
)

type AuthService interface {
	Register(ctx context.Context, req dto.RegisterRequest) (*dto.UserResponse, error)
}

type authService struct {
	userRepo repository.UserRepository
}

func NewAuthService(userRepo repository.UserRepository) AuthService {
	return &authService{userRepo: userRepo}
}

func (s *authService) Register(ctx context.Context, req dto.RegisterRequest) (*dto.UserResponse, error) {
	// 1. Sanitize and normalize input
	email := strings.ToLower(strings.TrimSpace(req.Email))
	username := strings.TrimSpace(req.Username)
	phone := strings.TrimSpace(req.Phone)
	password := req.Password

	// 2. Hash password using pkg/utils
	passwordHash, err := utils.HashPassword(password)
	if err != nil {
		return nil, fmt.Errorf("failed to hash password: %w", err)
	}

	// 3. Construct domain entity
	userToCreate := &model.User{
		Email:         email,
		Username:      username,
		Phone:         phone,
		PasswordHash:  passwordHash,
		AccountStatus: model.AccountStatusPending,
		EmailVerified: model.EmailVerifiedNo,
	}

	// 4. Persist user via repository
	createdUser, err := s.userRepo.Create(ctx, userToCreate)
	if err != nil {
		if errors.Is(err, repository.ErrDuplicateEmail) ||
			errors.Is(err, repository.ErrDuplicateUsername) ||
			errors.Is(err, repository.ErrDuplicatePhone) {
			return nil, err
		}
		return nil, fmt.Errorf("could not complete user registration: %w", err)
	}

	// 5. Return safe DTO
	return &dto.UserResponse{
		ID:            createdUser.ID,
		Email:         createdUser.Email,
		Username:      createdUser.Username,
		Phone:         createdUser.Phone,
		EmailVerified: string(createdUser.EmailVerified),
		AccountStatus: string(createdUser.AccountStatus),
		LastLoginAt:   createdUser.LastLoginAt,
		CreatedAt:     createdUser.CreatedAt,
	}, nil
}
