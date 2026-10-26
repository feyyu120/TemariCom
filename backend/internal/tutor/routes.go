package tutor

import (
	authService "TemariCom/internal/auth/service"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/tutor/handler"
	"TemariCom/internal/tutor/repository"
	"TemariCom/internal/tutor/service"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RegisterRoutes initializes the repository, service, handler, and mounts tutor endpoints under /tutor
func RegisterRoutes(
	router fiber.Router,
	db *pgxpool.Pool,
	authSvc authService.AuthService,
	r2Storage *storage.R2Client,
) service.TutorService {
	repo := repository.NewTutorRepository(db)
	svc := service.NewTutorService(repo, r2Storage)
	h := handler.NewTutorHandler(svc, authSvc)

	group := router.Group("/tutor")

	// 1. Healthcheck
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "tutor",
			"status": "ok",
		})
	})

	// 2. Tutor Discovery & Search (Public)
	group.Get("/tutors", h.ListTutors)
	group.Get("/tutors/:id", h.GetTutorByID)
	group.Get("/tutors/:id/reviews", h.ListReviews)

	// 3. Tutor Profile Management (Authenticated)
	group.Get("/profile/me", h.GetMyTutorProfile)
	group.Post("/profile", h.RegisterTutorProfile)
	group.Put("/profile", h.UpdateTutorProfile)
	group.Patch("/profile/status", h.SetTutorActiveStatus)

	// 4. Tutor Reviews (Authenticated)
	group.Post("/tutors/:id/reviews", h.CreateReview)

	// 5. Booking & Tutoring Inquiries (Authenticated)
	group.Post("/tutors/:id/requests", h.CreateBookingRequest)
	group.Get("/requests/my", h.ListMyRequests)
	group.Get("/requests/:id", h.GetBookingRequest)
	group.Patch("/requests/:id/status", h.UpdateBookingStatus)

	return svc
}
