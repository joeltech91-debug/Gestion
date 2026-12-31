package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"
)

func hashPassword(password string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

func cookieRecuperation(_ http.ResponseWriter, r *http.Request, name string) string {
	cookie, err := r.Cookie(name)
	if err != nil {
		return "nil"
	}
	return cookie.Value
}

func inscription(w http.ResponseWriter, r *http.Request) {
	sqlDB, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
	if err != nil {
		log.Printf("Connexion PostgreSQL impossible : %v", err)
		http.Error(w, "Connexion à la base de données impossible", http.StatusServiceUnavailable)
		return
	}
	defer sqlDB.Close()

	if err := r.ParseForm(); err != nil {
		http.Error(w, "Formulaire invalide", http.StatusBadRequest)
		return
	}

	name := strings.TrimSpace(r.FormValue("name"))
	firstName := strings.TrimSpace(r.FormValue("firstName"))
	fullName := strings.TrimSpace(name + " " + firstName)
	email := strings.ToLower(strings.TrimSpace(r.FormValue("email")))
	password := r.FormValue("password")
	passwordConfirm := r.FormValue("passwordConfirm")

	if name == "" || firstName == "" || email == "" || password == "" {
		http.Error(w, "Tous les champs obligatoires doivent être remplis", http.StatusBadRequest)
		return
	}
	if password != passwordConfirm {
		http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/inscription?error=403", http.StatusFound)
		return
	}

	dbHost := r.FormValue("dbHost")
	dbPort := r.FormValue("dbPort")
	dbName := r.FormValue("dbName")
	dbUserName := r.FormValue("dbUserName")
	dbPassword := r.FormValue("dbPassword")
	dbTableName := r.FormValue("dbdbTableName")

	encryptUserName, err := encrypt(dbUserName)
	if err != nil { http.Error(w, "Erreur de chiffrement", http.StatusInternalServerError); return }
	encryptPassword, err := encrypt(dbPassword)
	if err != nil { http.Error(w, "Erreur de chiffrement", http.StatusInternalServerError); return }
	encryptHost, err := encrypt(dbHost)
	if err != nil { http.Error(w, "Erreur de chiffrement", http.StatusInternalServerError); return }
	encryptPort, err := encrypt(dbPort)
	if err != nil { http.Error(w, "Erreur de chiffrement", http.StatusInternalServerError); return }
	encryptName, err := encrypt(dbName)
	if err != nil { http.Error(w, "Erreur de chiffrement", http.StatusInternalServerError); return }
	encryptTableName, err := encrypt(dbTableName)
	if err != nil { http.Error(w, "Erreur de chiffrement", http.StatusInternalServerError); return }

	idBytes := make([]byte, 32)
	if _, err := rand.Read(idBytes); err != nil {
		http.Error(w, "Erreur de génération de session", http.StatusInternalServerError)
		return
	}
	id := hex.EncodeToString(idBytes)

	hash, err := hashPassword(password)
	if err != nil {
		http.Error(w, "Erreur lors de la sécurisation du mot de passe", http.StatusInternalServerError)
		return
	}

	_, err = sqlDB.ExecContext(r.Context(), `
		INSERT INTO users (
			id, name, first_name, full_name, email, password,
			db_user_name_iv, db_password_iv, db_host_iv, db_port_iv, db_name_iv, db_table_name_iv,
			db_user_name_data, db_password_data, db_host_data, db_port_data, db_name_data, db_table_name_data,
			db_user_name_tag, db_password_tag, db_host_tag, db_port_tag, db_name_tag, db_table_name_tag,
			is_active
		) VALUES (
			$1, $2, $3, $4, $5, $6,
			$7, $8, $9, $10, $11, $12,
			$13, $14, $15, $16, $17, $18,
			$19, $20, $21, $22, $23, $24,
			$25
		)
	`,
		id, name, firstName, fullName, email, hash,
		encryptUserName.IV, encryptPassword.IV, encryptHost.IV, encryptPort.IV, encryptName.IV, encryptTableName.IV,
		encryptUserName.Data, encryptPassword.Data, encryptHost.Data, encryptPort.Data, encryptName.Data, encryptTableName.Data,
		encryptUserName.Tag, encryptPassword.Tag, encryptHost.Tag, encryptPort.Tag, encryptName.Tag, encryptTableName.Tag,
		1,
	)
	if err != nil {
		log.Printf("Erreur lors de l'inscription pour %s : %v", email, err)
		http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/inscription?error=403", http.StatusFound)
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name: "user_id", Path: "/", Value: id, HttpOnly: true,
		Secure: true, SameSite: http.SameSiteLaxMode, MaxAge: 2592000,
	})
	http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/dashboard", http.StatusFound)
}

