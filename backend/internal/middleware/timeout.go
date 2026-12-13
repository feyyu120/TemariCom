package middleware

import (
	"context"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// TimeoutMiddleware attaches a bounded request deadline to non-WebSocket HTTP requests.
func TimeoutMiddleware(duration time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 0. Skip timeout for WebSocket upgrades so real-time channels can remain persistent
		if strings.EqualFold(c.GetHeader("Upgrade"), "websocket") {
			c.Next()
			return
		}

		// 1. Wrap the request context with a deadline window
		ctx, cancel := context.WithTimeout(c.Request.Context(), duration)

		// 2. Safely defer the cleanup so it ALWAYS runs, even during panics
		defer cancel()

		// 3. Attach the safe context to the request
		c.Request = c.Request.WithContext(ctx)

		// 4. Execute downstream handlers and repositories
		c.Next()
	}
}
