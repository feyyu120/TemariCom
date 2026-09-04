package config

import (
	"log"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	DBURL            string
	Port             string
	BrevoAPIKey      string
	BrevoSenderEmail string
	BrevoSenderName  string
	ResendAPIKey     string
	ResendFromEmail  string
}

func Load() *Config {
	// Load .env during local development.
	// In production, environment variables can be provided directly.
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using environment variables")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}

	brevoKey := os.Getenv("BREVO_API_KEY")
	brevoSender := os.Getenv("BREVO_SENDER_EMAIL")
	if brevoSender == "" {
		brevoSender = os.Getenv("BREVO_FROM_EMAIL")
	}
	if brevoSender == "" {
		brevoSender = os.Getenv("RESEND_FROM_EMAIL")
	}
	if brevoSender == "" {
		brevoSender = "contact@temaricom.com"
	}

	brevoName := os.Getenv("BREVO_SENDER_NAME")
	if brevoName == "" {
		brevoName = "TemariCom"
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
		DBURL:            os.Getenv("DB_URL"),
		Port:             port,
		BrevoAPIKey:      brevoKey,
		BrevoSenderEmail: brevoSender,
		BrevoSenderName:  brevoName,
		ResendAPIKey:     resendKey,
		ResendFromEmail:  resendFrom,
	}
}
