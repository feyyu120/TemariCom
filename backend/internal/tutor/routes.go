package tutor

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router) {
	group := router.Group("/tutor")
	group.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"module": "tutor",
			"status": "ok",
		})
	})
}