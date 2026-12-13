package auth

import (
	"net/http"

	"TemariCom/internal/config"
	"TemariCom/internal/middleware"
	"TemariCom/internal/modules/auth/handler"
	"TemariCom/internal/modules/auth/repository"
	"TemariCom/internal/modules/auth/service"
	"TemariCom/internal/platform/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

func RegisterRoutes(router *gin.RouterGroup, db *pgxpool.Pool, r2Storage *storage.R2Client, cfg *config.Config) service.AuthService {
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
	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "auth",
			"status": "ok",
		})
	})

	// Strict login limiter on Google OIDC exchange, higher limiter on session checks & logout
	group.POST("/google", middleware.AuthRateLimiter(), authHandler.GoogleAuth)
	group.GET("/me", middleware.SessionEndpointRateLimiter(), authHandler.Me)
	group.POST("/logout", middleware.SessionEndpointRateLimiter(), authHandler.Logout)

	return authService
}
