package config

import "testing"

func TestConfigValidate(t *testing.T) {
	validDev := func() *Config {
		return &Config{
			AppEnv:         "development",
			DBURL:          "postgres://user:pass@localhost:5432/temaricom",
			Port:           "3000",
			GoogleClientID: "test-client-id.apps.googleusercontent.com",
		}
	}

	if err := validDev().Validate(); err != nil {
		t.Fatalf("expected valid dev config, got %v", err)
	}

	t.Run("missing DBURL fails", func(t *testing.T) {
		c := validDev()
		c.DBURL = ""
		if err := c.Validate(); err == nil {
			t.Fatal("expected error for empty DBURL")
		}
	})

	t.Run("missing GoogleClientID fails", func(t *testing.T) {
		c := validDev()
		c.GoogleClientID = "   "
		if err := c.Validate(); err == nil {
			t.Fatal("expected error for empty GoogleClientID")
		}
	})

	t.Run("production requires explicit non-wildcard CORS", func(t *testing.T) {
		c := validDev()
		c.AppEnv = "production"
		if err := c.Validate(); err == nil {
			t.Fatal("expected error for empty CORSAllowedOrigins in production")
		}

		c.CORSAllowedOrigins = []string{"*"}
		if err := c.Validate(); err == nil {
			t.Fatal("expected error for wildcard CORSAllowedOrigins in production")
		}

		c.CORSAllowedOrigins = []string{"https://app.temaricom.com"}
		if err := c.Validate(); err != nil {
			t.Fatalf("expected valid production config, got %v", err)
		}
	})

	t.Run("invalid trusted proxy rejected", func(t *testing.T) {
		c := validDev()
		c.TrustedProxies = []string{"not-an-ip"}
		if err := c.Validate(); err == nil {
			t.Fatal("expected error for invalid trusted proxy")
		}

		c.TrustedProxies = []string{"10.0.0.0/8", "127.0.0.1"}
		if err := c.Validate(); err != nil {
			t.Fatalf("expected valid trusted proxies, got %v", err)
		}
	})
}
