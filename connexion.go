package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	_ "github.com/go-sql-driver/mysql"
	_ "github.com/jackc/pgx/v5/stdlib"
)

type UserInfos struct {
	DbUserNameIv  string `db:"db_user_name_iv"`
	DbPasswordIv  string `db:"db_password_iv"`
	DbHostIv      string `db:"db_host_iv"`
	DbPortIv      string `db:"db_port_iv"`
	DbNameIv      string `db:"db_name_iv"`
	DbTableNameIv string `db:"db_table_name_iv"`

	DbUserNameData  string `db:"db_user_name_data"`
	DbPasswordData  string `db:"db_password_data"`
	DbHostData      string `db:"db_host_data"`
	DbPortData      string `db:"db_port_data"`
	DbNameData      string `db:"db_name_data"`
	DbTableNameData string `db:"db_table_name_data"`

	DbUserNameTag  string `db:"db_user_name_tag"`
	DbPasswordTag  string `db:"db_password_tag"`
	DbHostTag      string `db:"db_host_tag"`
	DbPortTag      string `db:"db_port_tag"`
	DbNameTag      string `db:"db_name_tag"`
	DbTableNameTag string `db:"db_table_name_tag"`

	IsActive   int       `db:"is_active"`
	DateLimite time.Time `db:"date_limite"`
}

type contextKey string

const userInfosKey contextKey = "userInfos"

// dbConnec ouvre la base principale PostgreSQL (Supabase).
func dbConnec(user, password, host, port, dbname string) (*sql.DB, error) {
	// Render/Supabase fournissent souvent une URL unique DATABASE_URL.
	// Les variables DB_* restent acceptées pour les déploiements existants.
	sslmode := strings.TrimSpace(os.Getenv("DB_SSLMODE"))
	if databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL")); databaseURL != "" {
		parsed, err := url.Parse(databaseURL)
		if err != nil {
			return nil, fmt.Errorf("DATABASE_URL invalide : %w", err)
		}
		if parsed.Scheme != "postgres" && parsed.Scheme != "postgresql" {
			return nil, fmt.Errorf("DATABASE_URL doit utiliser le schéma postgres ou postgresql")
		}
		if parsed.User != nil {
			user = parsed.User.Username()
			password, _ = parsed.User.Password()
		}
		host = parsed.Hostname()
		port = parsed.Port()
		dbname = strings.TrimPrefix(parsed.Path, "/")
		if sslmode == "" {
			sslmode = parsed.Query().Get("sslmode")
		}
	}
	if user == "" || password == "" || host == "" || dbname == "" {
		return nil, fmt.Errorf("configuration PostgreSQL incomplète : définir DATABASE_URL ou DB_USER, DB_PASSWORD, DB_HOST et DB_DATABASE")
	}
	if port == "" {
		port = "5432"
	}
	if sslmode == "" {
		sslmode = "require"
	}

	query := url.Values{}
	query.Set("sslmode", sslmode)
	u := &url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(user, password),
		Host:     net.JoinHostPort(host, port),
		Path:     "/" + dbname,
		RawQuery: query.Encode(),
	}

	sqlDB, err := sql.Open("pgx", u.String())
	if err != nil {
		return nil, err
	}
	sqlDB.SetMaxOpenConns(10)
	sqlDB.SetMaxIdleConns(5)
	sqlDB.SetConnMaxLifetime(30 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(ctx); err != nil {
		_ = sqlDB.Close()
		return nil, fmt.Errorf("connexion PostgreSQL impossible : %w", err)
	}
	return sqlDB, nil
}

// Les bases configurées par les utilisateurs restent MySQL : seule la base
// centrale de l'application est migrée vers Supabase PostgreSQL.
func dbConnecExternal(user, password, host, port, dbname string) (*sql.DB, error) {
	if user == "" || host == "" || dbname == "" {
		return nil, fmt.Errorf("configuration MySQL externe incomplète")
	}
	if port == "" {
		port = "3306"
	}
	dsn := fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?parseTime=true&charset=utf8mb4", user, password, host, port, dbname)
	sqlDB, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(ctx); err != nil {
		_ = sqlDB.Close()
		return nil, err
	}
	return sqlDB, nil
}

func AuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Methods", "GET")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		if origin := os.Getenv("FONT_URL"); origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
		}

		cookie := cookieRecuperation(w, r, "user_id")
		if cookie == "nil" {
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"login": "Veuillez vous inscrire ou vous connecter pour continuer",
			})
			return
		}

		sqlDB, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
		if err != nil {
			log.Printf("Connexion à la base principale impossible : %v", err)
			http.Error(w, "Erreur serveur", http.StatusInternalServerError)
			return
		}
		defer sqlDB.Close()

		var value UserInfos
		err = sqlDB.QueryRowContext(r.Context(), `
			SELECT db_user_name_iv, db_password_iv, db_host_iv, db_port_iv, db_name_iv, db_table_name_iv,
			       db_user_name_data, db_password_data, db_host_data, db_port_data, db_name_data, db_table_name_data,
			       db_user_name_tag, db_password_tag, db_host_tag, db_port_tag, db_name_tag, db_table_name_tag,
			       is_active, date_limite
			FROM users
			WHERE id = $1
		`, cookie).Scan(
			&value.DbUserNameIv, &value.DbPasswordIv, &value.DbHostIv, &value.DbPortIv, &value.DbNameIv, &value.DbTableNameIv,
			&value.DbUserNameData, &value.DbPasswordData, &value.DbHostData, &value.DbPortData, &value.DbNameData, &value.DbTableNameData,
			&value.DbUserNameTag, &value.DbPasswordTag, &value.DbHostTag, &value.DbPortTag, &value.DbNameTag, &value.DbTableNameTag,
			&value.IsActive, &value.DateLimite,
		)
		if err != nil {
			log.Printf("Utilisateur introuvable ou lecture impossible : %v", err)
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]string{"login": "Session invalide"})
			return
		}

		ctx := context.WithValue(r.Context(), userInfosKey, value)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}


// initDatabase crée automatiquement le schéma central au démarrage.
// Les champs *_iv, *_data et *_tag restent dédiés aux données chiffrées.
func initDatabase() error {
	sqlDB, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
	if err != nil { return fmt.Errorf("connexion à la base centrale: %w", err) }
	defer sqlDB.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	const schema = `
CREATE TABLE IF NOT EXISTS public.users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, first_name TEXT NOT NULL,
 full_name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
 db_user_name_iv TEXT NOT NULL, db_password_iv TEXT NOT NULL, db_host_iv TEXT NOT NULL,
 db_port_iv TEXT NOT NULL, db_name_iv TEXT NOT NULL, db_table_name_iv TEXT NOT NULL,
 db_user_name_data TEXT NOT NULL, db_password_data TEXT NOT NULL, db_host_data TEXT NOT NULL,
 db_port_data TEXT NOT NULL, db_name_data TEXT NOT NULL, db_table_name_data TEXT NOT NULL,
 db_user_name_tag TEXT NOT NULL, db_password_tag TEXT NOT NULL, db_host_tag TEXT NOT NULL,
 db_port_tag TEXT NOT NULL, db_name_tag TEXT NOT NULL, db_table_name_tag TEXT NOT NULL,
 is_active INTEGER NOT NULL DEFAULT 1,
 date_limite TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`
	if _, err := sqlDB.ExecContext(ctx, schema); err != nil { return fmt.Errorf("création de public.users: %w", err) }
	if _, err := sqlDB.ExecContext(ctx, "CREATE INDEX IF NOT EXISTS users_email_idx ON public.users (email)"); err != nil {
		return fmt.Errorf("création de l'index users_email_idx: %w", err)
	}
	return nil
}
