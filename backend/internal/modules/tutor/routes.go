package tutor

import (
	"net/http"

	authService "TemariCom/internal/modules/auth/service"
	"TemariCom/internal/modules/tutor/handler"
	"TemariCom/internal/modules/tutor/repository"
	"TemariCom/internal/modules/tutor/service"
	"TemariCom/internal/platform/storage"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the repository, service, handler, and mounts tutor endpoints under /tutor
func RegisterRoutes(
	router *gin.RouterGroup,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) service.TutorService {
	repo := repository.NewTutorRepository(db)
	svc := service.NewTutorService(repo, r2Storage)
	h := handler.NewTutorHandler(svc, authSvc)

	group := router.Group("/tutor")

	// 1. Healthcheck
	group.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"module": "tutor",
			"status": "ok",
		})
	})

	// 2. Tutor Discovery & Search (Public)
	group.GET("/tutors", h.ListTutors)
	group.GET("/tutors/:id", h.GetTutorByID)
	group.GET("/tutors/:id/reviews", h.ListReviews)

	// 3. Tutor Profile Management (Authenticated)
	group.GET("/profile/me", h.GetMyTutorProfile)
	group.POST("/profile", h.RegisterTutorProfile)
	group.PUT("/profile", h.UpdateTutorProfile)
	group.PATCH("/profile/status", h.SetTutorActiveStatus)

	// 4. Tutor Reviews (Authenticated)
	group.POST("/tutors/:id/reviews", h.CreateReview)

	// 5. Booking & Tutoring Inquiries (Authenticated)
	group.POST("/tutors/:id/requests", h.CreateBookingRequest)
	group.GET("/requests/my", h.ListMyRequests)
	group.GET("/requests/:id", h.GetBookingRequest)
	group.PATCH("/requests/:id/status", h.UpdateBookingStatus)

	return svc
}
