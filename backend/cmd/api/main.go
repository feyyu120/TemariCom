package main

import (
	"context"
	"log"
	"time"

	"TemariCom/config"
	"TemariCom/internal/auth"
	"TemariCom/pkg/database"
	"TemariCom/pkg/email"
	"TemariCom/pkg/middleware"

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

	// 4. Initialize Brevo Transactional Email Service
	var emailService email.EmailService
	if cfg.BrevoAPIKey != "" {
		svc, err := email.NewBrevoEmailService(cfg.BrevoAPIKey, cfg.BrevoSenderEmail, cfg.BrevoSenderName)
		if err != nil {
			log.Printf("[Warning] Failed to initialize Brevo email service: %v", err)
		} else {
			emailService = svc
			log.Printf("Brevo email service initialized successfully (Sender: %s <%s>)", cfg.BrevoSenderName, cfg.BrevoSenderEmail)
		}
	} else {
		log.Println("[Warning] BREVO_API_KEY is not configured. Verification emails will be logged to console.")
	}

	// 5. API v1 Route Group
	api := app.Group("/api/v1")
	api.Use(logger.New())
	app.Use(compress.New(compress.Config{
		Level: compress.LevelBestSpeed,
	}))
	api.Use(middleware.TimeoutMiddleware(time.Second * 15)) // Adequate time for external email delivery, network latency & DB operations

	//registering to other packages
	auth.RegisterRoutes(api, db, emailService)

	port := cfg.Port
	log.Printf("TemariCom backend starting on port %s...", port)
	log.Fatal(app.Listen(":"+port, fiber.ListenConfig{DisableStartupMessage: true}))
}
