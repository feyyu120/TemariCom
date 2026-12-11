package server

import (
	"context"
	"log"
	"net/http"
	_ "net/http/pprof"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"TemariCom/internal/config"
	"TemariCom/internal/middleware"
	"TemariCom/internal/modules/auth"
	"TemariCom/internal/modules/chat"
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
	pprofSrv     *http.Server
	shutdownOnce sync.Once
}

// New constructs the Gin HTTP engine, applies global middlewares and security settings,
// and wires every domain module under /api/v1.
func New(cfg *config.Config, db *pgxpool.Pool, r2Storage *storage.R2Client) *Server {
	if cfg == nil {
		cfg = &config.Config{
			AppEnv:      "development",
			Port:        "3000",
			ProxyHeader: "X-Forwarded-For",
		}
	}

	if cfg.IsProduction() {
		gin.SetMode(gin.ReleaseMode)
	}
	gin.SetMode(gin.ReleaseMode)
	router := gin.New()

	// Configure explicit reverse-proxy trust (disabled by default to block IP header spoofing).
	if len(cfg.TrustedProxies) > 0 || cfg.TrustPrivateProxies {
		trusted := make([]string, 0, len(cfg.TrustedProxies)+7)
		trusted = append(trusted, cfg.TrustedProxies...)
		if cfg.TrustPrivateProxies {
			trusted = append(
				trusted,
				"127.0.0.0/8",
				"::1/128",
				"10.0.0.0/8",
				"172.16.0.0/12",
				"192.168.0.0/16",
				"169.254.0.0/16",
				"fe80::/10",
			)
		}
		if err := router.SetTrustedProxies(trusted); err != nil {
			log.Printf("[Warning] Failed to apply trusted proxies: %v", err)
		}
		proxyHeader := cfg.ProxyHeader
		if proxyHeader == "" {
			proxyHeader = "X-Forwarded-For"
		}
		router.RemoteIPHeaders = []string{proxyHeader}
	} else {
		_ = router.SetTrustedProxies(nil)
	}

	// 1. Recover Middleware (Safety shield against unhandled panics)
	router.Use(middleware.Recover(!cfg.IsProduction()))

	// 2. CORS: explicit allowlist in production; configurable fallback only in non-production
	corsCfg := cors.Config{
		AllowHeaders: []string{"Origin", "Content-Type", "Accept", "Authorization", "User-Agent"},
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"},
	}
	if len(cfg.CORSAllowedOrigins) == 0 {
		corsCfg.AllowAllOrigins = true
		log.Println("[Warning] CORS_ALLOWED_ORIGINS not set in non-production mode; allowing all origins")
	} else {
		corsCfg.AllowOrigins = cfg.CORSAllowedOrigins
	}
	router.Use(cors.New(corsCfg))

	// 3. Global request body bound (55MB max) & centralized error handling
	router.Use(middleware.MaxBodyBytes(55 * 1024 * 1024))
	router.Use(middleware.ErrorHandler())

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

	// 6. Register module routes
	authSvc := auth.RegisterRoutes(api, db, r2Storage, cfg)
	notifSvc, shutdownNotifHub := notification.RegisterRoutes(router, api, db, authSvc, r2Storage)
	profile.RegisterRoutes(api, db, authSvc, r2Storage, notifSvc)
	chat.RegisterRoutes(router, api, db, authSvc, r2Storage)
	lostfound.RegisterRoutes(api, db, authSvc, r2Storage)
	institution.RegisterRoutes(api, db, authSvc, r2Storage)
	post.RegisterRoutes(api, db, authSvc, r2Storage)
	tutor.RegisterRoutes(api, db, authSvc, r2Storage)

	return &Server{
		Engine:           router,
		cfg:              cfg,
		shutdownNotifHub: shutdownNotifHub,
	}
}

// ListenAndServe starts optional local profiling, installs OS signal handlers,
// and blocks serving HTTP requests until shutdown.
func (s *Server) ListenAndServe() error {
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = s.Shutdown(ctx)
	}()

	s.startPprofIfEnabled()

	port := s.cfg.Port
	if port == "" {
		port = "3000"
	}

	httpSrv := &http.Server{
		Addr:         ":" + port,
		Handler:      s.Engine,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  60 * time.Second,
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

// Shutdown gracefully stops the WebSocket hub, optional pprof server, and HTTP server.
func (s *Server) Shutdown(ctx context.Context) error {
	var shutdownErr error
	s.shutdownOnce.Do(func() {
		if s.shutdownNotifHub != nil {
			s.shutdownNotifHub()
		}

		s.mu.Lock()
		pprofSrv := s.pprofSrv
		httpSrv := s.httpSrv
		s.mu.Unlock()

		if pprofSrv != nil {
			_ = pprofSrv.Shutdown(ctx)
		}
		if httpSrv != nil {
			shutdownErr = httpSrv.Shutdown(ctx)
		}
	})
	return shutdownErr
}

func (s *Server) startPprofIfEnabled() {
	if !s.cfg.EnablePprof || s.cfg.IsProduction() {
		return
	}

	pprofSrv := &http.Server{
		Addr:              "127.0.0.1:6060",
		ReadHeaderTimeout: 5 * time.Second,
	}
	s.mu.Lock()
	s.pprofSrv = pprofSrv
	s.mu.Unlock()

	go func() {
		log.Println("pprof server listening on http://127.0.0.1:6060/debug/pprof/")
		if err := pprofSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Printf("[Warning] pprof server failed: %v", err)
		}
	}()
}
