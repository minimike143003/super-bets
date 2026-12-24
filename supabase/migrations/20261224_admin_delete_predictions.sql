-- SUPER BETS — permitir apagar previsões apenas a administradores e auditar eliminações.
alter table public.prediction_audit_log
  drop constraint if exists prediction_audit_log_action_check;

alter table public.prediction_audit_log
  add constraint prediction_audit_log_action_check
  check (action in ('PUBLISHED','UPDATED','DELETED'));

drop policy if exists "Admins can delete free predictions" on public.predictions;
create policy "Admins can delete free predictions"
  on public.predictions
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins can delete VIP predictions" on public.vip_predictions;
create policy "Admins can delete VIP predictions"
  on public.vip_predictions
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
    )
  );

create or replace function public.log_prediction_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  old_row jsonb;
  new_row jsonb;
  prediction_key text;
begin
  if tg_op = 'DELETE' then
    old_row := to_jsonb(old);
    prediction_key := old_row->>'id';
    insert into public.prediction_audit_log
      (prediction_type, prediction_id, action, actor_id, old_data, new_data)
    values
      (case when tg_table_name = 'vip_predictions' then 'VIP' else 'FREE' end,
       prediction_key, 'DELETED', auth.uid(), old_row, null);
    return old;
  elsif tg_op = 'INSERT' then
    new_row := to_jsonb(new);
    insert into public.prediction_audit_log
      (prediction_type, prediction_id, action, actor_id, old_data, new_data)
    values
      (case when tg_table_name = 'vip_predictions' then 'VIP' else 'FREE' end,
       new_row->>'id', 'PUBLISHED', auth.uid(), null, new_row);
    return new;
  else
    old_row := to_jsonb(old);
    new_row := to_jsonb(new);
    if old_row is distinct from new_row then
      insert into public.prediction_audit_log
        (prediction_type, prediction_id, action, actor_id, old_data, new_data)
      values
        (case when tg_table_name = 'vip_predictions' then 'VIP' else 'FREE' end,
         new_row->>'id', 'UPDATED', auth.uid(), old_row, new_row);
    end if;
    return new;
  end if;
end;
$$;

drop trigger if exists predictions_audit_log on public.predictions;
create trigger predictions_audit_log
after insert or update or delete on public.predictions
for each row execute function public.log_prediction_audit();

drop trigger if exists vip_predictions_audit_log on public.vip_predictions;
create trigger vip_predictions_audit_log
after insert or update or delete on public.vip_predictions
for each row execute function public.log_prediction_audit();
