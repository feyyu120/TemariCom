package middleware

import (
	"log"
	"net/http"
	"runtime/debug"

	"TemariCom/internal/response"

	"github.com/gin-gonic/gin"
)

// ErrorHandler centralizes errors attached via c.Error(...) through the response package.
func ErrorHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()
		if len(c.Errors) == 0 || c.Writer.Written() {
			return
		}
		response.Error(c, c.Errors.Last().Err)
	}
}

// Recover returns panic-recovery middleware that logs internal stack traces safely without leaking details to clients.
func Recover(enableStackTrace bool) gin.HandlerFunc {
	return gin.CustomRecovery(func(c *gin.Context, recovered any) {
		if enableStackTrace {
			log.Printf("[Panic] %s %s: %v\n%s", c.Request.Method, c.Request.URL.Path, recovered, debug.Stack())
		} else {
			log.Printf("[Panic] %s %s: %v", c.Request.Method, c.Request.URL.Path, recovered)
		}
		response.Fail(c, http.StatusInternalServerError, "Internal server error")
	})
}

// MaxBodyBytes bounds incoming HTTP request bodies to prevent unbounded memory usage.
func MaxBodyBytes(limit int64) gin.HandlerFunc {
	return func(c *gin.Context) {
		if limit > 0 && c.Request != nil && c.Request.Body != nil {
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, limit)
		}
		c.Next()
	}
}
