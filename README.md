# Gestion Pro Africa

Socle SaaS de gestion commerciale pour PME francophones : Next.js App Router, TypeScript, Supabase Auth et PostgreSQL avec Row Level Security.

## Installation
1. Node.js 20+.
2. Copier `.env.example` vers `.env.local`, renseigner l'URL Supabase et la clé publique anon/publishable.
3. Dans Supabase > SQL Editor, exécuter `supabase/schema.sql`.
4. Créer un utilisateur dans Supabase Authentication, puis son entreprise dans `public.tenants` et son profil dans `public.profiles` (l'ID du profil est l'UUID auth.users.id). Exemple SQL :
```sql
insert into public.tenants(name,currency,country) values ('Mon commerce','CDF','CD') returning id;
-- Puis insérer le profil avec cet id et l'UUID du compte auth.
```
5. `npm install`, puis `npm run dev`. Ouvrir http://localhost:3000.

## Variables
- `NEXT_PUBLIC_SUPABASE_URL` : URL du projet Supabase.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` : clé publique anon/publishable.
- `SUPABASE_SERVICE_ROLE_KEY` : optionnelle, serveur uniquement, jamais exposée au client.
- `NEXT_PUBLIC_APP_URL` : URL publique de l'application.

## API
Toutes les routes métier exigent une session authentifiée et sont filtrées par RLS.
- `GET/POST /api/products`, `customers`, `suppliers`, `sales`, `expenses`, `invoices`, `stock_movements`
- `PATCH/DELETE /api/:resource?id=UUID`
- `POST /api/auth` connexion par email/mot de passe ; `DELETE /api/auth` déconnexion.

## Limites avant mise en production
Le dépôt contient le socle front/back et le schéma, mais il ne s'agit pas encore d'un SaaS prêt à encaisser des paiements. L'onboarding d'entreprise, les contrôles de rôles, la validation métier stricte des ventes et mouvements de stock, les factures PDF, les exports, les tests automatisés, la supervision, les sauvegardes et les intégrations Mobile Money doivent encore être finalisés et audités. Tester sur un projet Supabase de développement avant toute donnée réelle.
