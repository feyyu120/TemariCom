package config

import (
	"database/sql"
	"log"
	"os"

	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/joho/godotenv"
)

var DB *sql.DB

func Connectdb() {
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found")
	}
	dsn := os.Getenv("DB_URL")
	var err error
	DB, err = sql.Open("pgx", dsn)
	if err != nil {
		log.Fatal("Failed to connect to database")
	}
	err = DB.Ping()
	if err != nil {
		log.Fatal("Failed to connect to database")
	}
	log.Println("Connected to database")
}
