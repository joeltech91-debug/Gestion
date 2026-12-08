-- Gestion Pro Africa: achats, devis, journal d'audit et paramètres métier.
-- Migration additive. Sauvegarder la base avant exécution.
create table if not exists public.quotes (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 customer_id uuid references public.customers(id) on delete set null,
 reference text not null,
 status text not null default 'draft' check(status in ('draft','sent','accepted','rejected','expired','converted')),
 subtotal numeric(14,2) not null default 0 check(subtotal >= 0),
 discount numeric(14,2) not null default 0 check(discount >= 0),
 total numeric(14,2) not null default 0 check(total >= 0),
 valid_until date,
 notes text,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 unique(tenant_id,reference),
 check(discount <= subtotal)
);
create table if not exists public.quote_items (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 quote_id uuid not null references public.quotes(id) on delete cascade,
 product_id uuid references public.products(id) on delete set null,
 description text not null,
 quantity numeric(14,3) not null check(quantity > 0),
 unit_price numeric(14,2) not null check(unit_price >= 0),
 line_total numeric(14,2) not null check(line_total >= 0)
);
create table if not exists public.purchases (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 supplier_id uuid references public.suppliers(id) on delete set null,
 reference text not null,
 status text not null default 'draft' check(status in ('draft','ordered','received','cancelled')),
 subtotal numeric(14,2) not null default 0 check(subtotal >= 0),
 total numeric(14,2) not null default 0 check(total >= 0),
 purchase_date date not null default current_date,
 expected_date date,
 notes text,
 created_by uuid references auth.users(id),
 received_at timestamptz,
 created_at timestamptz not null default now(),
 unique(tenant_id,reference)
);
create table if not exists public.purchase_items (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 purchase_id uuid not null references public.purchases(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete restrict,
 description text not null,
 quantity numeric(14,3) not null check(quantity > 0),
 unit_cost numeric(14,2) not null check(unit_cost >= 0),
 line_total numeric(14,2) not null check(line_total >= 0)
);
create table if not exists public.audit_logs (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 table_name text not null,
 record_id uuid,
 action text not null check(action in ('INSERT','UPDATE','DELETE')),
 before_data jsonb,
 after_data jsonb,
 created_at timestamptz not null default now()
);
create index if not exists quotes_tenant_date_idx on public.quotes(tenant_id,created_at desc);
create index if not exists purchases_tenant_date_idx on public.purchases(tenant_id,purchase_date desc);
create index if not exists audit_logs_tenant_date_idx on public.audit_logs(tenant_id,created_at desc);
alter table public.quotes enable row level security;
alter table public.quote_items enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.audit_logs enable row level security;
do $$
declare t text;
begin
 foreach t in array array['quotes','quote_items','purchases','purchase_items'] loop
  execute format('drop policy if exists "tenant isolation %s" on public.%I',t,t);
  execute format('create policy "tenant isolation %s" on public.%I for all using (tenant_id=public.current_tenant_id()) with check (tenant_id=public.current_tenant_id())',t,t);
 end loop;
end $$;
drop policy if exists "audit log read tenant" on public.audit_logs;
create policy "audit log read tenant" on public.audit_logs for select using (tenant_id=public.current_tenant_id());
grant select,insert,update,delete on public.quotes,public.quote_items,public.purchases,public.purchase_items to authenticated;
grant select on public.audit_logs to authenticated;

create or replace function public.write_audit_log() returns trigger
language plpgsql security definer set search_path=public
as $$
declare v_tenant uuid; v_id uuid;
begin
 v_tenant := coalesce((to_jsonb(new)->>'tenant_id')::uuid,(to_jsonb(old)->>'tenant_id')::uuid);
 v_id := coalesce((to_jsonb(new)->>'id')::uuid,(to_jsonb(old)->>'id')::uuid);
 if v_tenant is not null then
  insert into public.audit_logs(tenant_id,actor_id,table_name,record_id,action,before_data,after_data)
  values(v_tenant,auth.uid(),tg_table_name,v_id,tg_op,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end);
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
do $$
declare t text;
begin
 foreach t in array array['products','customers','suppliers','sales','expenses','invoices','stock_movements','quotes','quote_items','purchases','purchase_items'] loop
  execute format('drop trigger if exists audit_%I on public.%I',t,t);
  execute format('create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',t,t);
 end loop;
end $$;

create or replace function public.receive_purchase(p_purchase_id uuid) returns jsonb
language plpgsql security invoker set search_path=public
as $$
declare v_tenant uuid; v_purchase public.purchases%rowtype; v_item record; v_count integer:=0;
begin
 select tenant_id into v_tenant from public.profiles where id=auth.uid();
 if v_tenant is null then raise exception 'Entreprise introuvable.'; end if;
 select * into v_purchase from public.purchases where id=p_purchase_id and tenant_id=v_tenant for update;
 if not found then raise exception 'Commande introuvable.'; end if;
 if v_purchase.status='received' then raise exception 'Cette commande a déjà été réceptionnée.'; end if;
 if v_purchase.status='cancelled' then raise exception 'Une commande annulée ne peut pas être réceptionnée.'; end if;
 for v_item in select * from public.purchase_items where purchase_id=p_purchase_id and tenant_id=v_tenant loop
  insert into public.stock_movements(tenant_id,product_id,movement_type,quantity,reason,reference)
  values(v_tenant,v_item.product_id,'in',v_item.quantity,'Réception achat',v_purchase.reference);
  update public.products set purchase_price=v_item.unit_cost where id=v_item.product_id and tenant_id=v_tenant;
  v_count:=v_count+1;
 end loop;
 if v_count=0 then raise exception 'Ajoute au moins un article avant la réception.'; end if;
 update public.purchases set status='received',received_at=now() where id=p_purchase_id;
 return jsonb_build_object('purchase_id',p_purchase_id,'received_lines',v_count,'status','received');
end $$;
grant execute on function public.receive_purchase(uuid) to authenticated;

alter table public.tenants add column if not exists phone text;
alter table public.tenants add column if not exists email text;
alter table public.tenants add column if not exists address text;
alter table public.tenants add column if not exists tax_number text;
alter table public.tenants add column if not exists invoice_prefix text not null default 'FAC';
alter table public.tenants add column if not exists quote_prefix text not null default 'DEV';
alter table public.tenants add column if not exists tax_rate numeric(5,2) not null default 0 check(tax_rate between 0 and 100);

-- Timestamps used by the generic list API.
alter table public.quote_items add column if not exists created_at timestamptz not null default now();
alter table public.purchase_items add column if not exists created_at timestamptz not null default now();

-- Vérifier les relations inter-entreprises au niveau SQL, pas seulement dans l'interface.
create or replace function public.validate_business_document_links() returns trigger
language plpgsql security invoker set search_path=public
as $$
begin
 if tg_table_name='quotes' and new.customer_id is not null and not exists(select 1 from public.customers where id=new.customer_id and tenant_id=new.tenant_id) then
  raise exception 'Le client du devis doit appartenir à la même entreprise.';
 elsif tg_table_name='purchases' and new.supplier_id is not null and not exists(select 1 from public.suppliers where id=new.supplier_id and tenant_id=new.tenant_id) then
  raise exception 'Le fournisseur doit appartenir à la même entreprise.';
 elsif tg_table_name='quote_items' then
  if not exists(select 1 from public.quotes where id=new.quote_id and tenant_id=new.tenant_id) then raise exception 'Le devis doit appartenir à la même entreprise.'; end if;
  if new.product_id is not null and not exists(select 1 from public.products where id=new.product_id and tenant_id=new.tenant_id) then raise exception 'Le produit doit appartenir à la même entreprise.'; end if;
 elsif tg_table_name='purchase_items' then
  if not exists(select 1 from public.purchases where id=new.purchase_id and tenant_id=new.tenant_id) then raise exception 'La commande doit appartenir à la même entreprise.'; end if;
  if not exists(select 1 from public.products where id=new.product_id and tenant_id=new.tenant_id) then raise exception 'Le produit doit appartenir à la même entreprise.'; end if;
 end if;
 return new;
end $$;
drop trigger if exists validate_quote_links on public.quotes;
create trigger validate_quote_links before insert or update on public.quotes for each row execute function public.validate_business_document_links();
drop trigger if exists validate_purchase_links on public.purchases;
create trigger validate_purchase_links before insert or update on public.purchases for each row execute function public.validate_business_document_links();
drop trigger if exists validate_quote_item_links on public.quote_items;
create trigger validate_quote_item_links before insert or update on public.quote_items for each row execute function public.validate_business_document_links();
drop trigger if exists validate_purchase_item_links on public.purchase_items;
create trigger validate_purchase_item_links before insert or update on public.purchase_items for each row execute function public.validate_business_document_links();

-- Les totaux des documents sont recalculés depuis leurs lignes.
create or replace function public.recalculate_business_document_total() returns trigger
language plpgsql security invoker set search_path=public
as $$
declare v_parent uuid; v_tenant uuid; v_subtotal numeric(14,2); v_discount numeric(14,2);
begin
 if tg_table_name='quote_items' then
  v_parent:=coalesce(new.quote_id,old.quote_id); v_tenant:=coalesce(new.tenant_id,old.tenant_id);
  select coalesce(sum(line_total),0) into v_subtotal from public.quote_items where quote_id=v_parent and tenant_id=v_tenant;
  select discount into v_discount from public.quotes where id=v_parent and tenant_id=v_tenant;
  update public.quotes set subtotal=v_subtotal,total=greatest(0,v_subtotal-coalesce(v_discount,0)) where id=v_parent and tenant_id=v_tenant;
 else
  v_parent:=coalesce(new.purchase_id,old.purchase_id); v_tenant:=coalesce(new.tenant_id,old.tenant_id);
  select coalesce(sum(line_total),0) into v_subtotal from public.purchase_items where purchase_id=v_parent and tenant_id=v_tenant;
  update public.purchases set subtotal=v_subtotal,total=v_subtotal where id=v_parent and tenant_id=v_tenant;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
drop trigger if exists quote_items_recalculate on public.quote_items;
create trigger quote_items_recalculate after insert or update or delete on public.quote_items for each row execute function public.recalculate_business_document_total();
drop trigger if exists purchase_items_recalculate on public.purchase_items;
create trigger purchase_items_recalculate after insert or update or delete on public.purchase_items for each row execute function public.recalculate_business_document_total();

create or replace function public.guard_received_purchase_items() returns trigger
language plpgsql security invoker set search_path=public
as $$
declare v_purchase uuid;
begin
 v_purchase:=case when tg_op='DELETE' then old.purchase_id else new.purchase_id end;
 if exists(select 1 from public.purchases where id=v_purchase and status='received') or (tg_op='UPDATE' and exists(select 1 from public.purchases where id=old.purchase_id and status='received')) then
  raise exception 'Les lignes d'un achat réceptionné sont verrouillées.';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
drop trigger if exists guard_received_purchase_items on public.purchase_items;
create trigger guard_received_purchase_items before insert or update or delete on public.purchase_items for each row execute function public.guard_received_purchase_items();

-- Réception réservée aux rôles autorisés, même en appelant directement la RPC.
create or replace function public.receive_purchase(p_purchase_id uuid) returns jsonb
language plpgsql security invoker set search_path=public
as $$
declare v_tenant uuid; v_role text; v_purchase public.purchases%rowtype; v_item record; v_count integer:=0;
begin
 select tenant_id,role into v_tenant,v_role from public.profiles where id=auth.uid();
 if v_tenant is null then raise exception 'Entreprise introuvable.'; end if;
 if v_role not in ('owner','admin','manager','stock') then raise exception 'Rôle non autorisé pour réceptionner un achat.'; end if;
 select * into v_purchase from public.purchases where id=p_purchase_id and tenant_id=v_tenant for update;
 if not found then raise exception 'Commande introuvable.'; end if;
 if v_purchase.status='received' then raise exception 'Cette commande a déjà été réceptionnée.'; end if;
 if v_purchase.status='cancelled' then raise exception 'Une commande annulée ne peut pas être réceptionnée.'; end if;
 for v_item in select * from public.purchase_items where purchase_id=p_purchase_id and tenant_id=v_tenant loop
  insert into public.stock_movements(tenant_id,product_id,movement_type,quantity,reason,reference)
  values(v_tenant,v_item.product_id,'in',v_item.quantity,'Réception achat',v_purchase.reference);
  update public.products set purchase_price=v_item.unit_cost where id=v_item.product_id and tenant_id=v_tenant;
  v_count:=v_count+1;
 end loop;
 if v_count=0 then raise exception 'Ajoute au moins un article avant la réception.'; end if;
 update public.purchases set status='received',received_at=now() where id=p_purchase_id;
 return jsonb_build_object('purchase_id',p_purchase_id,'received_lines',v_count,'status','received');
end;
$$;
revoke all on function public.receive_purchase(uuid) from public;
grant execute on function public.receive_purchase(uuid) to authenticated;

-- Conversion atomique d'un devis accepté en vente avec contrôle du stock.
create or replace function public.convert_quote_to_sale(
 p_quote_id uuid,
 p_sale_reference text,
 p_payment_method text default 'cash',
 p_initial_payment numeric default 0
) returns jsonb
language plpgsql security invoker set search_path=public
as $$
declare v_tenant uuid; v_role text; v_quote public.quotes%rowtype; v_items jsonb; v_result jsonb;
begin
 select tenant_id,role into v_tenant,v_role from public.profiles where id=auth.uid();
 if v_tenant is null then raise exception 'Entreprise introuvable.'; end if;
 if v_role not in ('owner','admin','manager','cashier') then raise exception 'Rôle non autorisé pour convertir un devis.'; end if;
 if p_payment_method not in ('cash','mobile_money','bank','card') then raise exception 'Mode de paiement invalide.'; end if;
 if nullif(trim(p_sale_reference),'') is null then raise exception 'La référence de vente est obligatoire.'; end if;
 select * into v_quote from public.quotes where id=p_quote_id and tenant_id=v_tenant for update;
 if not found then raise exception 'Devis introuvable.'; end if;
 if v_quote.status<>'accepted' then raise exception 'Seul un devis accepté peut être converti en vente.'; end if;
 select jsonb_agg(jsonb_build_object(
   'product_id',product_id,'description',description,'quantity',quantity,'unit_price',unit_price
 ) order by id) into v_items from public.quote_items where quote_id=p_quote_id and tenant_id=v_tenant;
 if v_items is null or jsonb_array_length(v_items)=0 then raise exception 'Ce devis ne contient aucun article.'; end if;
 v_result:=public.create_sale_with_items(v_quote.customer_id,p_sale_reference,v_quote.discount,p_payment_method,v_quote.notes,v_items,p_initial_payment);
 update public.quotes set status='converted' where id=p_quote_id and tenant_id=v_tenant;
 return v_result || jsonb_build_object('quote_id',p_quote_id,'quote_status','converted');
end;
$$;
revoke all on function public.convert_quote_to_sale(uuid,text,text,numeric) from public;
grant execute on function public.convert_quote_to_sale(uuid,text,text,numeric) to authenticated;
