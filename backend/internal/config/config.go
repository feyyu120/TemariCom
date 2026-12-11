package config

import (
	"errors"
	"fmt"
	"log"
	"net/netip"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	AppEnv              string
	DBURL               string
	Port                string
	GoogleClientID      string
	GoogleClientSecret  string
	CORSAllowedOrigins  []string
	TrustedProxies      []string
	TrustPrivateProxies bool
	ProxyHeader         string
	EnablePprof         bool

	// Cloudflare R2
	R2AccountID       string
	R2AccessKeyID     string
	R2SecretAccessKey string
	R2BucketName      string
	R2PublicDomain    string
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

	corsOrigins := parseCSV(os.Getenv("CORS_ALLOWED_ORIGINS"))
	trustedProxies := parseCSV(os.Getenv("TRUSTED_PROXIES"))
	trustPrivateProxies := parseBoolEnv("TRUST_PRIVATE_PROXIES", false)
	proxyHeader := strings.TrimSpace(os.Getenv("PROXY_HEADER"))
	if proxyHeader == "" {
		proxyHeader = "X-Forwarded-For"
	}
	enablePprof := parseBoolEnv("ENABLE_PPROF", false)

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
		AppEnv:              appEnv,
		DBURL:               strings.TrimSpace(os.Getenv("DB_URL")),
		Port:                port,
		GoogleClientID:      googleClientID,
		GoogleClientSecret:  googleClientSecret,
		CORSAllowedOrigins:  corsOrigins,
		TrustedProxies:      trustedProxies,
		TrustPrivateProxies: trustPrivateProxies,
		ProxyHeader:         proxyHeader,
		EnablePprof:         enablePprof,
		R2AccountID:         r2AccountID,
		R2AccessKeyID:       r2AccessKey,
		R2SecretAccessKey:   r2SecretKey,
		R2BucketName:        r2Bucket,
		R2PublicDomain:      r2Domain,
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

	for _, proxy := range c.TrustedProxies {
		if _, err := netip.ParsePrefix(proxy); err == nil {
			continue
		}
		if _, err := netip.ParseAddr(proxy); err == nil {
			continue
		}
		return fmt.Errorf("invalid TRUSTED_PROXIES entry %q: must be an IP address or CIDR", proxy)
	}

	if c.IsProduction() {
		if len(c.CORSAllowedOrigins) == 0 {
			return errors.New("CORS_ALLOWED_ORIGINS must be explicitly configured in production")
		}
		for _, origin := range c.CORSAllowedOrigins {
			if origin == "*" {
				return errors.New("CORS_ALLOWED_ORIGINS cannot contain wildcard '*' in production")
			}
		}
	}

	return nil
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

func parseBoolEnv(key string, fallback bool) bool {
	val := strings.TrimSpace(os.Getenv(key))
	if val == "" {
		return fallback
	}
	parsed, err := strconv.ParseBool(val)
	if err != nil {
		return fallback
	}
	return parsed
}
