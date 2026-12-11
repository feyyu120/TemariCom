package institution

import (
	"net/http"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/institution/handler"
	"TemariCom/internal/modules/institution/repository"
	"TemariCom/internal/modules/institution/service"
	"TemariCom/internal/platform/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the repository, service, handler, and mounts institution endpoints under /institutions.
func RegisterRoutes(
	router *gin.RouterGroup,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) service.InstitutionService {
	repo := repository.NewInstitutionRepository(db)
	svc := service.NewInstitutionService(repo, r2Storage)
	h := handler.NewInstitutionHandler(svc, authSvc)

	// 1. Institutions Route Group
	group := router.Group("/institutions")

	// Module Health Check
	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "institution",
			"status": "ok",
		})
	})

	// Cloudflare R2 Logo Upload
	group.POST("/upload-url", h.GenerateUploadURL)
	group.POST("/upload", h.UploadLogo)

	// Institutions CRUD (wildcards unified to :id for Gin httprouter compatibility)
	group.GET("", h.GetInstitutions)
	group.GET("/:id", h.GetInstitution)
	group.POST("", h.CreateInstitution)
	group.PATCH("/:id", h.UpdateInstitution)
	group.DELETE("/:id", h.DeleteInstitution)

	// Departments under an Institution
	group.GET("/:id/departments", h.GetDepartments)
	group.POST("/:id/departments", h.CreateDepartment)

	// 2. Direct Department Route Group
	deptGroup := router.Group("/departments")
	deptGroup.GET("/:id", h.GetDepartment)
	deptGroup.PATCH("/:id", h.UpdateDepartment)
	deptGroup.DELETE("/:id", h.DeleteDepartment)

	return svc
}
