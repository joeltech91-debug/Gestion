-- Gestion Pro Africa: workflow transactionnel des ventes et paiements.
-- Migration additive et réexécutable. À exécuter dans Supabase SQL Editor.
create table if not exists public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null default 'cash',
  reference text,
  notes text,
  received_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create index if not exists sale_payments_tenant_sale_idx on public.sale_payments(tenant_id, sale_id, received_at desc);
alter table public.sale_payments enable row level security;
drop policy if exists "sale payments tenant isolation" on public.sale_payments;
create policy "sale payments tenant isolation" on public.sale_payments
  for all using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());
grant select, insert, update, delete on public.sale_payments to authenticated;

create or replace function public.create_sale_with_items(
  p_customer_id uuid,
  p_reference text,
  p_discount numeric,
  p_payment_method text,
  p_notes text,
  p_items jsonb,
  p_initial_payment numeric default 0
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tenant uuid;
  v_sale_id uuid;
  v_subtotal numeric(14,2) := 0;
  v_total numeric(14,2);
  v_paid numeric(14,2);
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty numeric(14,3);
  v_price numeric(14,2);
  v_line numeric(14,2);
begin
  select tenant_id into v_tenant from public.profiles where id = auth.uid();
  if v_tenant is null then raise exception 'Aucune entreprise associée à ce compte.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Ajoute au moins un article à la vente.';
  end if;
  if p_customer_id is not null and not exists(select 1 from public.customers where id=p_customer_id and tenant_id=v_tenant) then
    raise exception 'Client invalide pour cette entreprise.';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    if v_qty <= 0 or v_price < 0 then raise exception 'Quantité ou prix invalide.'; end if;
    if nullif(v_item->>'product_id','') is not null then
      select * into v_product from public.products where id=(v_item->>'product_id')::uuid and tenant_id=v_tenant and is_active for update;
      if not found then raise exception 'Un produit est introuvable ou inactif.'; end if;
      if v_product.stock_quantity < v_qty then raise exception 'Stock insuffisant pour % (disponible: %).', v_product.name, v_product.stock_quantity; end if;
    end if;
    v_subtotal := v_subtotal + round(v_qty * v_price, 2);
  end loop;
  if coalesce(p_discount,0) < 0 or coalesce(p_discount,0) > v_subtotal then raise exception 'Remise invalide.'; end if;
  v_total := v_subtotal - coalesce(p_discount,0);
  v_paid := coalesce(p_initial_payment,0);
  if v_paid < 0 or v_paid > v_total then raise exception 'Montant payé invalide.'; end if;
  insert into public.sales(tenant_id, customer_id, reference, subtotal, discount, total, payment_method, payment_status, notes, created_by)
  values(v_tenant,p_customer_id,p_reference,v_subtotal,coalesce(p_discount,0),v_total,p_payment_method,
    case when v_paid >= v_total then 'paid' when v_paid > 0 then 'partial' else 'pending' end,p_notes,auth.uid())
  returning id into v_sale_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    v_line := round(v_qty * v_price,2);
    insert into public.sale_items(tenant_id,sale_id,product_id,description,quantity,unit_price,line_total)
    values(v_tenant,v_sale_id,nullif(v_item->>'product_id','')::uuid,
      coalesce(nullif(v_item->>'description',''), 'Article'),v_qty,v_price,v_line);
    if nullif(v_item->>'product_id','') is not null then
      insert into public.stock_movements(tenant_id,product_id,movement_type,quantity,reason,reference)
      values(v_tenant,(v_item->>'product_id')::uuid,'out',v_qty,'Vente',p_reference);
    end if;
  end loop;
  if v_paid > 0 then
    insert into public.sale_payments(tenant_id,sale_id,amount,payment_method,created_by)
    values(v_tenant,v_sale_id,v_paid,p_payment_method,auth.uid());
  end if;
  return jsonb_build_object('sale_id',v_sale_id,'subtotal',v_subtotal,'discount',coalesce(p_discount,0),'total',v_total,'paid',v_paid,
    'payment_status',case when v_paid >= v_total then 'paid' when v_paid > 0 then 'partial' else 'pending' end);
end;
$$;
grant execute on function public.create_sale_with_items(uuid,text,numeric,text,text,jsonb,numeric) to authenticated;
