package auth

import (
	"TemariCom/internal/auth/handler"
	"TemariCom/internal/auth/repository"
	"TemariCom/internal/auth/service"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

func RegisterRoutes(router fiber.Router, db *pgxpool.Pool) {
	// Dependency Injection: Repository -> Service -> Handler
	userRepo := repository.NewUserRepository(db)
	authService := service.NewAuthService(userRepo)
	authHandler := handler.NewAuthHandler(authService)

	group := router.Group("/auth")

	// Health check
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "auth",
			"status": "ok",
		})
	})

	// Auth routes
	group.Post("/register", authHandler.Register)
}
