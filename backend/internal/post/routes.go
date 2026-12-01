package post

import (
	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/post/handler"
	"TemariCom/internal/post/repository"
	"TemariCom/internal/post/service"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the repository, service, handler, and mounts post endpoints under /posts.
func RegisterRoutes(
	router fiber.Router,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) service.PostService {
	repo := repository.NewPostRepository(db)
	svc := service.NewPostService(repo, r2Storage)
	h := handler.NewPostHandler(svc, authSvc)

	group := router.Group("/posts")

	// Static routes registered before /:id so path params do not shadow them.
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "post",
			"status": "ok",
		})
	})
	group.Get("/subjects", h.GetSubjects)
	group.Post("/upload-url", h.GenerateUploadURL)
	group.Post("/upload", h.UploadDirect)
	group.Post("/comments/:id/like", h.ToggleCommentLike)

	// Posts CRUD & interactions
	group.Get("/", h.ListPosts)
	group.Post("/", h.CreatePost)
	group.Get("/:id", h.GetPost)
	group.Patch("/:id", h.UpdatePost)
	group.Delete("/:id", h.DeletePost)
	group.Post("/:id/like", h.ToggleLike)
	group.Post("/:id/bookmark", h.ToggleBookmark)
	group.Get("/:id/comments", h.ListComments)
	group.Post("/:id/comments", h.CreateComment)

	return svc
}
