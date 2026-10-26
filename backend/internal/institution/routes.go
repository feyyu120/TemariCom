package institution

import (
	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/institution/handler"
	"TemariCom/internal/institution/repository"
	"TemariCom/internal/institution/service"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the repository, service, handler, and mounts institution endpoints under /institutions.
func RegisterRoutes(
	router fiber.Router,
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
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "institution",
			"status": "ok",
		})
	})

	// Cloudflare R2 Logo Upload
	group.Post("/upload-url", h.GenerateUploadURL)
	group.Post("/upload", h.UploadLogo)

	// Institutions CRUD
	group.Get("/", h.GetInstitutions)
	group.Get("/:idOrSlug", h.GetInstitution)
	group.Post("/", h.CreateInstitution)
	group.Patch("/:id", h.UpdateInstitution)
	group.Delete("/:id", h.DeleteInstitution)

	// Departments under an Institution
	group.Get("/:institutionId/departments", h.GetDepartments)
	group.Post("/:institutionId/departments", h.CreateDepartment)

	// 2. Direct Department Route Group
	deptGroup := router.Group("/departments")
	deptGroup.Get("/:id", h.GetDepartment)
	deptGroup.Patch("/:id", h.UpdateDepartment)
	deptGroup.Delete("/:id", h.DeleteDepartment)

	return svc
}
