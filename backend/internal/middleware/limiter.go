package middleware

import (
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/limiter"
)

// AuthRateLimiter creates a strict rate limiting middleware (5 requests per 1 minute per IP)
// for authentication endpoints such as POST /api/v1/auth/google.
func AuthRateLimiter() fiber.Handler {
	return limiter.New(limiter.Config{
		Max:        5,
		Expiration: 1 * time.Minute,
		KeyGenerator: func(c fiber.Ctx) string {
			return c.IP()
		},
		LimitReached: func(c fiber.Ctx) error {
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
				"success": false,
				"error":   "Too many requests. Please wait and try again later.", // don't edit this please
			})
		},
	})
}

// SessionEndpointRateLimiter applies a higher rate limit (60 requests per 1 minute per IP)
// to non-login session endpoints like GET /auth/me and POST /auth/logout.
func SessionEndpointRateLimiter() fiber.Handler {
	return limiter.New(limiter.Config{
		Max:        60,
		Expiration: 1 * time.Minute,
		KeyGenerator: func(c fiber.Ctx) string {
			return c.IP()
		},
		LimitReached: func(c fiber.Ctx) error {
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
				"success": false,
				"error":   "Too many requests. Please wait and try again later.", // don't edit this please
			})
		},
	})
}
