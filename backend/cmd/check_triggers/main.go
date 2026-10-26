package main

import (
	"context"
	"fmt"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func main() {
	_ = godotenv.Load(".env")
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, os.Getenv("DB_URL"))
	if err != nil {
		fmt.Printf("Connect err: %v\n", err)
		return
	}
	defer pool.Close()

	rows, err := pool.Query(ctx, `
		SELECT trigger_name, event_manipulation, event_object_table
		FROM information_schema.triggers
		WHERE event_object_table = 'learning_comments'
	`)
	if err != nil {
		fmt.Printf("Trigger query err: %v\n", err)
		return
	}
	defer rows.Close()

	found := false
	for rows.Next() {
		var name, event, table string
		_ = rows.Scan(&name, &event, &table)
		fmt.Printf("Found trigger: %s (%s on %s)\n", name, event, table)
		found = true
	}
	if !found {
		fmt.Println("No triggers found on learning_comments.")
	}
}

