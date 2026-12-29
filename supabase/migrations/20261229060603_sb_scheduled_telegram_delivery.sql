begin;
-- Only scheduled public posts may use the official public channel.
alter table public.scheduled_predictions
  add column telegram_auto boolean not null default false,
  add column telegram_card text,
  add constraint scheduled_telegram_public_only check (not telegram_auto or prediction_type='FREE'),
  add constraint scheduled_telegram_card_size check (
    telegram_card is null or (telegram_auto and octet_length(telegram_card)<=530000 and telegram_card like 'data:image/jpeg;base64,%')
  );
-- The owner asked to enable automatic delivery for outstanding public schedules.
-- Never backfill previously published predictions or expose VIP records.
update public.scheduled_predictions set telegram_auto=true where prediction_type='FREE' and status='SCHEDULED';

-- pg_net's queue contains short-lived delivery tickets (and existing push signatures).
-- The app does not access these service-internal tables; cron/owner retain access.
revoke all on table net.http_request_queue, net._http_response from public, anon, authenticated;

create schema sb_telegram_private;
revoke all on schema sb_telegram_private from public, anon, authenticated;
grant usage on schema sb_telegram_private to anon;
create table sb_telegram_private.jobs (
  schedule_id uuid primary key references public.scheduled_predictions(id) on delete cascade,
  prediction_id bigint not null unique,
  state text not null default 'queued' check (state in ('queued','claimed','done','skipped')),
  ticket_hash bytea unique,
  expires_at timestamptz,
  attempts integer not null default 0,
  sent_status text check (sent_status is null or sent_status in ('PENDING','WON','LOST')),
  created_at timestamptz not null default now()
);
alter table sb_telegram_private.jobs enable row level security;
revoke all on table sb_telegram_private.jobs from public, anon, authenticated;
create index sb_telegram_jobs_pending_idx on sb_telegram_private.jobs(expires_at) where state in ('queued','claimed');

-- Called only by the publication trigger and maintenance cron. A random 256-bit
-- single-use ticket is stored only as a hash; the raw ticket is sent over TLS.
create function sb_telegram_private.dispatch(p_schedule uuid)
returns void language plpgsql security definer set search_path='' as $$
declare j sb_telegram_private.jobs%rowtype; ticket text;
begin
  select * into j from sb_telegram_private.jobs
    where schedule_id=p_schedule and state='queued' and attempts<5
      and (expires_at is null or expires_at<=now())
    for update skip locked;
  if not found then return; end if;
  -- Manual sends and automatic sends share the exact same registry.
  if exists(select 1 from public.sb_telegram_posts where prediction_id=j.prediction_id) then
    update sb_telegram_private.jobs set state='skipped',ticket_hash=null,expires_at=null where schedule_id=j.schedule_id;
    return;
  end if;
  ticket:=encode(extensions.gen_random_bytes(32),'hex');
  update sb_telegram_private.jobs set ticket_hash=extensions.digest(ticket,'sha256'),
      expires_at=now()+interval '90 seconds',attempts=attempts+1 where schedule_id=j.schedule_id;
  perform net.http_post(
    url:='https://super-bets.minimike143003.workers.dev/api/telegram/scheduled-dispatch',
    headers:=jsonb_build_object('Content-Type','application/json','x-sb-schedule-ticket',ticket),
    body:='{}'::jsonb,
    timeout_milliseconds:=55000
  );
end; $$;
revoke all on function sb_telegram_private.dispatch(uuid) from public, anon, authenticated;

-- The existing publication cron writes a real prediction before flipping status.
-- pg_net sends only after commit, so a failed publication can never post to Telegram.
create function sb_telegram_private.on_published()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.status='SCHEDULED' and new.status='PUBLISHED' and new.telegram_auto and new.prediction_type='FREE'
     and new.published_prediction_id ~ '^[1-9][0-9]{0,14}$' then
    begin
      insert into sb_telegram_private.jobs(schedule_id,prediction_id)
        values(new.id,new.published_prediction_id::bigint) on conflict do nothing;
      perform sb_telegram_private.dispatch(new.id);
    exception when others then
      -- Do not roll back actual website publication if the queue is temporarily offline.
      raise warning 'Scheduled Telegram enqueue failed; maintenance will recover';
    end;
  end if;
  return new;
end; $$;
revoke all on function sb_telegram_private.on_published() from public, anon, authenticated;
create trigger sb_telegram_enqueue_published after update of status on public.scheduled_predictions
for each row execute function sb_telegram_private.on_published();

