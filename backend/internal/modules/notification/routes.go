package notification

import (
	"context"
	"net/http"
	"time"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/notification/handler"
	"TemariCom/internal/modules/notification/repository"
	"TemariCom/internal/modules/notification/service"
	"TemariCom/internal/platform/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the notification module, WebSocket hub, and REST + WS endpoints.
// It returns the NotificationService for other modules (such as profile connections) and a cleanup shutdown hook.
func RegisterRoutes(
	router *gin.Engine,
	api *gin.RouterGroup,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) (service.NotificationService, func()) {
	repo := repository.NewNotificationRepository(db)
	notifSvc := service.NewNotificationService(repo, r2Storage)
	hub := handler.NewWSHub(notifSvc)
	notifSvc.AttachHub(hub)

	notifHandler := handler.NewNotificationHandler(notifSvc, authSvc, hub)

	// WebSocket endpoints (matching chat dual-mount pattern)
	if router != nil {
		router.GET("/ws/notifications", notifHandler.WSUpgradeMiddleware, notifHandler.WSConnectionHandler())
	}
	api.GET("/notifications/ws", notifHandler.WSUpgradeMiddleware, notifHandler.WSConnectionHandler())

	// REST endpoints
	group := api.Group("/notifications")
	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "notification",
			"status": "ok",
		})
	})
	group.GET("", notifHandler.ListNotifications)
	group.GET("/unread-count", notifHandler.GetUnreadCount)
	group.POST("/read-all", notifHandler.MarkAllAsRead)
	group.POST("/:id/read", notifHandler.MarkAsRead)
	group.POST("/push-tokens", notifHandler.RegisterPushToken)
	group.DELETE("/push-tokens", notifHandler.UnregisterPushToken)

	// Legacy singular health path alias
	api.GET("/notification/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "notification",
			"status": "ok",
		})
	})

	shutdown := func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		notifSvc.Shutdown(ctx)
		hub.Shutdown(5 * time.Second)
	}
	return notifSvc, shutdown
}
