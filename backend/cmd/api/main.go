package main

import (
	"log"

	"github.com/gofiber/fiber/v3"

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
	api := app.Group("/api/v1")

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

	log.Fatal(app.Listen(":8080"))
	
}
