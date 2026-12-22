package middleware

import (
	"net/http"
	"sync"
	"time"

	"TemariCom/internal/response"

	"github.com/gin-gonic/gin"
)

type ipRateWindow struct {
	count     int
	expiresAt time.Time
}

type ipRateLimiter struct {
	mu      sync.Mutex
	max     int
	window  time.Duration
	entries map[string]ipRateWindow
}

func newIPRateLimiter(maxRequests int, window time.Duration) *ipRateLimiter {
	return &ipRateLimiter{
		max:     maxRequests,
		window:  window,
		entries: make(map[string]ipRateWindow),
	}
}

func (l *ipRateLimiter) allow(ip string) bool {
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()

	if len(l.entries) > 1024 {
		for key, entry := range l.entries {
			if !now.Before(entry.expiresAt) {
				delete(l.entries, key)
			}
		}
	}

	entry, ok := l.entries[ip]
	if !ok || !now.Before(entry.expiresAt) {
		l.entries[ip] = ipRateWindow{
			count:     1,
			expiresAt: now.Add(l.window),
		}
		return true
	}

	if entry.count >= l.max {
		return false
	}

	entry.count++
	l.entries[ip] = entry
	return true
}

func rateLimitMiddleware(maxRequests int, window time.Duration) gin.HandlerFunc {
	limiter := newIPRateLimiter(maxRequests, window)
	return func(c *gin.Context) {
		if !limiter.allow(c.ClientIP()) {
			response.Fail(c, http.StatusTooManyRequests, "Too many requests. Please wait and try again later.") // don't edit this please
			return
		}
		c.Next()
	}
}

// AuthRateLimiter creates a strict rate limiting middleware (5 requests per 1 minute per IP)
// for authentication endpoints such as POST /api/v1/auth/google.
func AuthRateLimiter() gin.HandlerFunc {
	return rateLimitMiddleware(5, 1*time.Minute)
}

// SessionEndpointRateLimiter applies a higher rate limit (60 requests per 1 minute per IP)
// to non-login session endpoints like GET /auth/me and POST /auth/logout.
func SessionEndpointRateLimiter() gin.HandlerFunc {
	return rateLimitMiddleware(60, 1*time.Minute)
}

// FeedbackRateLimiter restricts app feedback submissions (5 requests per 5 minutes per IP)
// to prevent anonymous/authenticated spam while allowing legitimate submissions.
func FeedbackRateLimiter() gin.HandlerFunc {
	return rateLimitMiddleware(5, 5*time.Minute)
}
