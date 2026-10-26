package learning

import (
	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/learning/handler"
	"TemariCom/internal/learning/repository"
	"TemariCom/internal/learning/service"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the repository, service, handler, and mounts learning endpoints under /learning
func RegisterRoutes(
	router fiber.Router,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) service.LearningService {
	repo := repository.NewLearningRepository(db)
	svc := service.NewLearningService(repo, r2Storage)
	h := handler.NewLearningHandler(svc, authSvc)

	group := router.Group("/learning")

	// Module Health Check
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "learning",
			"status": "ok",
		})
	})

	// Popular subjects query
	group.Get("/subjects", h.GetSubjects)

	// Cloudflare R2 Media Uploads
	group.Post("/upload-url", h.GenerateUploadURL)
	group.Post("/upload", h.UploadDirect)

	// Learning Materials Endpoints
	group.Get("/materials", h.ListMaterials)
	group.Get("/materials/:id", h.GetMaterial)
	group.Post("/materials", h.CreateMaterial)
	group.Patch("/materials/:id", h.UpdateMaterial)
	group.Delete("/materials/:id", h.DeleteMaterial)

	// Interaction Tracking (Likes & Bookmarks)
	group.Post("/materials/:id/like", h.ToggleLike)
	group.Post("/materials/:id/bookmark", h.ToggleBookmark)

	// Comments Endpoints
	group.Get("/materials/:id/comments", h.ListComments)
	group.Post("/materials/:id/comments", h.CreateComment)
	group.Post("/comments/:id/like", h.ToggleCommentLike)

	return svc
}
