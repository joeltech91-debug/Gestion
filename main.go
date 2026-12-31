package main

import (
	"fmt"
	"net/http"
	"os"

	"github.com/go-chi/chi/v5"
	_ "github.com/go-sql-driver/mysql"
	"github.com/joho/godotenv"
)

func main() {
	err := godotenv.Load()
	if err != nil {
		fmt.Println("Erreur lors de l'accés au variable d'evironnement")
		return
	}
	r := chi.NewRouter()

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
	r.With(AdminMiddleware).Post("/protected/data/acivate", active)

	if err := http.ListenAndServe(":"+os.Getenv("PORT"), r); err != nil {
		fmt.Println("Erreur lors du lancement")
		return
	}
}
