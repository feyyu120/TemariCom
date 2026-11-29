package auth

import (
	"TemariCom/config"
	"TemariCom/internal/auth/handler"
	"TemariCom/internal/auth/repository"
	"TemariCom/internal/auth/service"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/middleware"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

func RegisterRoutes(router fiber.Router, db *pgxpool.Pool, r2Storage *storage.R2Client, cfg *config.Config) service.AuthService {
	// Repositories
	userRepo := repository.NewUserRepository(db)
	sessionRepo := repository.NewSessionRepository(db)
	loginAttemptRepo := repository.NewLoginAttemptRepository(db)

	var googleClientID, googleClientSecret string
	if cfg != nil {
		googleClientID = cfg.GoogleClientID
		googleClientSecret = cfg.GoogleClientSecret
	}

	var avatarStorage service.AvatarStorage
	if r2Storage != nil {
		avatarStorage = r2Storage
	}

	// Service
	authService := service.NewAuthServiceWithOptions(
		userRepo,
		sessionRepo,
		loginAttemptRepo,
		googleClientID,
		googleClientSecret,
		service.AuthServiceOptions{
			AvatarStorage: avatarStorage,
		},
	)

	// Handler
	authHandler := handler.NewAuthHandler(authService)

	group := router.Group("/auth")

	// Health check (unthrottled)
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "auth",
			"status": "ok",
		})
	})

	// Strict login limiter on Google OIDC exchange, higher limiter on session checks & logout
	group.Post("/google", middleware.AuthRateLimiter(), authHandler.GoogleAuth)
	group.Get("/me", middleware.SessionEndpointRateLimiter(), authHandler.Me)
	group.Post("/logout", middleware.SessionEndpointRateLimiter(), authHandler.Logout)

	return authService
}
