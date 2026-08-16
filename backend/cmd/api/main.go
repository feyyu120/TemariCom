package main

import (
	"log"
	"os"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/logger"

	"TemariCom/config"
	"TemariCom/internal/admin"
	"TemariCom/internal/auth"
	"TemariCom/internal/chat"
	"TemariCom/internal/chess"
	"TemariCom/internal/delivery"
	"TemariCom/internal/institution"
	"TemariCom/internal/learning"
	"TemariCom/internal/lostfound"
	"TemariCom/internal/marketplace"
	"TemariCom/internal/notification"
	"TemariCom/internal/opportunities"
	"TemariCom/internal/profile"
	"TemariCom/internal/social"
	"TemariCom/internal/tutor"
)

func main() {
	app := fiber.New()
	config.Connectdb()
	api := app.Group("/api/v1")
	api.Use(logger.New())
	auth.RegisterRoutes(api)
	profile.RegisterRoutes(api)
	institution.RegisterRoutes(api)
	learning.RegisterRoutes(api)
	tutor.RegisterRoutes(api)
	marketplace.RegisterRoutes(api)
	delivery.RegisterRoutes(api)
	lostfound.RegisterRoutes(api)
	opportunities.RegisterRoutes(api)
	social.RegisterRoutes(api)
	chat.RegisterRoutes(api)
	chess.RegisterRoutes(api)
	notification.RegisterRoutes(api)
	admin.RegisterRoutes(api)
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Fatal(app.Listen(":"+port, fiber.ListenConfig{DisableStartupMessage: true}))
}
