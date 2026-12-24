-- Comentários nas previsões gratuitas do SUPER BETS
create table if not exists public.prediction_comments (
  id uuid primary key default gen_random_uuid(),
  prediction_id bigint not null references public.predictions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_username text,
  author_display_name text,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists prediction_comments_prediction_created_idx
  on public.prediction_comments (prediction_id, created_at asc);

create or replace function public.set_prediction_comment_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    raise exception 'Não autorizado.';
  end if;

  select p.username, p.display_name
    into new.author_username, new.author_display_name
  from public.profiles p
  where p.user_id = new.user_id;

  if new.author_username is null or btrim(new.author_username) = '' then
    new.author_username := 'membro';
  end if;
  if new.author_display_name is null or btrim(new.author_display_name) = '' then
    new.author_display_name := new.author_username;
  end if;

  return new;
end;
$$;

drop trigger if exists set_prediction_comment_author_trigger on public.prediction_comments;
create trigger set_prediction_comment_author_trigger
before insert on public.prediction_comments
for each row execute function public.set_prediction_comment_author();

alter table public.prediction_comments enable row level security;

drop policy if exists "Anyone can read prediction comments" on public.prediction_comments;
create policy "Anyone can read prediction comments"
on public.prediction_comments for select
to anon, authenticated
using (true);

drop policy if exists "Authenticated users can comment" on public.prediction_comments;
create policy "Authenticated users can comment"
on public.prediction_comments for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users delete own comments or admins delete any" on public.prediction_comments;
create policy "Users delete own comments or admins delete any"
on public.prediction_comments for delete
to authenticated
using (
  auth.uid() = user_id
  or exists (select 1 from public.admin_users a where a.user_id = auth.uid())
);

grant select on public.prediction_comments to anon, authenticated;
grant insert, delete on public.prediction_comments to authenticated;
