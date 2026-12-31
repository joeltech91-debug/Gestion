package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

func useConnect(r *http.Request) *sql.DB {
	user := r.Context().Value(userInfosKey)
	dataUser, ok := user.(UserInfos)
	if !ok {
		return nil
	}

	userName, err := decrypt(dataUser.DbUserNameIv, dataUser.DbUserNameData, dataUser.DbUserNameTag)
	if err != nil {
		fmt.Println("Erreur de déchiffrement du nom de base externe")
		return nil
	}
	userPassword, err := decrypt(dataUser.DbPasswordIv, dataUser.DbPasswordData, dataUser.DbPasswordTag)
	if err != nil {
		fmt.Println("Erreur de déchiffrement du mot de passe de base externe")
		return nil
	}
	userHost, err := decrypt(dataUser.DbHostIv, dataUser.DbHostData, dataUser.DbHostTag)
	if err != nil {
		fmt.Println("Erreur de déchiffrement de l'hôte externe")
		return nil
	}
	userPort, err := decrypt(dataUser.DbPortIv, dataUser.DbPortData, dataUser.DbPortTag)
	if err != nil {
		fmt.Println("Erreur de déchiffrement du port externe")
		return nil
	}
	userDbName, err := decrypt(dataUser.DbNameIv, dataUser.DbNameData, dataUser.DbNameTag)
	if err != nil {
		fmt.Println("Erreur de déchiffrement du nom de base externe")
		return nil
	}

	sqlDB, err := dbConnecExternal(userName, userPassword, userHost, userPort, userDbName)
	if err != nil {
		fmt.Printf("Connexion à la base MySQL externe impossible : %v\n", err)
		return nil
	}
	return sqlDB
}

// Les noms de tables ne peuvent pas être passés comme paramètres SQL.
// On les échappe donc comme identifiants MySQL, y compris les noms qualifiés.
func quoteMySQLIdentifier(identifier string) string {
	parts := strings.Split(identifier, ".")
	for i, part := range parts {
		part = strings.TrimSpace(part)
		parts[i] = "`" + strings.ReplaceAll(part, "`", "``") + "`"
	}
	return strings.Join(parts, ".")
}

func receiveTable(w http.ResponseWriter, r *http.Request) {
	sqlDB := useConnect(r)
	if sqlDB == nil {
		http.Error(w, "Connexion à la base de données externe impossible", http.StatusBadGateway)
		return
	}
	defer sqlDB.Close()

	rows, err := sqlDB.QueryContext(r.Context(), `
		SELECT table_name
		FROM information_schema.tables
		WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
		ORDER BY table_name
	`)
	if err != nil {
		http.Error(w, "Impossible de récupérer les tables", http.StatusBadGateway)
		return
	}
	defer rows.Close()

	tables := make([]string, 0)
	for rows.Next() {
		var table string
		if err := rows.Scan(&table); err != nil {
			http.Error(w, "Erreur de lecture des tables", http.StatusInternalServerError)
			return
		}
		tables = append(tables, table)
	}
	if err := rows.Err(); err != nil {
		http.Error(w, "Erreur de lecture des tables", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(tables)
}

func dataOnly(w http.ResponseWriter, r *http.Request) {
	user, ok := r.Context().Value(userInfosKey).(UserInfos)
	if !ok {
		http.Error(w, "Session invalide", http.StatusUnauthorized)
		return
	}
	tableName, err := decrypt(user.DbTableNameIv, user.DbTableNameData, user.DbTableNameTag)
	if err != nil {
		http.Error(w, "Configuration de table invalide", http.StatusBadRequest)
		return
	}

	sqlDB := useConnect(r)
	if sqlDB == nil {
		http.Error(w, "Connexion à la base de données externe impossible", http.StatusBadGateway)
		return
	}
	defer sqlDB.Close()

	rows, err := sqlDB.QueryContext(r.Context(), "SELECT * FROM "+quoteMySQLIdentifier(tableName))
	if err != nil {
		http.Error(w, "La table sélectionnée est introuvable ou inaccessible", http.StatusBadGateway)
		return
	}
	defer rows.Close()
	writeRowsAsJSON(w, rows)
}

func recuperationColonnes(w http.ResponseWriter, r *http.Request) {
	user, ok := r.Context().Value(userInfosKey).(UserInfos)
	if !ok {
		http.Error(w, "Session invalide", http.StatusUnauthorized)
		return
	}
	tableName, err := decrypt(user.DbTableNameIv, user.DbTableNameData, user.DbTableNameTag)
	if err != nil {
		http.Error(w, "Configuration de table invalide", http.StatusBadRequest)
		return
	}

	sqlDB := useConnect(r)
	if sqlDB == nil {
		http.Error(w, "Connexion à la base de données externe impossible", http.StatusBadGateway)
		return
	}
	defer sqlDB.Close()

	rows, err := sqlDB.QueryContext(r.Context(), "SELECT * FROM "+quoteMySQLIdentifier(tableName)+" LIMIT 0")
	if err != nil {
		http.Error(w, "La table sélectionnée est introuvable ou inaccessible", http.StatusBadGateway)
		return
	}
	defer rows.Close()

	columns, err := rows.Columns()
	if err != nil {
		http.Error(w, "Impossible de lire les colonnes", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(columns)
}

func writeRowsAsJSON(w http.ResponseWriter, rows *sql.Rows) {
	columns, err := rows.Columns()
	if err != nil {
		http.Error(w, "Impossible de lire les colonnes", http.StatusInternalServerError)
		return
	}
	destinations := make([]any, len(columns))
	for i := range destinations {
		destinations[i] = new(any)
	}

	results := make([]map[string]any, 0)
	for rows.Next() {
		if err := rows.Scan(destinations...); err != nil {
			http.Error(w, "Erreur de lecture des données", http.StatusInternalServerError)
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
		http.Error(w, "Erreur de lecture des données", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(results)
}

func verifyLimitedate(w http.ResponseWriter, r *http.Request) {
	user, ok := r.Context().Value(userInfosKey).(UserInfos)
	if !ok {
		http.Error(w, "Session invalide", http.StatusUnauthorized)
		return
	}

	now := time.Now()
	if user.DateLimite.Before(now) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"is_inactive": user.IsActive})
		return
	}

	tableName, err := decrypt(user.DbTableNameIv, user.DbTableNameData, user.DbTableNameTag)
	if err != nil {
		http.Error(w, "Configuration de table invalide", http.StatusBadRequest)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"date_limite":   user.DateLimite.Local().Format("02 January 2006 à 15:04 "),
		"is_active":     user.IsActive,
		"current_table": tableName,
	})
}
