package main

import (
	"context"
	"log"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/gofiber/fiber/v3/middleware/logger"

	"TemariCom/config"
	"TemariCom/internal/auth"
	"TemariCom/pkg/database"
	"TemariCom/pkg/email"
	"TemariCom/pkg/middleware"
)

func main() {
	app := fiber.New()
	cfg := config.Load()

	// Enable CORS for mobile clients and Expo Go
	app.Use(cors.New(cors.Config{
		AllowOrigins: []string{"*"},
		AllowHeaders: []string{"Origin", "Content-Type", "Accept", "Authorization", "User-Agent"},
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"},
	}))

	db, err := database.Connect(context.Background(), cfg.DBURL)
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}
	defer db.Close()

	// Initialize Resend Email Service
	var emailService email.EmailService
	if cfg.ResendAPIKey != "" {
		svc, err := email.NewResendEmailService(cfg.ResendAPIKey, cfg.ResendFromEmail)
		if err != nil {
			log.Printf("[Warning] Failed to initialize Resend email service: %v", err)
		} else {
			emailService = svc
			log.Println("Resend email service initialized successfully")
		}
	} else {
		log.Println("[Warning] RESEND_API_KEY not configured. Verification emails will be logged to console.")
	}

	api := app.Group("/api/v1")
	api.Use(logger.New())
	api.Use(middleware.TimeoutMiddleware(time.Second * 15)) // Allow adequate time for external email delivery & database operations
	auth.RegisterRoutes(api, db, emailService)

	port := cfg.Port
	log.Printf("TemariCom backend starting on port %s...", port)
	log.Fatal(app.Listen(":"+port, fiber.ListenConfig{DisableStartupMessage: true}))
}
