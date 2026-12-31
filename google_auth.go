package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
)

type googleTokenInfo struct {
	Audience     string `json:"aud"`
	Email        string `json:"email"`
	EmailVerified string `json:"email_verified"`
	Subject      string `json:"sub"`
	GivenName    string `json:"given_name"`
	FamilyName   string `json:"family_name"`
	Name         string `json:"name"`
}

func googleConfig(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	clientID := strings.TrimSpace(os.Getenv("GOOGLE_ID"))
	if clientID == "" {
		http.Error(w, "GOOGLE_ID non configuré", http.StatusServiceUnavailable)
		return
	}
	_ = json.NewEncoder(w).Encode(map[string]string{"clientId": clientID})
}

func googleConnexion(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Méthode non autorisée", http.StatusMethodNotAllowed)
		return
	}
	if strings.TrimSpace(os.Getenv("GOOGLE_ID")) == "" {
		http.Error(w, "Connexion Google non configurée", http.StatusServiceUnavailable)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	var payload struct {
		Credential string `json:"credential"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil || strings.TrimSpace(payload.Credential) == "" {
		http.Error(w, "Jeton Google manquant ou invalide", http.StatusBadRequest)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://oauth2.googleapis.com/tokeninfo?id_token="+payload.Credential, nil)
	if err != nil {
		http.Error(w, "Vérification Google impossible", http.StatusBadGateway)
		return
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		http.Error(w, "Service Google temporairement indisponible", http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		http.Error(w, "Authentification Google refusée", http.StatusUnauthorized)
		return
	}
	var info googleTokenInfo
	if err := json.NewDecoder(resp.Body).Decode(&info); err != nil {
		http.Error(w, "Réponse Google invalide", http.StatusBadGateway)
		return
	}
	email := strings.ToLower(strings.TrimSpace(info.Email))
	if info.Audience != strings.TrimSpace(os.Getenv("GOOGLE_ID")) || info.Subject == "" || email == "" || info.EmailVerified != "true" {
		http.Error(w, "Compte Google non vérifié ou application incorrecte", http.StatusUnauthorized)
		return
	}

	db, err := dbConnec()
	if err != nil {
		log.Printf("Connexion Google: base centrale indisponible: %v", err)
		http.Error(w, "Base de données indisponible", http.StatusServiceUnavailable)
		return
	}
	defer db.Close()

	var userID string
	err = db.QueryRowContext(r.Context(), "SELECT id FROM users WHERE email = $1", email).Scan(&userID)
	if err != nil && err != sql.ErrNoRows {
		log.Printf("Recherche du compte Google impossible: %v", err)
		http.Error(w, "Erreur lors de la recherche du compte", http.StatusInternalServerError)
		return
	}
	if err == sql.ErrNoRows {
		name := strings.TrimSpace(info.FamilyName)
		firstName := strings.TrimSpace(info.GivenName)
		if name == "" && firstName == "" {
			parts := strings.Fields(info.Name)
			if len(parts) > 1 {
				firstName, name = parts[0], strings.Join(parts[1:], " ")
			} else if len(parts) == 1 {
				firstName = parts[0]
			}
		}
		if name == "" { name = firstName }
		if firstName == "" { firstName = name }
		if name == "" || firstName == "" {
			http.Error(w, "Le profil Google ne contient pas de nom", http.StatusBadRequest)
			return
		}

		emptyValues := make([]*EncryptedData, 6)
		for i := range emptyValues {
			emptyValues[i], err = encrypt("")
			if err != nil {
				http.Error(w, "Initialisation du compte impossible", http.StatusInternalServerError)
				return
			}
		}
		randomPassword := make([]byte, 32)
		if _, err = rand.Read(randomPassword); err != nil {
			http.Error(w, "Création du compte impossible", http.StatusInternalServerError)
			return
		}
		hash, hashErr := hashPassword(hex.EncodeToString(randomPassword))
		if hashErr != nil {
			http.Error(w, "Création du compte impossible", http.StatusInternalServerError)
			return
		}
		idBytes := make([]byte, 32)
		if _, err = rand.Read(idBytes); err != nil {
			http.Error(w, "Création du compte impossible", http.StatusInternalServerError)
			return
		}
		userID = hex.EncodeToString(idBytes)
		fullName := strings.TrimSpace(name + " " + firstName)
		_, err = db.ExecContext(r.Context(), `
			INSERT INTO users (
				id, name, first_name, full_name, email, password,
				db_user_name_iv, db_password_iv, db_host_iv, db_port_iv, db_name_iv, db_table_name_iv,
				db_user_name_data, db_password_data, db_host_data, db_port_data, db_name_data, db_table_name_data,
				db_user_name_tag, db_password_tag, db_host_tag, db_port_tag, db_name_tag, db_table_name_tag,
				is_active
			) VALUES (
				$1,$2,$3,$4,$5,$6,
				$7,$8,$9,$10,$11,$12,
				$13,$14,$15,$16,$17,$18,
				$19,$20,$21,$22,$23,$24,1
			)`,
			userID, name, firstName, fullName, email, hash,
			emptyValues[0].IV, emptyValues[1].IV, emptyValues[2].IV, emptyValues[3].IV, emptyValues[4].IV, emptyValues[5].IV,
			emptyValues[0].Data, emptyValues[1].Data, emptyValues[2].Data, emptyValues[3].Data, emptyValues[4].Data, emptyValues[5].Data,
			emptyValues[0].Tag, emptyValues[1].Tag, emptyValues[2].Tag, emptyValues[3].Tag, emptyValues[4].Tag, emptyValues[5].Tag,
		)
		if err != nil {
			log.Printf("Création du compte Google %s impossible: %v", email, err)
			http.Error(w, "Création du compte impossible", http.StatusInternalServerError)
			return
		}
	}

	http.SetCookie(w, &http.Cookie{
		Name: "user_id", Path: "/", Value: userID, HttpOnly: true,
		Secure: r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https"),
		SameSite: http.SameSiteLaxMode, MaxAge: 2592000,
	})
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"redirect": "/dashboard"})
}

var _ = fmt.Sprintf
