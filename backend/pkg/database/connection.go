package database

import (
	"context"
	"log"

	"github.com/jackc/pgx/v5/pgxpool"
)

func Connect(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	db, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		log.Println("failed to create database pool: ", err)
		return nil, err
	}

	if err := db.Ping(ctx); err != nil {
		db.Close()
		log.Println("failed to ping database: ", err)
		return nil, err
	}

	log.Println("Database connected successfully")

	return db, nil
}
