-- Tracking réel des clics sur les liens de campagne (inspiré du flux short-link d'AdPulse).
create table if not exists public.marketing_click_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  campaign_id uuid not null references public.marketing_campaigns(id) on delete cascade,
  clicked_at timestamptz not null default now(),
  referrer text,
  user_agent text
);
create index if not exists marketing_click_events_campaign_date_idx
  on public.marketing_click_events(campaign_id, clicked_at desc);
alter table public.marketing_click_events enable row level security;
drop policy if exists "marketing clicks tenant read" on public.marketing_click_events;
create policy "marketing clicks tenant read" on public.marketing_click_events
  for select to authenticated using (tenant_id = public.current_tenant_id());
grant select on public.marketing_click_events to authenticated;

create or replace function public.track_marketing_click(
  p_campaign_id uuid,
  p_referrer text default null,
  p_user_agent text default null
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant uuid;
  v_destination text;
begin
  select tenant_id, destination_url into v_tenant, v_destination
  from public.marketing_campaigns
  where id = p_campaign_id and status = 'active';
  if v_destination is null then raise exception 'Campagne introuvable ou inactive.'; end if;
  insert into public.marketing_click_events(tenant_id,campaign_id,referrer,user_agent)
  values(v_tenant,p_campaign_id,left(p_referrer,500),left(p_user_agent,500));
  update public.marketing_campaigns set clicks = clicks + 1
  where id = p_campaign_id and tenant_id = v_tenant;
  return v_destination;
end;
$$;
revoke all on function public.track_marketing_click(uuid,text,text) from public;
grant execute on function public.track_marketing_click(uuid,text,text) to anon, authenticated;
