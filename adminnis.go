package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
)

func AdminMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		if origin := os.Getenv("FONT_URL"); origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
		}

		cookieDec := cookieRecuperation(w, r, "Autoriser")
		if secret := os.Getenv("MOT_DE_PASSE"); secret != "" && cookieDec == secret {
			next.ServeHTTP(w, r)
			return
		}
		http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/admins/connexion", http.StatusFound)
	})
}

func dataAmins(w http.ResponseWriter, r *http.Request) {
	sqlDB, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
	if err != nil {
		log.Printf("Connexion PostgreSQL impossible : %v", err)
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	defer sqlDB.Close()

	search := strings.TrimSpace(r.URL.Query().Get("q"))
	rows, err := sqlDB.QueryContext(r.Context(), "SELECT id, full_name, email, is_active FROM users WHERE ($1 = '' OR full_name ILIKE $2 OR email ILIKE $2 OR id ILIKE $2) ORDER BY full_name", search, "%"+search+"%")
	if err != nil {
		log.Printf("Erreur de récupération des utilisateurs : %v", err)
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	columns, err := rows.Columns()
	if err != nil {
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	destinations := make([]any, len(columns))
	for i := range destinations {
		destinations[i] = new(any)
	}
	results := make([]map[string]any, 0)
	for rows.Next() {
		if err := rows.Scan(destinations...); err != nil {
			log.Printf("Erreur scan utilisateur : %v", err)
			http.Error(w, "Erreur serveur", http.StatusInternalServerError)
			return
		}
		line := make(map[string]any, len(columns))
		for i, column := range columns {
			value := *(destinations[i].(*any))
			if b, ok := value.([]byte); ok {
				line[column] = string(b)
			} else {
				line[column] = value
			}
		}
		results = append(results, line)
	}
	if err := rows.Err(); err != nil {
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(results)
}

func connexionAdmin(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseForm(); err != nil {
		http.Error(w, "Requête invalide", http.StatusBadRequest)
		return
	}
	email := strings.ToLower(strings.TrimSpace(r.FormValue("email")))
	password := r.FormValue("password")
	emailVerify := strings.ToLower(strings.TrimSpace(os.Getenv("EMAIL")))

	if email == "" || email != emailVerify || password == "" || password != os.Getenv("PASSWORD") {
		http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/admins/connexion", http.StatusFound)
		return
	}
	cookie := &http.Cookie{
		Name: "Autoriser", Path: "/", Value: os.Getenv("MOT_DE_PASSE"),
		HttpOnly: true, Secure: true, SameSite: http.SameSiteLaxMode, MaxAge: 6000,
	}
	http.SetCookie(w, cookie)
	http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/admins/controller", http.StatusFound)
}

func active(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseForm(); err != nil {
		http.Error(w, "Requête invalide", http.StatusBadRequest)
		return
	}
	id := strings.TrimSpace(r.FormValue("user_id"))
	if id == "" {
		http.Error(w, "user_id manquant", http.StatusBadRequest)
		return
	}
	dateLimite := time.Now().Add(30 * 24 * time.Hour)
	sqlDB, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
	if err != nil {
		log.Printf("Connexion PostgreSQL impossible : %v", err)
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	defer sqlDB.Close()

	result, err := sqlDB.ExecContext(r.Context(), "UPDATE users SET is_active = $1, date_limite = $2 WHERE id = $3", 1, dateLimite, id)
	if err != nil {
		log.Printf("Erreur lors de l'activation : %v", err)
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	affected, err := result.RowsAffected()
	if err != nil {
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	if affected == 0 {
		http.Error(w, "Utilisateur introuvable", http.StatusNotFound)
		return
	}
	http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/admins/controller", http.StatusFound)
}

// deleteUser supprime uniquement le compte sélectionné dans la base centrale.
func deleteUser(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseForm(); err != nil { http.Error(w, "Requête invalide", http.StatusBadRequest); return }
	id := strings.TrimSpace(r.FormValue("user_id"))
	if id == "" { http.Error(w, "user_id manquant", http.StatusBadRequest); return }
	db, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
	if err != nil { log.Printf("Connexion PostgreSQL impossible : %v", err); http.Error(w, "Erreur serveur", http.StatusInternalServerError); return }
	defer db.Close()
	result, err := db.ExecContext(r.Context(), "DELETE FROM users WHERE id = $1", id)
	if err != nil { log.Printf("Suppression utilisateur impossible : %v", err); http.Error(w, "Suppression impossible", http.StatusInternalServerError); return }
	count, err := result.RowsAffected()
	if err != nil { http.Error(w, "Erreur serveur", http.StatusInternalServerError); return }
	if count == 0 { http.Error(w, "Utilisateur introuvable", http.StatusNotFound); return }
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"message": "Compte et données chiffrées supprimés"})
}

// deleteUser supprime le compte et ses paramètres chiffrés de la base centrale.
// Cela ne supprime aucune donnée dans la base externe de l'utilisateur.
func deleteUser(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseForm(); err != nil {
		http.Error(w, "Requête invalide", http.StatusBadRequest)
		return
	}
	id := strings.TrimSpace(r.FormValue("user_id"))
	if id == "" {
		http.Error(w, "user_id manquant", http.StatusBadRequest)
		return
	}

	db, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
	if err != nil {
		log.Printf("Connexion PostgreSQL impossible pendant la suppression : %v", err)
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	defer db.Close()

	result, err := db.ExecContext(r.Context(), "DELETE FROM users WHERE id = $1", id)
	if err != nil {
		log.Printf("Suppression du compte impossible : %v", err)
		http.Error(w, "Suppression impossible", http.StatusInternalServerError)
		return
	}
	affected, err := result.RowsAffected()
	if err != nil {
		http.Error(w, "Erreur serveur", http.StatusInternalServerError)
		return
	}
	if affected == 0 {
		http.Error(w, "Utilisateur introuvable", http.StatusNotFound)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
