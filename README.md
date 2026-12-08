# Gestion Pro Africa

SaaS de gestion commerciale multi-entreprise pour les PME francophones d'Afrique. Interface Next.js inspirée des bonnes pratiques des tableaux de bord SaaS modernes : navigation claire, indicateurs, recherche, tableaux de données et exports.

## Fonctionnalités disponibles dans cette version

- Authentification par email/mot de passe avec Supabase Auth.
- Espace entreprise multi-tenant avec isolation des données via PostgreSQL Row Level Security.
- Tableau de bord : chiffre d'affaires, dépenses, solde estimé, montants à encaisser, ventes récentes et alertes de stock.
- Catalogue produits, quantités, seuils d'alerte et mouvements de stock.
- Gestion des clients et fournisseurs.
- Enregistrement et suivi des ventes et de leurs statuts de paiement.
- Gestion des dépenses et des factures.\n- Devis avec lignes détaillées et suivi de statut.\n- Achats fournisseurs, lignes d’approvisionnement et réception avec entrée automatique en stock.\n- Journal d’activité horodaté pour tracer les créations, modifications et suppressions.\n- Paramètres de facturation préparés : coordonnées entreprise, numéro fiscal, préfixes de documents et taux de taxe.
- Rapports synthétiques et export CSV.
- Création, modification, suppression et recherche des enregistrements.
- Interface responsive ordinateur/mobile, en français et avec devise d'entreprise (CDF par défaut).

## Stack

- Next.js App Router, React, TypeScript
- Supabase Auth, PostgreSQL et RLS
- API métier Next.js avec filtrage des champs modifiables et rattachement du tenant côté serveur
- Lucide Icons

## Installation

1. Utiliser Node.js 20 ou plus récent.
2. Copier `.env.example` vers `.env.local`, puis renseigner l'URL Supabase et la clé publique anon/publishable.
3. Dans Supabase > SQL Editor, exécuter `supabase/schema.sql`.
4. Créer un utilisateur dans Supabase Authentication, puis créer son entreprise dans `public.tenants` et associer le compte dans `public.profiles`. L'ID du profil doit être l'UUID du compte Auth.
5. Installer et démarrer :
   ```bash
   npm install
   npm run dev
   ```
6. Ouvrir http://localhost:3000.

## Variables d'environnement

- `NEXT_PUBLIC_SUPABASE_URL` : URL du projet Supabase.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` : clé publique anon/publishable.
- `SUPABASE_SERVICE_ROLE_KEY` : optionnelle, serveur uniquement ; ne jamais l'exposer au navigateur ni la committer.
- `NEXT_PUBLIC_APP_URL` : URL publique de l'application.

## API métier

Les routes `/api/[resource]` prennent en charge GET, POST, PATCH et DELETE pour :
`products`, `customers`, `suppliers`, `sales`, `expenses`, `invoices`, `stock_movements`.

Le serveur détermine le tenant à partir du profil de l'utilisateur authentifié. Le client ne peut pas choisir librement le `tenant_id`. Les policies RLS restent indispensables et doivent être vérifiées sur le projet Supabase réel.

## À finaliser avant une mise en production

Cette version est une base fonctionnelle enrichie, pas encore un logiciel comptable certifié ni un système de paiement prêt à encaisser. Les prochaines étapes nécessaires comprennent notamment : tests automatisés et vérification complète du build, workflow de vente avec lignes d'articles et décrémentation transactionnelle du stock, paiements et rapprochement, génération PDF des factures, devis et achats, gestion d'équipe et permissions, onboarding self-service, notifications, sauvegardes, journal d'audit, intégrations Mobile Money selon les pays, conformité fiscale locale et audit de sécurité RLS.

Tester sur un projet Supabase de développement avant d'utiliser des données réelles.

## Inscription et premier démarrage

La page d'accueil publique propose l'inscription, la connexion et la récupération du mot de passe. Pour que l'inscription crée automatiquement l'entreprise et son profil, il faut exécuter le fichier complet `supabase/schema.sql` dans Supabase > SQL Editor (y compris le trigger `handle_new_user`). Si le schéma avait déjà été exécuté, relance le script mis à jour. Vérifie ensuite dans Supabase Authentication > URL Configuration que l'URL de ton site Render est autorisée pour les redirections email.

L'inscription utilise les métadonnées Supabase Auth pour créer le tenant et le profil via un trigger PostgreSQL. Les cartes Gratuit/Pro/Business sur la page d'accueil sont informatives : aucun abonnement ni paiement n'est encore facturé.

## Module Marketing & campagnes

Le tableau de bord inclut un espace de suivi des campagnes marketing : canal (Facebook, Instagram, TikTok, WhatsApp, Google, email), objectif, URL de destination avec paramètres UTM, budget, dépenses, impressions, clics, conversions, revenu attribué, CTR et ROAS estimé. Les données sont isolées par entreprise via RLS Supabase. Pour activer ce module sur un projet déjà initialisé, exécuter à nouveau le fichier `supabase/schema.sql` dans Supabase SQL Editor afin de créer la table additive `marketing_campaigns` et sa politique RLS.

Limite actuelle : les clics sur les liens de suivi Gestion Pro sont comptabilisés automatiquement. Les impressions, dépenses publicitaires, conversions et revenus attribués restent saisis/importés manuellement. Les conversions côté boutique et les connexions OAuth aux comptes Meta/Google ne sont pas encore implémentées.


## Vente avec articles et paiements (migration additive)

Exécuter le fichier `supabase/migrations/20261208_sales_workflow.sql` dans Supabase SQL Editor après le schéma initial. Cette migration ajoute les paiements encaissés et la fonction transactionnelle de création de vente. Une vente contient désormais des lignes d'articles; les produits suivis en stock sont débités dans la même transaction. En cas de stock insuffisant, l'ensemble de la vente est annulé. Les articles libres (sans produit du catalogue) sont également acceptés sans mouvement de stock.

La route `POST /api/sales` utilise la session Supabase de l'utilisateur et la fonction SQL sécurisée. `GET /api/sales` retourne aussi les lignes d'articles et les paiements associés. Tester impérativement sur un projet Supabase de staging avant les opérations réelles.


## Suivi des clics marketing

Après la migration des ventes, exécuter aussi `supabase/migrations/20261208_marketing_click_tracking.sql`. Les campagnes actives disposent alors d'un lien de suivi de la forme `https://votre-domaine/r/UUID_CAMPAGNE`. Chaque visite sur ce lien est enregistrée côté serveur, le compteur de clics de la campagne est incrémenté, puis le visiteur est redirigé vers l'URL UTM de destination. Les événements conservent le référent et le user-agent, sans stocker l'adresse IP. Seules les campagnes actives sont redirigeables.


