package config

import (
	"errors"
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	AppEnv             string
	DBURL              string
	Port               string
	GoogleClientID     string
	GoogleClientSecret string
	CORSAllowedOrigins []string

	// Cloudflare R2
	R2AccountID       string
	R2AccessKeyID     string
	R2SecretAccessKey string
	R2BucketName      string
	R2PublicDomain    string

	// Firebase Cloud Messaging (HTTP v1)
	FirebaseServiceAccountJSON string
	FirebaseCredentialsFile    string
}

func Load() *Config {
	// Load .env during local development.
	// In production, environment variables can be provided directly.
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using environment variables")
	}

	appEnv := strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV")))
	if appEnv == "" {
		appEnv = strings.ToLower(strings.TrimSpace(os.Getenv("GO_ENV")))
	}
	if appEnv == "" {
		appEnv = "development"
	}

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "3000"
	}

	googleClientID := strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID"))
	googleClientSecret := strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_SECRET"))

	corsOrigins := NormalizeCORSOrigins(parseCSV(os.Getenv("CORS_ALLOWED_ORIGINS")))

	// Cloudflare R2 Configuration
	r2AccountID := strings.TrimSpace(os.Getenv("R2_ACCOUNT_ID"))
	r2AccessKey := strings.TrimSpace(os.Getenv("R2_ACCESS_KEY"))
	if r2AccessKey == "" {
		r2AccessKey = strings.TrimSpace(os.Getenv("R2_ACCESS_KEY_ID"))
	}
	r2SecretKey := strings.TrimSpace(os.Getenv("R2_SECRET_KEY"))
	if r2SecretKey == "" {
		r2SecretKey = strings.TrimSpace(os.Getenv("R2_SECRET_ACCESS_KEY"))
	}
	r2Bucket := strings.TrimSpace(os.Getenv("R2_BUCKET_NAME"))
	r2Domain := strings.TrimSpace(os.Getenv("R2_PUBLIC_DOMAIN"))
	if r2Domain == "" {
		r2Domain = strings.TrimSpace(os.Getenv("R2_MEDIA_BASE_URL"))
	}

	return &Config{
		AppEnv:                     appEnv,
		DBURL:                      strings.TrimSpace(os.Getenv("DB_URL")),
		Port:                       port,
		GoogleClientID:             googleClientID,
		GoogleClientSecret:         googleClientSecret,
		CORSAllowedOrigins:         corsOrigins,
		R2AccountID:                r2AccountID,
		R2AccessKeyID:              r2AccessKey,
		R2SecretAccessKey:          r2SecretKey,
		R2BucketName:               r2Bucket,
		R2PublicDomain:             r2Domain,
		FirebaseServiceAccountJSON: strings.TrimSpace(os.Getenv("FIREBASE_SERVICE_ACCOUNT_JSON")),
		FirebaseCredentialsFile:    strings.TrimSpace(os.Getenv("FIREBASE_CREDENTIALS_FILE")),
	}
}

// IsProduction returns true when running in production mode.
func (c *Config) IsProduction() bool {
	return strings.EqualFold(strings.TrimSpace(c.AppEnv), "production") ||
		strings.EqualFold(strings.TrimSpace(c.AppEnv), "prod")
}

// Validate verifies required runtime configuration at startup without exposing secret values.
func (c *Config) Validate() error {
	if c == nil {
		return errors.New("configuration is nil")
	}
	if strings.TrimSpace(c.DBURL) == "" {
		return errors.New("DB_URL is required")
	}
	if strings.TrimSpace(c.GoogleClientID) == "" {
		return errors.New("GOOGLE_CLIENT_ID is required")
	}

	origins := NormalizeCORSOrigins(c.CORSAllowedOrigins)
	for _, origin := range origins {
		if origin == "*" {
			continue
		}
		lower := strings.ToLower(origin)
		if !strings.HasPrefix(lower, "http://") && !strings.HasPrefix(lower, "https://") {
			return fmt.Errorf("invalid CORS_ALLOWED_ORIGINS entry %q: must start with http:// or https://", origin)
		}
	}

	if c.IsProduction() {
		if len(origins) == 0 {
			return errors.New("CORS_ALLOWED_ORIGINS must be explicitly configured in production")
		}
		for _, origin := range origins {
			if origin == "*" {
				return errors.New("CORS_ALLOWED_ORIGINS cannot contain wildcard '*' in production")
			}
		}
	}

	return nil
}

// NormalizeCORSOrigins trims whitespace, removes trailing slashes on explicit URL origins,
// and deduplicates entries while preserving order.
func NormalizeCORSOrigins(origins []string) []string {
	if len(origins) == 0 {
		return nil
	}

	seen := make(map[string]struct{}, len(origins))
	out := make([]string, 0, len(origins))
	for _, raw := range origins {
		origin := strings.TrimSpace(raw)
		if origin == "" {
			continue
		}
		if origin != "*" {
			origin = strings.TrimRight(origin, "/")
			if origin == "" {
				continue
			}
		}
		key := strings.ToLower(origin)
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, origin)
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func parseCSV(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