-- Machine-only authorization: the private definer requires an unexpired, unclaimed,
-- cryptographically random ticket for exactly one previously published FREE record.
-- No user identity, service role key, bot token, arbitrary text, or target is accepted.
create function sb_telegram_private.claim(p_ticket text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j sb_telegram_private.jobs%rowtype; s public.scheduled_predictions%rowtype;
        p public.predictions%rowtype; reserved bigint;
begin
  if p_ticket is null or p_ticket !~ '^[a-f0-9]{64}$' then return null; end if;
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
revoke all on function sb_telegram_private.claim(text) from public, anon, authenticated;
grant execute on function sb_telegram_private.claim(text) to anon;

create function public.sb_telegram_claim_scheduled(p_ticket text)
returns jsonb language sql security invoker set search_path='' as $$
  select sb_telegram_private.claim(p_ticket);
$$;
revoke all on function public.sb_telegram_claim_scheduled(text) from public, anon, authenticated;
grant execute on function public.sb_telegram_claim_scheduled(text) to anon;

-- Same ticket can finish the single reserved attempt, never reserve another.
create function sb_telegram_private.finish(p_ticket text,p_state text,p_message_id bigint,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j sb_telegram_private.jobs%rowtype;
begin
  if p_ticket is null or p_ticket !~ '^[a-f0-9]{64}$' or p_state is null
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
revoke all on function sb_telegram_private.finish(text,text,bigint,text) from public, anon, authenticated;
grant execute on function sb_telegram_private.finish(text,text,bigint,text) to anon;
create function public.sb_telegram_finish_scheduled(p_ticket text,p_state text,p_message_id bigint,p_kind text)
returns boolean language sql security invoker set search_path='' as $$
  select sb_telegram_private.finish(p_ticket,p_state,p_message_id,p_kind);
$$;
revoke all on function public.sb_telegram_finish_scheduled(text,text,bigint,text) from public, anon, authenticated;
grant execute on function public.sb_telegram_finish_scheduled(text,text,bigint,text) to anon;

-- Recovery only repeats unclaimed requests. A claimed request that disappears
-- can have been accepted by Telegram; mark it uncertain, never send it again.
create function sb_telegram_private.maintain()
returns void language plpgsql security definer set search_path='' as $$
declare j sb_telegram_private.jobs%rowtype;
begin
  insert into sb_telegram_private.jobs(schedule_id,prediction_id)
  select s.id,p.id from public.scheduled_predictions s
    join public.predictions p on p.id::text=s.published_prediction_id
    where s.telegram_auto and s.prediction_type='FREE' and s.status='PUBLISHED'
      and not exists(select 1 from sb_telegram_private.jobs q where q.schedule_id=s.id)
  order by s.published_at limit 30 on conflict do nothing;
  for j in select * from sb_telegram_private.jobs
    where state='claimed' and expires_at<=now() for update skip locked loop
      update public.sb_telegram_posts set state='uncertain',updated_at=now() where prediction_id=j.prediction_id and state='sending';
      update sb_telegram_private.jobs set state='done',ticket_hash=null,expires_at=null where schedule_id=j.schedule_id;
      update public.scheduled_predictions set telegram_card=null where id=j.schedule_id;
  end loop;
  for j in select * from sb_telegram_private.jobs
    where state='queued' and attempts>=5 and expires_at<=now() for update skip locked loop
      insert into public.sb_telegram_posts(prediction_id,state,message_kind) values(j.prediction_id,'failed','text') on conflict do nothing;
      update sb_telegram_private.jobs set state='done',ticket_hash=null,expires_at=null where schedule_id=j.schedule_id;
      update public.scheduled_predictions set telegram_card=null where id=j.schedule_id;
  end loop;
  for j in select * from sb_telegram_private.jobs
    where state='queued' and attempts<5 and (expires_at is null or expires_at<=now()) order by created_at limit 10 loop
      begin perform sb_telegram_private.dispatch(j.schedule_id);
      exception when others then raise warning 'Scheduled Telegram dispatch could not be queued'; end;
  end loop;
end; $$;
revoke all on function sb_telegram_private.maintain() from public, anon, authenticated;
select cron.schedule('sb-telegram-scheduled-recovery','* * * * *',$cron$select sb_telegram_private.maintain();$cron$);
commit;
