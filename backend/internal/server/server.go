package server

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"TemariCom/internal/config"
	"TemariCom/internal/middleware"
	"TemariCom/internal/modules/auth"
	"TemariCom/internal/modules/chat"
	"TemariCom/internal/modules/feedback"
	"TemariCom/internal/modules/institution"
	"TemariCom/internal/modules/lostfound"
	"TemariCom/internal/modules/notification"
	"TemariCom/internal/modules/post"
	"TemariCom/internal/modules/profile"
	"TemariCom/internal/modules/tutor"
	"TemariCom/internal/platform/storage"

	"github.com/gin-contrib/cors"
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Server encapsulates the configured Gin HTTP engine and runtime lifecycle hooks.
type Server struct {
	Engine           *gin.Engine
	cfg              *config.Config
	shutdownNotifHub func()

	mu           sync.Mutex
	httpSrv      *http.Server
	shutdownOnce sync.Once
}

// New constructs the Gin HTTP engine, applies global middlewares and security settings,
// and wires every domain module under /api/v1.
func New(cfg *config.Config, db *pgxpool.Pool, r2Storage *storage.R2Client) *Server {
	if cfg == nil {
		cfg = &config.Config{
			AppEnv: "development",
			Port:   "3000",
		}
	}

	if cfg.IsProduction() {
		gin.SetMode(gin.ReleaseMode)
	}
	gin.SetMode(gin.ReleaseMode)
	router := gin.New()

	// Disable proxy header trust so ClientIP uses the direct peer address.
	_ = router.SetTrustedProxies(nil)

	// 1. Recover Middleware (Safety shield against unhandled panics)
	router.Use(middleware.Recover(!cfg.IsProduction()))

	// 2. CORS: use normalized CORS_ALLOWED_ORIGINS from config, defaulting safely to TemariCom's origin.
	router.Use(cors.New(buildCORSConfig(cfg)))

	// 3. Global request body bound (55MB max) & centralized error handling
	router.Use(middleware.MaxBodyBytes(55 * 1024 * 1024))
	router.Use(middleware.ErrorHandler())

	// //check headers
	// router.Use(middleware.StrictAllowedHeaders(
	// 	[]string{
	// 		"Accept",
	// 		"Accept-Encoding",
	// 		"Accept-Language",
	// 		"Authorization",
	// 		"Connection",
	// 		"Content-Length",
	// 		"Content-Type",
	// 		"Origin",
	// 		"User-Agent",

	// 		// Include Cloudflare headers if proxied through Cloudflare!
	// 		"Cf-Connecting-Ip",
	// 		"Cf-Ipcountry",
	// 		"Cf-Ipcity",
	// 		"Cf-Ray",
	// 		"Cf-Visitor",
	// 		"X-Forwarded-For",
	// 		"X-Forwarded-Proto",
	// 	}))
	// 4. Compression (skip WebSocket upgrade paths so http.Hijacker remains intact)
	router.Use(gzip.Gzip(
		gzip.BestSpeed,
		gzip.WithExcludedPaths([]string{
			"/ws/chat",
			"/ws/notifications",
			"/api/v1/chat/ws",
			"/api/v1/notifications/ws",
		}),
	))

	// 5. API v1 Route Group
	api := router.Group("/api/v1")
	api.Use(gin.Logger())
	api.Use(middleware.TimeoutMiddleware(15 * time.Second)) // Adequate time for outbound Google OIDC verification, network latency & DB operations

	api.GET("/ping", func(c *gin.Context) {
		allHeaders := c.Request.Header
		header := c.GetHeader("Secure-Key")
		if header == "request" {
			c.JSON(http.StatusOK, gin.H{
				"msg":     "accessed",
				"headers": allHeaders,
			})
			return
		}
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "unathorized",
		})
	})
	// 6. Register module routes
	authSvc := auth.RegisterRoutes(api, db, r2Storage, cfg)
	notifSvc, shutdownNotifHub := notification.RegisterRoutes(router, api, db, authSvc, r2Storage)
	profile.RegisterRoutes(api, db, authSvc, r2Storage, notifSvc)
	chat.RegisterRoutes(router, api, db, authSvc, r2Storage)
	lostfound.RegisterRoutes(api, db, authSvc, r2Storage)
	institution.RegisterRoutes(api, db, authSvc, r2Storage)
	post.RegisterRoutes(api, db, authSvc, r2Storage)
	tutor.RegisterRoutes(api, db, authSvc, r2Storage)
	feedback.RegisterRoutes(api, db, authSvc)

	return &Server{
		Engine:           router,
		cfg:              cfg,
		shutdownNotifHub: shutdownNotifHub,
	}
}

// ListenAndServe installs OS signal handlers and blocks serving HTTP requests until shutdown.
func (s *Server) ListenAndServe() error {
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = s.Shutdown(ctx)
	}()

	port := s.cfg.Port
	if port == "" {
		port = "3000"
	}

	httpSrv := &http.Server{
		Addr:              ":" + port,
		ReadHeaderTimeout: 5 * time.Second,
		Handler:           s.Engine,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	s.mu.Lock()
	s.httpSrv = httpSrv
	s.mu.Unlock()

	log.Printf("TemariCom backend starting on port %s...", port)

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(sigCh)

	stopSignalWatcher := make(chan struct{})
	defer close(stopSignalWatcher)

	go func() {
		select {
		case <-sigCh:
			log.Println("Shutdown signal received; draining notification hub and HTTP server...")
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_ = s.Shutdown(ctx)
		case <-stopSignalWatcher:
		}
	}()

	err := httpSrv.ListenAndServe()
	if err != nil && err != http.ErrServerClosed {
		return err
	}
	return nil
}

// Shutdown gracefully stops the WebSocket hub and HTTP server.
func (s *Server) Shutdown(ctx context.Context) error {
	var shutdownErr error
	s.shutdownOnce.Do(func() {
		if s.shutdownNotifHub != nil {
			s.shutdownNotifHub()
		}

		s.mu.Lock()
		httpSrv := s.httpSrv
		s.mu.Unlock()

		if httpSrv != nil {
			shutdownErr = httpSrv.Shutdown(ctx)
		}
	})
	return shutdownErr
}

const defaultCORSOrigin = "https://www.temaricom.tech"

func buildCORSConfig(cfg *config.Config) cors.Config {
	corsCfg := cors.Config{
		AllowHeaders: []string{"Origin", "Content-Type", "Accept", "Authorization", "User-Agent"},
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"},
	}

	origins := config.NormalizeCORSOrigins(cfg.CORSAllowedOrigins)
	if cfg.IsProduction() {
		filtered := make([]string, 0, len(origins))
		for _, origin := range origins {
			if origin != "*" {
				filtered = append(filtered, origin)
			}
		}
		origins = filtered
	}

	if len(origins) == 0 {
		origins = []string{defaultCORSOrigin}
		log.Printf("[Warning] CORS_ALLOWED_ORIGINS not set; defaulting to %s", defaultCORSOrigin)
	}

	corsCfg.AllowOrigins = origins
	return corsCfg
}
