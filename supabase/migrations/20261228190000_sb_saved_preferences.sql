-- Account-scoped favorite clubs and fixtures. One bounded row per user.
-- No service key, privileged RPC, or access to other accounts.
begin;
create table if not exists public.sb_saved_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  clubs jsonb not null default '[]'::jsonb,
  matches jsonb not null default '[]'::jsonb,
  revision integer not null default 1,
  constraint sb_saved_clubs_limit check (
    case when jsonb_typeof(clubs) = 'array'
      then jsonb_array_length(clubs) <= 30 and octet_length(clubs::text) <= 60000
      else false end
  ),
  constraint sb_saved_matches_limit check (
    case when jsonb_typeof(matches) = 'array'
      then jsonb_array_length(matches) <= 150 and octet_length(matches::text) <= 120000
      else false end
  ),
  constraint sb_saved_revision_valid check (revision > 0)
);
alter table public.sb_saved_preferences enable row level security;
revoke all on public.sb_saved_preferences from public, anon, authenticated;
grant select, insert, update on public.sb_saved_preferences to authenticated;
create policy "Users read their saved preferences" on public.sb_saved_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users create their saved preferences" on public.sb_saved_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update their saved preferences" on public.sb_saved_preferences
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
commit;
