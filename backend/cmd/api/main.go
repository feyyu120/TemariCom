package main

import (
	"context"
	"log"
	"net/http"
	_ "net/http/pprof"
	"time"

	"TemariCom/config"
	"TemariCom/internal/auth"
	"TemariCom/internal/chat"
	"TemariCom/internal/infrastructure/database"
	"TemariCom/internal/infrastructure/email"
	"TemariCom/internal/infrastructure/storage"
	"TemariCom/internal/institution"
	"TemariCom/internal/learning"
	"TemariCom/internal/lostfound"
	"TemariCom/internal/middleware"
	"TemariCom/internal/profile"
	"TemariCom/internal/tutor"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/compress"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/gofiber/fiber/v3/middleware/logger"
	"github.com/gofiber/fiber/v3/middleware/recover"
)

func main() {
	app := fiber.New()
	cfg := config.Load()

	// 1. Recover Middleware (Safety shield against unhandled panics)
	app.Use(recover.New(recover.Config{
		EnableStackTrace: true,
	}))

	// 2. CORS for mobile clients and Expo Go
	app.Use(cors.New(cors.Config{
		AllowOrigins: []string{"*"},
		AllowHeaders: []string{"Origin", "Content-Type", "Accept", "Authorization", "User-Agent"},
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"},
	}))

	// 3. Database Connection
	db, err := database.Connect(context.Background(), cfg.DBURL)
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}
	defer db.Close()

	// 4. Initialize Brevo Transactional Email Service (Optional: for platform notifications)
	var _ email.EmailService
	if cfg.BrevoAPIKey != "" {
		svc, err := email.NewBrevoEmailService(cfg.BrevoAPIKey, cfg.BrevoSenderEmail, cfg.BrevoSenderName)
		if err != nil {
			log.Printf("[Warning] Failed to initialize Brevo email service: %v", err)
		} else {
			_ = svc
			log.Printf("Brevo email service initialized successfully (Sender: %s <%s>)", cfg.BrevoSenderName, cfg.BrevoSenderEmail)
		}
	}

	// 5. Initialize Cloudflare R2 Storage Client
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

	// 6. API v1 Route Group
	api := app.Group("/api/v1")
	api.Use(logger.New())
	app.Use(compress.New(compress.Config{
		Level: compress.LevelBestSpeed,
	}))
	api.Use(middleware.TimeoutMiddleware(time.Second * 15)) // Adequate time for external email delivery, network latency & DB operations

	// registering to other packages
	authSvc := auth.RegisterRoutes(api, db, r2Storage, cfg)
	profile.RegisterRoutes(api, db, authSvc, r2Storage)
	chat.RegisterRoutes(app, api, db, authSvc, r2Storage)
	lostfound.RegisterRoutes(api, db, authSvc, r2Storage)
	institution.RegisterRoutes(api, db, authSvc, r2Storage)
	learning.RegisterRoutes(api, db, authSvc, r2Storage)
	tutor.RegisterRoutes(api, db, authSvc, r2Storage)

	// Start pprof profiling server on port 6060
	go func() {
		log.Println("pprof server listening on http://localhost:6060/debug/pprof/")
		if err := http.ListenAndServe(":6060", nil); err != nil && err != http.ErrServerClosed {
			log.Printf("[Warning] pprof server failed: %v", err)
		}
	}()

	port := cfg.Port
	log.Printf("TemariCom backend starting on port %s...", port)
	log.Fatal(app.Listen(":"+port, fiber.ListenConfig{DisableStartupMessage: true}))
}
