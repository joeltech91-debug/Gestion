package main

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/joho/godotenv"
)

func main() {
	// En production, les variables sont généralement injectées par l'hébergeur.
	// Le fichier .env reste facultatif pour le développement local.
	_ = godotenv.Load()

	if err := initDatabase(); err != nil {
		fmt.Printf("Initialisation de la base centrale impossible : %v\\n", err)
		os.Exit(1)
	}

	if err := ensureUsersTable(); err != nil {
		fmt.Printf("Initialisation de la base impossible : %v\n", err)
		os.Exit(1)
	}

	r := chi.NewRouter()

	// API : déclarer les routes avant le fallback du frontend.
	r.Post("/users/inscription", inscription)
	r.Post("/users/connexion", connexion)
	r.Post("/users/admins/connexion", connexionAdmin)
	r.Post("/users/update", update)

	r.Route("/protected", func(r chi.Router) {
		r.Use(AuthMiddleware)
		r.Get("/data", dataOnly)
		r.Get("/colonnes", recuperationColonnes)
		r.Get("/data/tables", receiveTable)
		r.Get("/verifyDate", verifyLimitedate)
	})
	r.With(AdminMiddleware).Get("/protected/data/admin", dataAmins)
	r.With(AdminMiddleware).Post("/protected/data/admin/delete", deleteUser)
	r.With(AdminMiddleware).Post("/protected/data/acivate", active)
	r.With(AdminMiddleware).Post("/protected/data/admin/delete", deleteUser)

	// Sert le build Vite/React situé dans ./dist, y compris les routes SPA.
	r.Handle("/*", http.HandlerFunc(serveFrontend))

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}

	addr := ":" + port
	fmt.Printf("Serveur démarré sur %s\n", addr)
	if err := http.ListenAndServe(addr, r); err != nil {
		fmt.Printf("Erreur lors du lancement : %v\n", err)
	}
}

func serveFrontend(w http.ResponseWriter, r *http.Request) {
	const distDir = "dist"

	// Nettoyer le chemin pour empêcher toute sortie du dossier dist.
	relativePath := strings.TrimPrefix(filepath.Clean("/"+r.URL.Path), string(filepath.Separator))
	filePath := filepath.Join(distDir, relativePath)

	if info, err := os.Stat(filePath); err == nil && !info.IsDir() {
		http.ServeFile(w, r, filePath)
		return
	}

	indexPath := filepath.Join(distDir, "index.html")
	if _, err := os.Stat(indexPath); err != nil {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, indexPath)
}
