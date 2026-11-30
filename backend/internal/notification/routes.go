package notification

import (
	"time"

	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/notification/handler"
	"TemariCom/internal/notification/repository"
	"TemariCom/internal/notification/service"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the notification module, WebSocket hub, and REST + WS endpoints.
// It returns the NotificationService for other modules (such as profile connections) and a cleanup shutdown hook.
func RegisterRoutes(
	app *fiber.App,
	api fiber.Router,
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
	if app != nil {
		app.Get("/ws/notifications", notifHandler.WSUpgradeMiddleware, notifHandler.WSConnectionHandler())
	}
	api.Get("/notifications/ws", notifHandler.WSUpgradeMiddleware, notifHandler.WSConnectionHandler())

	// REST endpoints
	group := api.Group("/notifications")
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "notification",
			"status": "ok",
		})
	})
	group.Get("/", notifHandler.ListNotifications)
	group.Get("/unread-count", notifHandler.GetUnreadCount)
	group.Post("/read-all", notifHandler.MarkAllAsRead)
	group.Post("/:id/read", notifHandler.MarkAsRead)

	// Legacy singular health path alias
	api.Get("/notification/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "notification",
			"status": "ok",
		})
	})

	shutdown := func() {
		hub.Shutdown(5 * time.Second)
	}
	return notifSvc, shutdown
}
