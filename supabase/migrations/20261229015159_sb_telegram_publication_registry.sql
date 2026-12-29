begin;
create table if not exists public.sb_telegram_posts (
  prediction_id bigint primary key,
  state text not null check (state in ('sending','posted','failed','uncertain','editing')),
  message_id bigint unique,
  last_status text check (last_status in ('PENDING','WON','LOST')),
  updated_at timestamptz not null default now(),
  check (state not in ('posted','editing') or (message_id is not null and message_id > 0))
);
alter table public.sb_telegram_posts enable row level security;
revoke all on public.sb_telegram_posts from anon, authenticated;
grant select,insert,update on public.sb_telegram_posts to authenticated;
create policy "Telegram publication admin access" on public.sb_telegram_posts
for all to authenticated
using (exists (select 1 from public.admin_users a where a.user_id=(select auth.uid())))
with check (exists (select 1 from public.admin_users a where a.user_id=(select auth.uid())));
commit;
