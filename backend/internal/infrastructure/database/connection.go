package database

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func Connect(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		log.Println("failed to parse database pool configuration: ", err)
		return nil, err
	}

	// Optimize connection pooling for cloud PostgreSQL (Neon serverless / PgBouncer)
	config.MinConns = 1
	config.MaxConns = 25
	config.MaxConnLifetime = 30 * time.Minute
	config.MaxConnIdleTime = 5 * time.Minute
	config.HealthCheckPeriod = 1 * time.Minute

	db, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		log.Println("failed to create database pool: ", err)
		return nil, err
	}

	// Neon serverless compute suspends when idle. A cold start can take 5-15 seconds.
	// We retry with an adequate timeout to allow Neon to spin up compute cleanly.
	var lastErr error
	maxRetries := 3
	for attempt := 1; attempt <= maxRetries; attempt++ {
		pingCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
		err = db.Ping(pingCtx)
		cancel()

		if err == nil {
			log.Println("Database pool connected and prewarmed successfully")
			return db, nil
		}

		lastErr = err
		log.Printf("[Database] Attempt %d/%d ping failed (Neon compute waking up): %v", attempt, maxRetries, err)
		if attempt < maxRetries {
			time.Sleep(2 * time.Second)
		}
	}

	db.Close()
	return nil, fmt.Errorf("failed to ping database after %d attempts: %w", maxRetries, lastErr)
}
