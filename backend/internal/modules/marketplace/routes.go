package marketplace

import (
	"net/http"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/marketplace/handler"
	"TemariCom/internal/modules/marketplace/repository"
	"TemariCom/internal/modules/marketplace/service"
	"TemariCom/internal/platform/storage"
	"TemariCom/internal/response"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the marketplace repository, service, handler, and mounts endpoints under /marketplace.
func RegisterRoutes(
	router *gin.RouterGroup,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) service.MarketplaceService {
	repo := repository.NewMarketplaceRepository(db)
	svc := service.NewMarketplaceService(repo, r2Storage)
	h := handler.NewMarketplaceHandler(svc, authSvc)

	group := router.Group("/marketplace")

	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "marketplace",
			"status": "ok",
		})
	})

	// Product photo upload
	group.POST("/upload-url", response.Wrap(h.GenerateUploadURL))
	group.POST("/upload", response.Wrap(h.UploadImage))

	// Marketplace listings CRUD
	group.GET("/items", response.Wrap(h.GetItems))
	group.GET("/items/:id", response.Wrap(h.GetItem))
	group.POST("/items", response.Wrap(h.CreateItem))
	group.PATCH("/items/:id", response.Wrap(h.UpdateItem))
	group.DELETE("/items/:id", response.Wrap(h.DeleteItem))

	return svc
}
