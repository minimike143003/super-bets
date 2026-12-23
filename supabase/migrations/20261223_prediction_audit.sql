-- SUPER BETS — Fase 1: transparência e histórico de alterações
-- Executar uma única vez no Supabase SQL Editor.
-- Cria um registo de auditoria para previsões gratuitas e VIP.
-- Não altera previsões existentes nem os respetivos estados.

create table if not exists public.prediction_audit_log (
  id bigint generated always as identity primary key,
  prediction_type text not null check (prediction_type in ('FREE','VIP')),
  prediction_id uuid not null,
  action text not null check (action in ('PUBLISHED','UPDATED')),
  actor_id uuid,
  old_data jsonb,
  new_data jsonb,
  changed_at timestamptz not null default now()
);

create index if not exists prediction_audit_log_prediction_idx
  on public.prediction_audit_log (prediction_type, prediction_id, changed_at desc);

create index if not exists prediction_audit_log_changed_at_idx
  on public.prediction_audit_log (changed_at desc);

alter table public.prediction_audit_log enable row level security;

drop policy if exists "Admins can read prediction audit log"
  on public.prediction_audit_log;

create policy "Admins can read prediction audit log"
  on public.prediction_audit_log
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

revoke all on public.prediction_audit_log from anon, authenticated;
grant select on public.prediction_audit_log to authenticated;
grant usage, select on sequence public.prediction_audit_log_id_seq to authenticated;

create or replace function public.log_prediction_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.prediction_audit_log
      (prediction_type, prediction_id, action, actor_id, old_data, new_data)
    values
      (
        case when tg_table_name = 'vip_predictions' then 'VIP' else 'FREE' end,
        (to_jsonb(new)->>'id')::uuid,
        'PUBLISHED',
        auth.uid(),
        null,
        to_jsonb(new)
      );
    return new;
  end if;

  if to_jsonb(old) is distinct from to_jsonb(new) then
    insert into public.prediction_audit_log
      (prediction_type, prediction_id, action, actor_id, old_data, new_data)
    values
      (
        case when tg_table_name = 'vip_predictions' then 'VIP' else 'FREE' end,
        (to_jsonb(new)->>'id')::uuid,
        'UPDATED',
        auth.uid(),
        to_jsonb(old),
        to_jsonb(new)
      );
  end if;

  return new;
end;
$$;

drop trigger if exists predictions_audit_log on public.predictions;
create trigger predictions_audit_log
after insert or update on public.predictions
for each row execute function public.log_prediction_audit();

drop trigger if exists vip_predictions_audit_log on public.vip_predictions;
create trigger vip_predictions_audit_log
after insert or update on public.vip_predictions
for each row execute function public.log_prediction_audit();

-- Verificação rápida após executar:
-- select prediction_type, action, count(*)
-- from public.prediction_audit_log
-- group by prediction_type, action
-- order by prediction_type, action;
