-- Gestion Pro Africa — schéma initial multi-entreprise
create extension if not exists pgcrypto;

create table if not exists public.tenants (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 currency text not null default 'CDF',
 country text not null default 'CD',
 created_at timestamptz not null default now()
);
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text,
 tenant_id uuid references public.tenants(id) on delete set null,
 role text not null default 'owner' check (role in ('owner','admin','manager','cashier','stock')),
 created_at timestamptz not null default now()
);
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
 sku text, name text not null, description text, category text, unit text not null default 'pièce',
 purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
 selling_price numeric(14,2) not null default 0 check (selling_price >= 0),
 stock_quantity numeric(14,3) not null default 0, alert_threshold numeric(14,3) not null default 0,
 is_active boolean not null default true, created_at timestamptz not null default now(),
 unique(tenant_id, sku)
);
create table if not exists public.customers (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
 name text not null, phone text, email text, address text, notes text, created_at timestamptz not null default now()
);
create table if not exists public.suppliers (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
 name text not null, phone text, email text, address text, notes text, created_at timestamptz not null default now()
);
create table if not exists public.sales (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
 customer_id uuid references public.customers(id) on delete set null, reference text not null,
 subtotal numeric(14,2) not null default 0, discount numeric(14,2) not null default 0,
 total numeric(14,2) not null check(total >= 0), payment_method text not null default 'cash',
 payment_status text not null default 'paid' check(payment_status in ('paid','pending','partial','cancelled')),
 notes text, created_by uuid references auth.users(id), created_at timestamptz not null default now(),
 unique(tenant_id, reference)
);
create table if not exists public.sale_items (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
 sale_id uuid not null references public.sales(id) on delete cascade, product_id uuid references public.products(id) on delete set null,
 description text not null, quantity numeric(14,3) not null check(quantity > 0),
 unit_price numeric(14,2) not null check(unit_price >= 0), line_total numeric(14,2) not null check(line_total >= 0)
);
create table if not exists public.expenses (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
 label text not null, category text, amount numeric(14,2) not null check(amount > 0),
 payment_method text, notes text, expense_date date not null default current_date,
 created_at timestamptz not null default now()
);
create table if not exists public.invoices (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
 sale_id uuid references public.sales(id) on delete set null, reference text not null,
 status text not null default 'draft' check(status in ('draft','sent','paid','overdue','cancelled')),
 due_date date, issued_at timestamptz not null default now(), created_at timestamptz not null default now(),
 unique(tenant_id, reference)
);
create table if not exists public.stock_movements (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 movement_type text not null check(movement_type in ('in','out','adjustment')),
 quantity numeric(14,3) not null check(quantity > 0), reason text, reference text,
 created_at timestamptz not null default now()
);

create index if not exists products_tenant_idx on public.products(tenant_id);
create index if not exists customers_tenant_idx on public.customers(tenant_id);
create index if not exists sales_tenant_date_idx on public.sales(tenant_id, created_at desc);
create index if not exists expenses_tenant_date_idx on public.expenses(tenant_id, expense_date desc);

-- Chaque ligne appartient exclusivement à une entreprise associée à l'utilisateur connecté.
create or replace function public.current_tenant_id() returns uuid
language sql stable security definer set search_path = public
as $$ select tenant_id from public.profiles where id = auth.uid() $$;

alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.expenses enable row level security;
alter table public.invoices enable row level security;
alter table public.stock_movements enable row level security;

create policy "profile read own" on public.profiles for select using (id = auth.uid());
-- Pas de mise à jour client du tenant_id du profil : les changements d’appartenance sont réservés à un administrateur de confiance.
create policy "tenant members read" on public.tenants for select using (id = public.current_tenant_id());
do $$
declare t text;
begin
 foreach t in array array['products','customers','suppliers','sales','sale_items','expenses','invoices','stock_movements'] loop
  execute format('create policy "tenant isolation %s" on public.%I for all using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id())', t, t);
 end loop;
end $$;

-- Créer le tenant et le profil du premier compte via le tableau de bord Supabase
-- ou une fonction d'onboarding sécurisée exécutée après inscription.

-- Mise à jour automatique du stock après un mouvement (avec garde-fou contre le stock négatif).
create or replace function public.apply_stock_movement() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
 if new.movement_type = 'in' then
   update public.products set stock_quantity = stock_quantity + new.quantity
   where id = new.product_id and tenant_id = new.tenant_id;
 elsif new.movement_type = 'out' then
   update public.products set stock_quantity = stock_quantity - new.quantity
   where id = new.product_id and tenant_id = new.tenant_id and stock_quantity >= new.quantity;
   if not found then raise exception 'Stock insuffisant ou produit introuvable dans cette entreprise.'; end if;
 else
   update public.products set stock_quantity = new.quantity
   where id = new.product_id and tenant_id = new.tenant_id;
   if not found then raise exception 'Produit introuvable dans cette entreprise.'; end if;
 end if;
 return new;
end $$;
drop trigger if exists stock_movement_apply on public.stock_movements;
create trigger stock_movement_apply
before insert on public.stock_movements
for each row execute function public.apply_stock_movement();


-- Provisionnement automatique du profil et de l'entreprise après inscription Supabase Auth.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public
as $$
declare new_tenant_id uuid;
begin
  insert into public.tenants(name, country, currency)
  values (
    coalesce(nullif(new.raw_user_meta_data->>'company_name',''), 'Mon entreprise'),
    coalesce(nullif(new.raw_user_meta_data->>'country',''), 'CD'),
    coalesce(nullif(new.raw_user_meta_data->>'currency',''), 'CDF')
  ) returning id into new_tenant_id;
  insert into public.profiles(id, full_name, tenant_id, role)
  values (new.id, nullif(new.raw_user_meta_data->>'full_name',''), new_tenant_id, 'owner')
  on conflict (id) do update set full_name = excluded.full_name, tenant_id = excluded.tenant_id;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_gestion on auth.users;
create trigger on_auth_user_created_gestion
after insert on auth.users
for each row execute function public.handle_new_user();


-- Module marketing : campagnes, budgets, attribution et indicateurs saisis/importés.
create table if not exists public.marketing_campaigns (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 name text not null,
 channel text not null default 'social',
 objective text not null default 'traffic',
 destination_url text not null,
 utm_source text,
 utm_medium text,
 utm_campaign text,
 budget numeric(14,2) not null default 0 check (budget >= 0),
 spend numeric(14,2) not null default 0 check (spend >= 0),
 impressions bigint not null default 0 check (impressions >= 0),
 clicks bigint not null default 0 check (clicks >= 0),
 conversions bigint not null default 0 check (conversions >= 0),
 revenue numeric(14,2) not null default 0 check (revenue >= 0),
 status text not null default 'draft' check (status in ('draft','active','paused','completed')),
 start_date date,
 end_date date,
 created_at timestamptz not null default now()
);
create index if not exists marketing_campaigns_tenant_date_idx on public.marketing_campaigns(tenant_id, created_at desc);
alter table public.marketing_campaigns enable row level security;
drop policy if exists "marketing campaigns tenant isolation" on public.marketing_campaigns;
create policy "marketing campaigns tenant isolation" on public.marketing_campaigns
 for all using (tenant_id = public.current_tenant_id())
 with check (tenant_id = public.current_tenant_id());

grant select, insert, update, delete on public.marketing_campaigns to authenticated;
