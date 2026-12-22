package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func StrictAllowedHeaders(allowed []string) gin.HandlerFunc {
	allowSet := make(map[string]struct{}, len(allowed))
	for _, h := range allowed {
		allowSet[http.CanonicalHeaderKey(h)] = struct{}{}
	}
	return func(c *gin.Context) {
		for name := range c.Request.Header {
			if _, ok := allowSet[name]; !ok {
				c.AbortWithStatusJSON(400, gin.H{"error": "disallowed request header: " + name})
				return
			}
		}
		c.Next()
	}
}
