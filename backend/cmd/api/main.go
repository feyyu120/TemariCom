package main

import (
	"context"
	"log"

	"TemariCom/internal/config"
	"TemariCom/internal/platform/database"
	"TemariCom/internal/platform/storage"
	"TemariCom/internal/server"
)

func main() {
	cfg := config.Load()
	if err := cfg.Validate(); err != nil {
		log.Fatalf("Invalid startup configuration: %v", err)
	}

	db, err := database.Connect(context.Background(), cfg.DBURL)
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}
	defer db.Close()

	var r2Storage *storage.R2Client
	if cfg.R2AccountID != "" && cfg.R2AccessKeyID != "" && cfg.R2SecretAccessKey != "" {
		r2, err := storage.NewR2Client(storage.R2Config{
			AccountID:       cfg.R2AccountID,
			AccessKeyID:     cfg.R2AccessKeyID,
			SecretAccessKey: cfg.R2SecretAccessKey,
			BucketName:      cfg.R2BucketName,
			MediaBaseURL:    cfg.R2PublicDomain,
		})
		if err != nil {
			log.Fatalf("failed to initialize R2: %v", err)
		}
		r2Storage = r2
		log.Println("Cloudflare R2 storage initialized successfully")
	} else {
		log.Println("[Warning] R2 credentials not fully configured. Cloud storage disabled.")
	}

	srv := server.New(cfg, db, r2Storage)
	if err := srv.ListenAndServe(); err != nil {
		log.Fatal(err)
	}
}
