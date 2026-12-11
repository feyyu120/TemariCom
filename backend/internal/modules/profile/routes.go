package profile

import (
	"net/http"

	authService "TemariCom/internal/modules/auth/service"
	notifService "TemariCom/internal/modules/notification/service"
	"TemariCom/internal/modules/profile/handler"
	"TemariCom/internal/modules/profile/repository"
	"TemariCom/internal/modules/profile/service"
	"TemariCom/internal/platform/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

func RegisterRoutes(
	router *gin.RouterGroup,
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
	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "profile",
			"status": "ok",
		})
	})

	// Profile endpoints
	group.GET("/me", profileHandler.GetMyProfile)
	group.PATCH("/me", profileHandler.UpdateMyProfile)
	group.DELETE("/me", profileHandler.DeleteAccount)
	group.GET("/campus/:institution_id", profileHandler.ListCampusStudents)

	// Mutual connection endpoints (must stay distinct alongside /:id)
	group.GET("/connections", profileHandler.ListConnections)
	group.GET("/connections/requests", profileHandler.ListConnectionRequests)
	group.POST("/connections/request/:id", profileHandler.SendConnectionRequest)
	group.POST("/connections/accept/:id", profileHandler.AcceptConnectionRequest)
	group.POST("/connections/decline/:id", profileHandler.DeclineConnectionRequest)
	group.DELETE("/connections/request/:id", profileHandler.CancelConnectionRequest)
	group.DELETE("/connections/:id", profileHandler.RemoveConnection)

	group.GET("/:id", profileHandler.GetUserProfile)
	group.GET("/:id/connection-status", profileHandler.GetConnectionStatus)

	// Legacy Follow / Unfollow endpoints (retained temporarily for backwards compatibility)
	group.POST("/:id/follow", profileHandler.ToggleFollow)
	group.GET("/:id/follow-status", profileHandler.GetFollowStatus)

	// Cloudflare R2 Avatar Upload (Presigned URL & Direct Multipart Upload)
	group.POST("/avatar/presign", profileHandler.GenerateAvatarUploadURL)
	group.POST("/avatar/upload-url", profileHandler.GenerateAvatarUploadURL)
	group.POST("/avatar/upload", profileHandler.UploadAvatar)
}
