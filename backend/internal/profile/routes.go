package profile

import (
	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/infrastructure/storage"
	notifService "TemariCom/internal/notification/service"
	"TemariCom/internal/profile/handler"
	"TemariCom/internal/profile/repository"
	"TemariCom/internal/profile/service"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

func RegisterRoutes(
	router fiber.Router,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
	notifSvc notifService.NotificationService,
) {
	// Repository
	var notifWriter repository.NotificationTxWriter
	var connNotifier service.ConnectionNotifier
	if notifSvc != nil {
		notifWriter = notifSvc
		connNotifier = notifSvc
	}
	profileRepo := repository.NewStudentProfileRepositoryWithNotifications(db, notifWriter)

	// Service
	profileService := service.NewProfileServiceWithNotifications(profileRepo, r2Storage, connNotifier)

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

	// Mutual connection endpoints (must stay registered before /:id)
	group.Get("/connections", profileHandler.ListConnections)
	group.Get("/connections/requests", profileHandler.ListConnectionRequests)
	group.Post("/connections/request/:id", profileHandler.SendConnectionRequest)
	group.Post("/connections/accept/:id", profileHandler.AcceptConnectionRequest)
	group.Post("/connections/decline/:id", profileHandler.DeclineConnectionRequest)
	group.Delete("/connections/request/:id", profileHandler.CancelConnectionRequest)
	group.Delete("/connections/:id", profileHandler.RemoveConnection)

	group.Get("/:id", profileHandler.GetUserProfile)
	group.Get("/:id/connection-status", profileHandler.GetConnectionStatus)

	// Legacy Follow / Unfollow endpoints (retained temporarily for backwards compatibility)
	group.Post("/:id/follow", profileHandler.ToggleFollow)
	group.Get("/:id/follow-status", profileHandler.GetFollowStatus)

	// Cloudflare R2 Avatar Upload (Presigned URL & Direct Multipart Upload)
	group.Post("/avatar/presign", profileHandler.GenerateAvatarUploadURL)
	group.Post("/avatar/upload-url", profileHandler.GenerateAvatarUploadURL)
	group.Post("/avatar/upload", profileHandler.UploadAvatar)
}
