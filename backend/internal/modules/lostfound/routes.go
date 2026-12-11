package lostfound

import (
	"net/http"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/lostfound/handler"
	"TemariCom/internal/modules/lostfound/repository"
	"TemariCom/internal/modules/lostfound/service"
	"TemariCom/internal/platform/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the repository, service, handler, and mounts lost & found endpoints under /lost-found
func RegisterRoutes(
	router *gin.RouterGroup,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) service.LostFoundService {
	repo := repository.NewLostFoundRepository(db)
	svc := service.NewLostFoundService(repo, r2Storage)
	h := handler.NewLostFoundHandler(svc, authSvc)

	group := router.Group("/lost-found")

	// Module Health Check
	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "lostfound",
			"status": "ok",
		})
	})

	// Cloudflare R2 Image Upload (Presigned URL & Multipart fallback)
	group.POST("/upload-url", h.GenerateUploadURL)
	group.POST("/upload", h.UploadImage)

	// Lost & Found Items CRUD
	group.GET("/items", h.GetItems)
	group.GET("/items/:id", h.GetItem)
	group.POST("/items", h.CreateItem)
	group.PATCH("/items/:id", h.UpdateItem)
	group.DELETE("/items/:id", h.DeleteItem)

	return svc
}
