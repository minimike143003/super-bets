-- SUPER BETS — Publicação agendada automática
-- Executar uma única vez no Supabase SQL Editor.
-- Usa pg_cron para publicar previsões agendadas a cada minuto.

create extension if not exists pg_cron with schema pg_catalog;

create table if not exists public.scheduled_predictions (
  id uuid primary key default gen_random_uuid(),
  prediction_type text not null check (prediction_type in ('FREE','VIP')),
  match text not null,
  league text,
  market text not null,
  selection text not null,
  odds numeric(10,2) not null check (odds > 1),
  stake_eur numeric(10,2),
  analysis text,
  scheduled_for timestamptz not null,
  status text not null default 'SCHEDULED' check (status in ('SCHEDULED','PUBLISHED','CANCELLED')),
  created_by uuid references auth.users(id) on delete set null,
  published_prediction_id uuid,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scheduled_predictions_due_idx
  on public.scheduled_predictions (scheduled_for)
  where status = 'SCHEDULED';

create index if not exists scheduled_predictions_created_idx
  on public.scheduled_predictions (created_at desc);

alter table public.scheduled_predictions enable row level security;

drop policy if exists "Admins manage scheduled predictions" on public.scheduled_predictions;
create policy "Admins manage scheduled predictions"
on public.scheduled_predictions
for all
to authenticated
using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

grant select, insert, update, delete on public.scheduled_predictions to authenticated;

create or replace function public.publish_due_super_bets_predictions()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  item public.scheduled_predictions%rowtype;
  new_prediction_id uuid;
  published_count integer := 0;
begin
  for item in
    select *
    from public.scheduled_predictions
    where status = 'SCHEDULED'
      and scheduled_for <= now()
    order by scheduled_for asc
    for update skip locked
  loop
    if item.prediction_type = 'FREE' then
      insert into public.predictions (match, league, market, selection, odds, stake_eur, status)
      values (item.match, item.league, item.market, item.selection, item.odds, coalesce(item.stake_eur, 10.00), 'PENDING')
      returning id into new_prediction_id;
    else
      insert into public.vip_predictions (match, league, market, selection, odds, analysis, status, created_by)
      values (item.match, item.league, item.market, item.selection, item.odds, item.analysis, 'PENDING', item.created_by)
      returning id into new_prediction_id;
    end if;

    update public.scheduled_predictions
    set status = 'PUBLISHED',
        published_prediction_id = new_prediction_id,
        published_at = now(),
        updated_at = now()
    where id = item.id;

    published_count := published_count + 1;
  end loop;

  return published_count;
end;
$$;

revoke all on function public.publish_due_super_bets_predictions() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'super-bets-publish-scheduled') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'super-bets-publish-scheduled';
  end if;
end $$;

select cron.schedule(
  'super-bets-publish-scheduled',
  '* * * * *',
  'select public.publish_due_super_bets_predictions();'
);
