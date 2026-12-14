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

	t.Run("normalizes trailing slashes and rejects missing URL scheme", func(t *testing.T) {
		got := NormalizeCORSOrigins([]string{" https://www.temaricom.tech/ ", "https://www.temaricom.tech", "https://temaricom.tech//", ""})
		if len(got) != 2 || got[0] != "https://www.temaricom.tech" || got[1] != "https://temaricom.tech" {
			t.Fatalf("unexpected normalized CORS origins: %#v", got)
		}

		c := validDev()
		c.CORSAllowedOrigins = []string{"www.temaricom.tech"}
		if err := c.Validate(); err == nil {
			t.Fatal("expected error for CORS origin missing http:// or https:// scheme")
		}
	})
}
