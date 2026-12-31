# Gestion

Application Go avec frontend compilé servi depuis `./dist`. La base centrale de l'application utilise PostgreSQL (Supabase). Les bases de données renseignées par les utilisateurs dans leurs profils restent connectées via MySQL.

## Frontend dist

Placer le build complet du frontend dans le dossier `dist/` à la racine du dépôt, en conservant les sous-dossiers comme `dist/assets/`.

Le serveur Go sert les fichiers statiques et renvoie `dist/index.html` pour les routes frontend (SPA) inconnues du serveur. Les routes API sont déclarées avant le fallback frontend.

## Configuration Supabase

L'application utilise une seule variable pour la base centrale : `DATABASE_URL`.

Dans Render → **Environment**, ajoute uniquement :

- `DATABASE_URL` : l'URL PostgreSQL fournie par **Supabase → Project Settings → Database → Connection string**. Choisis de préférence le format URI, puis remplace le mot de passe indiqué par le mot de passe de ta base.

L'URL doit avoir cette forme :

```text
postgresql://postgres:[MOT_DE_PASSE]@[HOTE]:5432/postgres?sslmode=require
```

Si la connexion directe ne fonctionne pas depuis l'hébergeur, utilise l'URI **Session Pooler** fournie par Supabase. Ne publie jamais cette URL et ne la place pas dans GitHub.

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
