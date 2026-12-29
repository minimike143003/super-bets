-- Pre-launch only. No billing, paid entitlements or payment data.
create table public.sb_vip_offer (
  id smallint primary key check (id = 1),
  price_cents integer not null check (price_cents between 100 and 100000),
  currency text not null default 'EUR' check (currency = 'EUR'),
  billing_interval text not null default 'month' check (billing_interval = 'month'),
  phase text not null default 'interest' check (phase = 'interest')
);
insert into public.sb_vip_offer (id, price_cents) values (1, 499);
alter table public.sb_vip_offer enable row level security;
revoke all on public.sb_vip_offer from public, anon, authenticated;
grant select on public.sb_vip_offer to anon, authenticated;
create policy sb_vip_offer_read on public.sb_vip_offer for select to anon, authenticated using (true);

create table public.sb_vip_interest (
  user_id uuid primary key references auth.users(id) on delete cascade,
  price_cents integer not null check (price_cents between 100 and 100000),
  created_at timestamptz not null default now()
);
alter table public.sb_vip_interest enable row level security;
revoke all on public.sb_vip_interest from public, anon, authenticated;
grant select, delete on public.sb_vip_interest to authenticated;
grant insert (user_id, price_cents) on public.sb_vip_interest to authenticated;
create policy sb_vip_interest_own_read on public.sb_vip_interest for select to authenticated using ((select auth.uid()) = user_id);
create policy sb_vip_interest_admin_read on public.sb_vip_interest for select to authenticated using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
create policy sb_vip_interest_own_insert on public.sb_vip_interest for insert to authenticated with check (
  (select auth.uid()) = user_id
  and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  and price_cents = (select o.price_cents from public.sb_vip_offer o where o.id = 1 and o.phase = 'interest')
  and not public.is_user_vip_banned((select auth.uid()))
  and not exists (select 1 from public.vip_members m where m.user_id = (select auth.uid()))
);
create policy sb_vip_interest_own_delete on public.sb_vip_interest for delete to authenticated using ((select auth.uid()) = user_id);

create function public.sb_admin_vip_business_summary() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare price integer; total bigint; eligible bigint; members bigint; pending bigint;
begin
  if auth.uid() is null or not exists (select 1 from public.admin_users a where a.user_id = auth.uid()) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select o.price_cents into strict price from public.sb_vip_offer o where o.id = 1;
  select count(*) into total from public.sb_vip_interest;
  select count(*) into eligible from public.sb_vip_interest i where i.price_cents = price
    and not exists (select 1 from public.vip_members m where m.user_id = i.user_id)
    and not exists (select 1 from public.vip_bans b where b.user_id = i.user_id);
  select count(*) into members from public.vip_members;
  select count(distinct r.user_id) into pending from public.vip_requests r where r.status='PENDING';
  return jsonb_build_object('price_cents',price,'interest_total',total,'interest_eligible',eligible,
    'member_count',members,'pending_requests',pending,'potential_cents',eligible*price,
    'target_cents',50000,'target_members',ceil(50000.0/price),'phase','interest','payments_configured',false);
end;
$$;
revoke all on function public.sb_admin_vip_business_summary() from public, anon, authenticated;
grant execute on function public.sb_admin_vip_business_summary() to authenticated;
