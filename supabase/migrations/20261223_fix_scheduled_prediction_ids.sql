-- SUPER BETS — Corrigir IDs FREE (bigint) e VIP (uuid) na publicação agendada e auditoria
-- Executar uma única vez no Supabase SQL Editor.

-- Um campo textual consegue guardar IDs bigint (FREE) e UUID (VIP).
alter table public.scheduled_predictions
  alter column published_prediction_id type text
  using published_prediction_id::text;

alter table public.prediction_audit_log
  alter column prediction_id type text
  using prediction_id::text;

-- Recriar a função de auditoria sem conversão forçada para UUID.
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
        to_jsonb(new)->>'id',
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
        to_jsonb(new)->>'id',
        'UPDATED',
        auth.uid(),
        to_jsonb(old),
        to_jsonb(new)
      );
  end if;

  return new;
end;
$$;

-- Recriar a função de publicação para suportar os dois tipos de ID.
create or replace function public.publish_due_super_bets_predictions()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  item public.scheduled_predictions%rowtype;
  new_prediction_id text;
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
      returning id::text into new_prediction_id;
    else
      insert into public.vip_predictions (match, league, market, selection, odds, analysis, status, created_by)
      values (item.match, item.league, item.market, item.selection, item.odds, item.analysis, 'PENDING', item.created_by)
      returning id::text into new_prediction_id;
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
