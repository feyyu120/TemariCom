package feedback

import (
	"net/http"

	"TemariCom/internal/middleware"
	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/feedback/handler"
	"TemariCom/internal/modules/feedback/repository"
	"TemariCom/internal/modules/feedback/service"
	"TemariCom/internal/response"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the feedback module and mounts routes under /feedback.
func RegisterRoutes(
	router *gin.RouterGroup,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
) service.FeedbackService {
	repo := repository.NewFeedbackRepository(db)
	svc := service.NewFeedbackService(repo)
	h := handler.NewFeedbackHandler(svc, authSvc)

	group := router.Group("/feedback")

	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "feedback",
			"status": "ok",
		})
	})

	group.POST("", middleware.FeedbackRateLimiter(), response.Wrap(h.SubmitFeedback))

	return svc
}
