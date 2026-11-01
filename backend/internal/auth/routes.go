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

	// Service
	authService := service.NewAuthService(
		userRepo,
		sessionRepo,
		loginAttemptRepo,
		r2Storage,
		googleClientID,
		googleClientSecret,
	)

	// Handler
	authHandler := handler.NewAuthHandler(authService)

	group := router.Group("/auth")

	// Rate Limiting Middleware: protect auth endpoints from brute-force/abuse
	group.Use(middleware.AuthRateLimiter())

	// Health check
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "auth",
			"status": "ok",
		})
	})

	// Routes
	group.Post("/google", authHandler.GoogleAuth)
	group.Get("/me", authHandler.Me)
	group.Post("/logout", authHandler.Logout)

	return authService
}
