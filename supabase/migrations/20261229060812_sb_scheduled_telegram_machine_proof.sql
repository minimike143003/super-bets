begin;
-- pg_net's extension owner has a PUBLIC grant which this project role cannot revoke.
-- Tickets are therefore insufficient on their own: the worker additionally proves
-- possession of its runtime bot-secret-derived machine credential, registered via
-- the authenticated admin flow. No raw proof is stored in the database or queue.
revoke all on function public.sb_telegram_claim_scheduled(text) from public, anon, authenticated;
revoke all on function sb_telegram_private.claim(text) from public, anon, authenticated;
revoke all on function public.sb_telegram_finish_scheduled(text,text,bigint,text) from public, anon, authenticated;
revoke all on function sb_telegram_private.finish(text,text,bigint,text) from public, anon, authenticated;
create table sb_telegram_private.machine (
  id integer primary key check(id=1),
  proof_hash bytea not null check(octet_length(proof_hash)=32),
  updated_at timestamptz not null default now()
);
alter table sb_telegram_private.machine enable row level security;
revoke all on table sb_telegram_private.machine from public, anon, authenticated;
grant usage on schema sb_telegram_private to authenticated;

create function sb_telegram_private.register_machine(p_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.admin_users where user_id=auth.uid()) then
    raise exception 'Acesso reservado à administração' using errcode='42501';
  end if;
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  insert into sb_telegram_private.machine(id,proof_hash) values(1,decode(p_hash,'hex'))
    on conflict(id) do update set proof_hash=excluded.proof_hash,updated_at=now()
      where sb_telegram_private.machine.proof_hash is distinct from excluded.proof_hash;
  return true;
end; $$;
revoke all on function sb_telegram_private.register_machine(text) from public, anon, authenticated;
grant execute on function sb_telegram_private.register_machine(text) to authenticated;
create function public.sb_admin_register_telegram_dispatch(p_hash text)
returns boolean language sql security invoker set search_path='' as $$
  select sb_telegram_private.register_machine(p_hash);
$$;
revoke all on function public.sb_admin_register_telegram_dispatch(text) from public, anon, authenticated;
grant execute on function public.sb_admin_register_telegram_dispatch(text) to authenticated;

create function sb_telegram_private.valid_proof(p_proof text)
returns boolean language sql security invoker set search_path='' as $$
  select coalesce(p_proof ~ '^[a-f0-9]{64}$' and exists(
    select 1 from sb_telegram_private.machine where id=1 and proof_hash=extensions.digest(p_proof,'sha256')
  ),false);
$$;
revoke all on function sb_telegram_private.valid_proof(text) from public, anon, authenticated;

create function sb_telegram_private.claim(p_ticket text,p_proof text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j sb_telegram_private.jobs%rowtype; s public.scheduled_predictions%rowtype;
        p public.predictions%rowtype; reserved bigint;
begin
  if not sb_telegram_private.valid_proof(p_proof) or p_ticket is null or p_ticket !~ '^[a-f0-9]{64}$' then return null; end if;
  select * into j from sb_telegram_private.jobs
    where ticket_hash=extensions.digest(p_ticket,'sha256') and state='queued' and expires_at>now()
    for update;
  if not found then return null; end if;
  select * into s from public.scheduled_predictions
    where id=j.schedule_id and prediction_type='FREE' and telegram_auto and status='PUBLISHED'
      and published_prediction_id=j.prediction_id::text;
  if not found then return null; end if;
  select * into p from public.predictions where id=j.prediction_id;
  if not found or p.status not in ('PENDING','WON','LOST') then return null; end if;
  insert into public.sb_telegram_posts(prediction_id,state,message_kind)
    values(p.id,'sending',case when s.telegram_card is null then 'text' else 'photo' end)
    on conflict(prediction_id) do nothing returning prediction_id into reserved;
  if reserved is null then
    update sb_telegram_private.jobs set state='skipped',ticket_hash=null,expires_at=null where schedule_id=j.schedule_id;
    return null;
  end if;
  update sb_telegram_private.jobs set state='claimed',sent_status=p.status,expires_at=now()+interval '10 minutes'
    where schedule_id=j.schedule_id;
  return jsonb_build_object('id',p.id,'match',p.match,'league',p.league,'market',p.market,
    'selection',p.selection,'odds',p.odds,'status',p.status,'created_at',p.created_at,'card',s.telegram_card);
end; $$;
revoke all on function sb_telegram_private.claim(text,text) from public, anon, authenticated;
grant execute on function sb_telegram_private.claim(text,text) to anon;

create function public.sb_telegram_claim_scheduled(p_ticket text,p_proof text)
returns jsonb language sql security invoker set search_path='' as $$
  select sb_telegram_private.claim(p_ticket,p_proof);
$$;
revoke all on function public.sb_telegram_claim_scheduled(text,text) from public, anon, authenticated;
grant execute on function public.sb_telegram_claim_scheduled(text,text) to anon;

-- Same ticket can finish the single reserved attempt, never reserve another.
create function sb_telegram_private.finish(p_ticket text,p_proof text,p_state text,p_message_id bigint,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j sb_telegram_private.jobs%rowtype;
begin
  if not sb_telegram_private.valid_proof(p_proof) or p_ticket is null or p_ticket !~ '^[a-f0-9]{64}$' or p_state is null
    or p_state not in ('posted','failed','uncertain') or p_kind is null or p_kind not in ('text','photo')
    or (p_state='posted' and (p_message_id is null or p_message_id<=0))
    or (p_state<>'posted' and p_message_id is not null) then return false; end if;
  select * into j from sb_telegram_private.jobs
    where ticket_hash=extensions.digest(p_ticket,'sha256') and state='claimed' and expires_at>now()
    for update;
  if not found then return false; end if;
  update public.sb_telegram_posts set state=p_state,message_id=p_message_id,
    last_status=case when p_state='posted' then j.sent_status else null end,
    message_kind=p_kind,updated_at=now()
    where prediction_id=j.prediction_id and state='sending';
  if not found then return false; end if;
  update sb_telegram_private.jobs set state='done',ticket_hash=null,expires_at=null where schedule_id=j.schedule_id;
  -- The saved JPEG is only needed until delivery has been attempted.
  update public.scheduled_predictions set telegram_card=null where id=j.schedule_id;
  return true;
end; $$;
revoke all on function sb_telegram_private.finish(text,text,text,bigint,text) from public, anon, authenticated;
grant execute on function sb_telegram_private.finish(text,text,text,bigint,text) to anon;
create function public.sb_telegram_finish_scheduled(p_ticket text,p_proof text,p_state text,p_message_id bigint,p_kind text)
returns boolean language sql security invoker set search_path='' as $$
  select sb_telegram_private.finish(p_ticket,p_proof,p_state,p_message_id,p_kind);
$$;
revoke all on function public.sb_telegram_finish_scheduled(text,text,text,bigint,text) from public, anon, authenticated;
grant execute on function public.sb_telegram_finish_scheduled(text,text,text,bigint,text) to anon;

commit;
