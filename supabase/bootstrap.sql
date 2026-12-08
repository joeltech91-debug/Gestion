-- À exécuter dans Supabase SQL Editor après avoir créé un utilisateur dans Authentication.
-- Remplacer les deux valeurs UUID par l'ID auth.users de l'utilisateur et l'ID retourné par l'INSERT tenant.
-- 1) Créer l'entreprise :
insert into public.tenants (name, currency, country)
values ('Mon commerce', 'CDF', 'CD')
returning id;

-- 2) Associer l'utilisateur à cette entreprise (remplacer les UUID) :
-- insert into public.profiles (id, tenant_id, full_name, role)
-- values ('UUID_AUTH_USER', 'UUID_TENANT', 'Nom administrateur', 'owner');

-- Codes devises conseillés : CDF, XAF, XOF, GNF. Adapter selon le pays et les besoins.
