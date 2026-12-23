-- SUPER BETS — corrigir auditoria para IDs FREE numéricos e VIP UUID
-- A tabela predictions usa IDs numéricos; vip_predictions usa UUID.
-- Guardamos ambos como texto para suportar os dois formatos.

alter table public.prediction_audit_log
  alter column prediction_id type text
  using prediction_id::text;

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
