package chat

import (
	"net/http"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/chat/handler"
	"TemariCom/internal/modules/chat/repository"
	"TemariCom/internal/modules/chat/service"
	"TemariCom/internal/platform/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

func RegisterRoutes(
	router *gin.Engine,
	api *gin.RouterGroup,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) {
	// 1. Initialize Clean Architecture Dependencies
	chatRepo := repository.NewChatRepository(db)
	chatSvc := service.NewChatService(chatRepo, r2Storage)
	wsHub := handler.NewWSHub()
	chatHandler := handler.NewChatHandler(chatSvc, authSvc, wsHub)

	// 2. WebSocket Real-Time Endpoints (gorilla/websocket)
	// Supports /ws/chat and /api/v1/chat/ws with ?token=<token> or Bearer auth
	if router != nil {
		router.GET("/ws/chat", chatHandler.WSUpgradeMiddleware, chatHandler.WSConnectionHandler())
	}
	api.GET("/chat/ws", chatHandler.WSUpgradeMiddleware, chatHandler.WSConnectionHandler())

	// 3. REST Endpoints under /api/v1/chat
	chatGroup := api.Group("/chat")

	// Health Check & Metrics Telemetry
	chatGroup.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "chat",
			"status": "ok",
		})
	})
	chatGroup.GET("/metrics", chatHandler.GetMetrics)

	// Conversations
	chatGroup.GET("/conversations", chatHandler.GetUserConversations)
	chatGroup.POST("/conversations/direct", chatHandler.CreateDirectChat)

	// Messages with Cursor-Based Pagination, Editing & Deletion
	chatGroup.GET("/conversations/:id/messages", chatHandler.GetMessages)
	chatGroup.POST("/conversations/:id/messages", chatHandler.SendMessage)
	chatGroup.PUT("/conversations/:id/messages/:msgId", chatHandler.EditMessage)
	chatGroup.DELETE("/conversations/:id/messages/:msgId", chatHandler.DeleteMessage)

	// Read Receipts
	chatGroup.POST("/conversations/:id/read", chatHandler.MarkAsRead)

	// User Search for Starting Chats
	chatGroup.GET("/users/search", chatHandler.SearchUsers)
}
