package main

import (
	"context"
	"log"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/logger"

	"TemariCom/config"
	"TemariCom/internal/auth"
	"TemariCom/pkg/database"
)

func main() {
	app := fiber.New()
	cfg := config.Load()
	db, err := database.Connect(context.Background(), cfg.DBURL)
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}
	defer db.Close()

	api := app.Group("/api/v1")
	api.Use(logger.New())
	auth.RegisterRoutes(api)

	port := cfg.Port

	log.Fatal(app.Listen(":"+port, fiber.ListenConfig{DisableStartupMessage: true}))
}
