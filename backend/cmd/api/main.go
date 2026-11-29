package main

import (
	"context"
	"log"
	"net/http"
	_ "net/http/pprof"
	"os"
	"os/signal"
	"syscall"
	"time"

	"TemariCom/config"
	"TemariCom/internal/auth"
	"TemariCom/internal/chat"
	"TemariCom/internal/infrastructure/database"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/institution"
	"TemariCom/internal/learning"
	"TemariCom/internal/lostfound"
	"TemariCom/internal/middleware"
	"TemariCom/internal/middleware/validator"
	"TemariCom/internal/notification"
	"TemariCom/internal/profile"
	"TemariCom/internal/tutor"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/compress"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/gofiber/fiber/v3/middleware/logger"
	"github.com/gofiber/fiber/v3/middleware/recover"
)

func main() {
	cfg := config.Load()
	if err := cfg.Validate(); err != nil {
		log.Fatalf("Invalid startup configuration: %v", err)
	}

	fiberCfg := fiber.Config{
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  60 * time.Second,
		BodyLimit:    55 * 1024 * 1024, // Supports up to 50MB learning uploads; auth endpoints enforce 16KB limit
		JSONDecoder:  validator.FiberStrictJSONDecoder,
	}

	if len(cfg.TrustedProxies) > 0 || cfg.TrustPrivateProxies {
		fiberCfg.TrustProxy = true
		fiberCfg.TrustProxyConfig = fiber.TrustProxyConfig{
			Proxies:   cfg.TrustedProxies,
			Loopback:  cfg.TrustPrivateProxies,
			Private:   cfg.TrustPrivateProxies,
			LinkLocal: cfg.TrustPrivateProxies,
		}
		fiberCfg.ProxyHeader = cfg.ProxyHeader
		fiberCfg.EnableIPValidation = true
	}

	app := fiber.New(fiberCfg)

	// 1. Recover Middleware (Safety shield against unhandled panics)
	app.Use(recover.New(recover.Config{
		EnableStackTrace: !cfg.IsProduction(),
	}))

	// 2. CORS: explicit allowlist in production; configurable fallback only in non-production
	allowedOrigins := cfg.CORSAllowedOrigins
	if len(allowedOrigins) == 0 {
		allowedOrigins = []string{"*"}
		log.Println("[Warning] CORS_ALLOWED_ORIGINS not set in non-production mode; allowing all origins")
	}
	app.Use(cors.New(cors.Config{
		AllowOrigins: allowedOrigins,
		AllowHeaders: []string{"Origin", "Content-Type", "Accept", "Authorization", "User-Agent"},
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"},
	}))

	// 3. Database Connection
	db, err := database.Connect(context.Background(), cfg.DBURL)
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}
	defer db.Close()

	// 4. Initialize Cloudflare R2 Storage Client
	var r2Storage *storage.R2Client
	if cfg.R2AccountID != "" && cfg.R2AccessKeyID != "" && cfg.R2SecretAccessKey != "" {
		r2, err := storage.NewR2Client(storage.R2Config{
			AccountID:       cfg.R2AccountID,
			AccessKeyID:     cfg.R2AccessKeyID,
			SecretAccessKey: cfg.R2SecretAccessKey,
			BucketName:      cfg.R2BucketName,
			MediaBaseURL:    cfg.R2PublicDomain,
		})
		if err != nil {
			log.Fatalf("failed to initialize R2: %v", err)
		}
		r2Storage = r2
		log.Println("Cloudflare R2 storage initialized successfully")
	} else {
		log.Println("[Warning] R2 credentials not fully configured. Cloud storage disabled.")
	}

	// 5. API v1 Route Group
	app.Use(compress.New(compress.Config{
		Level: compress.LevelBestSpeed,
	}))
	api := app.Group("/api/v1")
	api.Use(logger.New())
	api.Use(middleware.TimeoutMiddleware(time.Second * 15)) // Adequate time for outbound Google OIDC verification, network latency & DB operations

	// Register module routes
	authSvc := auth.RegisterRoutes(api, db, r2Storage, cfg)
	notifSvc, shutdownNotifHub := notification.RegisterRoutes(app, api, db, authSvc, r2Storage)
	defer shutdownNotifHub()
	profile.RegisterRoutes(api, db, authSvc, r2Storage, notifSvc)
	chat.RegisterRoutes(app, api, db, authSvc, r2Storage)
	lostfound.RegisterRoutes(api, db, authSvc, r2Storage)
	institution.RegisterRoutes(api, db, authSvc, r2Storage)
	learning.RegisterRoutes(api, db, authSvc, r2Storage)
	tutor.RegisterRoutes(api, db, authSvc, r2Storage)

	// Start pprof profiling server strictly when explicitly enabled and bound to localhost
	if cfg.EnablePprof && !cfg.IsProduction() {
		go func() {
			pprofSrv := &http.Server{
				Addr:              "127.0.0.1:6060",
				ReadHeaderTimeout: 5 * time.Second,
			}
			log.Println("pprof server listening on http://127.0.0.1:6060/debug/pprof/")
			if err := pprofSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
				log.Printf("[Warning] pprof server failed: %v", err)
			}
		}()
	}

	port := cfg.Port
	log.Printf("TemariCom backend starting on port %s...", port)

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(sigCh)
	go func() {
		<-sigCh
		log.Println("Shutdown signal received; draining notification hub and HTTP server...")
		shutdownNotifHub()
		_ = app.ShutdownWithTimeout(5 * time.Second)
	}()

	if err := app.Listen(":"+port, fiber.ListenConfig{DisableStartupMessage: true}); err != nil {
		log.Fatal(err)
	}
}