### Encaissements partiels

Après `20261208_sales_workflow.sql`, exécuter `supabase/migrations/20261208_add_sale_payment_rpc.sql`. L'écran des ventes permet ensuite d'enregistrer un nouvel encaissement sur une vente en attente ou partiellement payée. Le serveur vérifie le solde restant, interdit les surpaiements et met à jour le statut de paiement dans une transaction. Le bouton rapide actuel enregistre le paiement en espèces; les autres modes restent disponibles via l'API.


## Ordre des migrations à appliquer

Sur un projet Supabase existant, sauvegarder la base puis exécuter dans cet ordre dans SQL Editor :
1. `supabase/schema.sql` (schéma principal et table marketing).
2. `supabase/migrations/20261208_sales_workflow.sql` (lignes de vente et table des encaissements).
3. `supabase/migrations/20261208_add_sale_payment_rpc.sql` (encaissements complémentaires).
4. `supabase/migrations/20261208_marketing_click_tracking.sql` (liens de campagne et événements de clic).\n5. `supabase/migrations/20261208_business_operations.sql` (devis, achats, réception, journal d'activité et paramètres métier).

Les ventes validées ne peuvent pas être modifiées ni supprimées directement, afin de protéger les paiements et le stock. Pour les corrections, il faudra ajouter un processus d'avoir/annulation audité.


## Achats, devis et traçabilité (migration additive)

Pour activer les nouvelles fonctions, exécuter `supabase/migrations/20261208_business_operations.sql` après les migrations précédentes.

- **Devis** : créer un devis, puis ajouter ses lignes dans « Lignes de devis ». Le statut peut être suivi de brouillon à envoyé, accepté, refusé ou converti. Les montants de lignes et le total du devis sont recalculés automatiquement. Un devis accepté peut être converti en vente : le stock est contrôlé et débité dans la même transaction, puis le devis passe à « converti ».
- **Achats** : créer une commande fournisseur, ajouter ses lignes dans « Lignes d'achat », puis utiliser l'action de réception sur la commande. La fonction SQL ajoute les quantités reçues au stock et met à jour le coût d'achat du produit dans une transaction. Une commande réceptionnée et ses lignes sont verrouillées pour éviter les doubles entrées de stock.
- **Journal d'activité** : les opérations sur les produits, contacts, ventes, dépenses, factures, mouvements de stock, devis et achats sont historisées. Le journal est consultable en lecture seule depuis le menu.
- **Paramètres entreprise** : la migration ajoute les champs de coordonnées, numéro fiscal, préfixes de facture/devis et taux de taxe. L'écran de configuration et les modèles PDF doivent encore être reliés à ces champs.

Les devis ne sont pas encore convertibles automatiquement en ventes, les achats ne gèrent pas encore les paiements fournisseurs, les retours/avoirs et la facturation fiscale restent à développer. La réception d'achat exige d'avoir créé les lignes d'achat avant de cliquer sur « Réceptionner ». Appliquer la migration sur une base de staging et tester les scénarios de stock avant la production.