var (
	failedLogin = make(map[string]int)
	mutex       = sync.Mutex{}
	MAX_TRIES   = 5
)

func connexion(w http.ResponseWriter, r *http.Request) {
	sqlDB, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
	if err != nil {
		log.Printf("Connexion PostgreSQL impossible : %v", err)
		http.Error(w, "Connexion à la base de données impossible", http.StatusServiceUnavailable)
		return
	}
	defer sqlDB.Close()

	if err := r.ParseForm(); err != nil {
		http.Error(w, "Formulaire invalide", http.StatusBadRequest)
		return
	}
	email := strings.ToLower(strings.TrimSpace(r.FormValue("email")))
	password := r.FormValue("password")

	mutex.Lock()
	remaining, exists := failedLogin[email]
	blocked := exists && remaining <= 0
	mutex.Unlock()
	if blocked {
		http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/connexion?error=403", http.StatusFound)
		return
	}

	var hash, userID string
	err = sqlDB.QueryRowContext(r.Context(), "SELECT id, password FROM users WHERE email = $1", email).Scan(&userID, &hash)
	if err != nil {
		log.Printf("Échec de recherche du compte email=%s : %v", email, err)
		updateFailedLogin(email)
		http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/connexion?error=401", http.StatusFound)
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)); err != nil {
		updateFailedLogin(email)
		http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/connexion?error=401Unautorized", http.StatusFound)
		return
	}
	resetFailedLogin(email)

	http.SetCookie(w, &http.Cookie{
		Name: "user_id", Path: "/", Value: userID, HttpOnly: true,
		Secure: true, SameSite: http.SameSiteLaxMode, MaxAge: 2592000,
	})
	http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/dashboard", http.StatusFound)
}

func updateFailedLogin(email string) {
	mutex.Lock()
	if _, exists := failedLogin[email]; !exists {
		failedLogin[email] = MAX_TRIES - 1
	} else {
		failedLogin[email]--
	}
	mutex.Unlock()

	go func(email string) {
		time.Sleep(24 * time.Hour)
		resetFailedLogin(email)
	}(email)
}

func resetFailedLogin(email string) {
	mutex.Lock()
	defer mutex.Unlock()
	failedLogin[email] = MAX_TRIES
}

func update(w http.ResponseWriter, r *http.Request) {
	sqlDB, err := dbConnec(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_DATABASE"))
	if err != nil {
		log.Printf("Connexion PostgreSQL impossible : %v", err)
		http.Error(w, "Connexion à la base de données impossible", http.StatusServiceUnavailable)
		return
	}
	defer sqlDB.Close()

	if err := r.ParseForm(); err != nil {
		http.Error(w, "Formulaire invalide", http.StatusBadRequest)
		return
	}
	userID := cookieRecuperation(w, r, "user_id")
	if userID == "nil" {
		http.Error(w, "Session invalide", http.StatusUnauthorized)
		return
	}
	table := strings.TrimSpace(r.FormValue("tableName"))
	if table == "" {
		http.Error(w, "Nom de table manquant", http.StatusBadRequest)
		return
	}

	encrypted, err := encrypt(table)
	if err != nil {
		http.Error(w, "Erreur de chiffrement", http.StatusInternalServerError)
		return
	}
	result, err := sqlDB.ExecContext(r.Context(),
		"UPDATE users SET db_table_name_iv = $1, db_table_name_data = $2, db_table_name_tag = $3 WHERE id = $4",
		encrypted.IV, encrypted.Data, encrypted.Tag, userID,
	)
	if err != nil {
		log.Printf("Erreur lors de la mise à jour de la table : %v", err)
		http.Error(w, "Mise à jour impossible", http.StatusInternalServerError)
		return
	}
	affected, err := result.RowsAffected()
	if err != nil {
		http.Error(w, "Mise à jour impossible", http.StatusInternalServerError)
		return
	}
	if affected == 0 {
		http.Error(w, "Utilisateur introuvable", http.StatusNotFound)
		return
	}
	http.Redirect(w, r, strings.TrimRight(os.Getenv("FONT_URL"), "/")+"/dashboard", http.StatusFound)
}

func _unusedJSONGuard() {
	_ = json.Valid
	_ = fmt.Sprintf
}
