package profile

import (
	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/profile/handler"
	"TemariCom/internal/profile/repository"
	"TemariCom/internal/profile/service"
	"TemariCom/internal/infrastructure/storage"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

func RegisterRoutes(router fiber.Router, db *pgxpool.Pool, authSvc authService.AuthService, r2Storage *storage.R2Client) {
	// Repository
	profileRepo := repository.NewStudentProfileRepository(db)

	// Service
	profileService := service.NewProfileService(profileRepo, r2Storage)

	// Handler
	profileHandler := handler.NewProfileHandler(profileService, authSvc)

	group := router.Group("/profile")

	// Health check
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "profile",
			"status": "ok",
		})
	})

	// Profile endpoints
	group.Get("/me", profileHandler.GetMyProfile)
	group.Patch("/me", profileHandler.UpdateMyProfile)
	group.Delete("/me", profileHandler.DeleteAccount)
	group.Get("/campus/:institution_id", profileHandler.ListCampusStudents)
	group.Get("/:id", profileHandler.GetUserProfile)

	// Follow / Unfollow endpoints
	group.Post("/:id/follow", profileHandler.ToggleFollow)
	group.Get("/:id/follow-status", profileHandler.GetFollowStatus)

	// Cloudflare R2 Avatar Upload (Presigned URL & Direct Multipart Upload)
	group.Post("/avatar/presign", profileHandler.GenerateAvatarUploadURL)
	group.Post("/avatar/upload-url", profileHandler.GenerateAvatarUploadURL)
	group.Post("/avatar/upload", profileHandler.UploadAvatar)
}
