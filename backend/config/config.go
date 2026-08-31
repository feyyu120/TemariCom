package config

import (
	"log"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	DBURL           string
	Port            string
	ResendAPIKey    string
	ResendFromEmail string
}

func Load() *Config {
	// Load .env during local development.
	// In production, environment variables can be provided directly.
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using environment variables")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	resendKey := os.Getenv("RESEND_API_KEY")
	if resendKey == "" {
		resendKey = os.Getenv("RESEND_API")
	}

	resendFrom := os.Getenv("RESEND_FROM_EMAIL")
	if resendFrom == "" {
		resendFrom = "onboarding@resend.dev"
	}

	return &Config{
		DBURL:           os.Getenv("DB_URL"),
		Port:            port,
		ResendAPIKey:    resendKey,
		ResendFromEmail: resendFrom,
	}
}
