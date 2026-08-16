package middleware

import (
	"context"
	"time"

	"github.com/gofiber/fiber/v3"
)

// TimeoutMiddleware automatically adds a safeguard window to every request
func TimeoutMiddleware(duration time.Duration) fiber.Handler {
	return func(c fiber.Ctx) error {
		// ⏱️ Pass 'c' directly because fiber.Ctx is now a valid context.Context!
		ctx, cancel := context.WithTimeout(c, duration)
		defer cancel()
		c.SetContext(ctx)

		// Move to the next handler/route safely
		return c.Next()
	}
}
