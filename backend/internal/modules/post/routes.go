package post

import (
	"net/http"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/post/handler"
	"TemariCom/internal/modules/post/repository"
	"TemariCom/internal/modules/post/service"
	"TemariCom/internal/platform/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the repository, service, handler, and mounts post endpoints under /posts.
func RegisterRoutes(
	router *gin.RouterGroup,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) service.PostService {
	repo := repository.NewPostRepository(db)
	svc := service.NewPostService(repo, r2Storage)
	h := handler.NewPostHandler(svc, authSvc)

	group := router.Group("/posts")

	// Static routes registered cleanly alongside /:id.
	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "post",
			"status": "ok",
		})
	})
	group.GET("/subjects", h.GetSubjects)
	group.POST("/upload-url", h.GenerateUploadURL)
	group.POST("/upload", h.UploadDirect)
	group.POST("/comments/:id/like", h.ToggleCommentLike)

	// Posts CRUD & interactions
	group.GET("", h.ListPosts)
	group.POST("", h.CreatePost)
	group.GET("/:id", h.GetPost)
	group.PATCH("/:id", h.UpdatePost)
	group.DELETE("/:id", h.DeletePost)
	group.POST("/:id/like", h.ToggleLike)
	group.POST("/:id/bookmark", h.ToggleBookmark)
	group.GET("/:id/comments", h.ListComments)
	group.POST("/:id/comments", h.CreateComment)

	return svc
}
