-- SUPER BETS push — additive migration, does not alter existing prediction or membership tables.
begin;
create table if not exists public.sb_push_settings (
  id integer primary key check (id=1),
  enabled boolean not null default false,
  public_key text,
  private_key text,
  cron_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  lease_until timestamptz not null default 'epoch',
  last_tick_at timestamptz
);
insert into public.sb_push_settings(id) values(1) on conflict(id) do nothing;
alter table public.sb_push_settings enable row level security;
revoke all on public.sb_push_settings from public, anon, authenticated;
grant select, insert, update, delete on public.sb_push_settings to service_role;
create table if not exists public.sb_push_subscriptions (
  endpoint_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription jsonb not null,
  watch jsonb not null default '[]'::jsonb,
  goals boolean not null default true,
  vip boolean not null default true,
  scores jsonb not null default '{}'::jsonb,
  vip_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_checked_at timestamptz,
  check (jsonb_typeof(watch)='array' and jsonb_array_length(watch)<=5)
);
alter table public.sb_push_subscriptions enable row level security;
revoke all on public.sb_push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.sb_push_subscriptions to service_role;
create index if not exists sb_push_subscriptions_user_idx on public.sb_push_subscriptions(user_id);
create index if not exists sb_push_subscriptions_check_idx on public.sb_push_subscriptions(last_checked_at nulls first);
commit;
