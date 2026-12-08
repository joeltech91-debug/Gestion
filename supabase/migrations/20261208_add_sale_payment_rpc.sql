-- Encaissements complémentaires sur les ventes existantes.
create or replace function public.record_sale_payment(
  p_sale_id uuid,
  p_amount numeric,
  p_payment_method text default 'cash',
  p_reference text default null,
  p_notes text default null
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tenant uuid;
  v_sale public.sales%rowtype;
  v_paid numeric(14,2);
  v_status text;
begin
  select tenant_id into v_tenant from public.profiles where id=auth.uid();
  if v_tenant is null then raise exception 'Entreprise introuvable.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Le montant doit être supérieur à zéro.'; end if;
  if p_payment_method not in ('cash','mobile_money','bank','card') then raise exception 'Mode de paiement invalide.'; end if;
  select * into v_sale from public.sales where id=p_sale_id and tenant_id=v_tenant for update;
  if not found then raise exception 'Vente introuvable.'; end if;
  if v_sale.payment_status='cancelled' then raise exception 'Impossible d''encaisser une vente annulée.'; end if;
  select coalesce(sum(amount),0) into v_paid from public.sale_payments where sale_id=p_sale_id and tenant_id=v_tenant;
  if v_paid + p_amount > v_sale.total then raise exception 'Le montant dépasse le solde restant (%).', v_sale.total-v_paid; end if;
  insert into public.sale_payments(tenant_id,sale_id,amount,payment_method,reference,notes,created_by)
  values(v_tenant,p_sale_id,p_amount,p_payment_method,p_reference,p_notes,auth.uid());
  v_paid := v_paid + p_amount;
  v_status := case when v_paid >= v_sale.total then 'paid' when v_paid > 0 then 'partial' else 'pending' end;
  update public.sales set payment_status=v_status where id=p_sale_id and tenant_id=v_tenant;
  return jsonb_build_object('sale_id',p_sale_id,'total',v_sale.total,'paid',v_paid,'remaining',v_sale.total-v_paid,'payment_status',v_status);
end;
$$;
grant execute on function public.record_sale_payment(uuid,numeric,text,text,text) to authenticated;
