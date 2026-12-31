# Gestion

Application Go avec frontend compilé servi depuis `./dist`. La base centrale de l'application utilise PostgreSQL (Supabase). Les bases de données renseignées par les utilisateurs dans leurs profils restent connectées via MySQL.

## Frontend dist

Placer le build complet du frontend dans le dossier `dist/` à la racine du dépôt, en conservant les sous-dossiers comme `dist/assets/`.

Le serveur Go sert les fichiers statiques et renvoie `dist/index.html` pour les routes frontend (SPA) inconnues du serveur. Les routes API sont déclarées avant le fallback frontend.

## Configuration Supabase

Copier `.env.example` vers `.env` en local, puis renseigner les valeurs depuis **Supabase → Project Settings → Database → Connection string**.

Variables obligatoires :
- `DB_HOST` : hôte PostgreSQL Supabase (ou hôte du Session Pooler).
- `DB_PORT` : généralement `5432` pour la connexion directe ou le Session Pooler.
- `DB_DATABASE` : généralement `postgres`.
- `DB_USER` : utilisateur fourni par Supabase (avec le pooler, le nom d'utilisateur peut inclure le project ref).
- `DB_PASSWORD` : mot de passe PostgreSQL.
- `DB_SSLMODE=require` : TLS activé.

Sur un hébergeur qui ne prend pas en charge IPv6, utiliser l'adresse **Session Pooler** fournie par Supabase plutôt que supposer que l'hôte direct est joignable. Ne jamais committer le fichier `.env` ni publier le mot de passe.

## Initialiser le schéma

Dans Supabase SQL Editor, exécuter le contenu de `database/schema.postgres.sql`. Ce script crée la table `public.users` attendue par l'API.

Cette étape crée une structure vide : elle ne copie pas automatiquement les comptes ou données d'une ancienne base MySQL. Il faut exporter/importer les données séparément si elles doivent être conservées.

## Variables complémentaires

- `FONT_URL` : URL du frontend, utilisée pour les redirections et CORS.
- `SECRET_KEY` : clé secrète stable utilisée pour chiffrer les paramètres des bases de données des utilisateurs. Ne pas la changer sans plan de rechiffrement des valeurs existantes.
- `EMAIL`, `PASSWORD`, `MOT_DE_PASSE` : identifiants et secret du compte administrateur.
- `PORT` : port HTTP fourni par l'hébergeur.

## Compiler et lancer

```bash
go mod tidy
go build -o app .
./app
``

En production, définir les variables d'environnement dans le tableau de bord de l'hébergeur. Le fichier `.env` est facultatif.
