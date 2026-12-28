-- Immediate VIP push on commit + a 20-second fallback for pending alerts / watched games.
-- Apply with the updated sb-push Edge Function; no client permissions are added.
begin;
alter table public.sb_push_settings
  add column if not exists vip_lease_until timestamptz not null default 'epoch';

create schema if not exists sb_push_private;
revoke all on schema sb_push_private from public, anon, authenticated;

create or replace function sb_push_private.notify_vip_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  minute_bucket text := floor(extract(epoch from clock_timestamp()) / 60)::bigint::text;
begin
  if not exists (
    select 1 from inserted_vip v
    where v.created_at <= now()
      and exists (select 1 from public.sb_push_subscriptions p where p.vip and p.vip_seen_at < v.created_at)
  ) then return null; end if;
  -- pg_net only starts the HTTP request after the publishing transaction commits.
  perform net.http_post(
    url := 'https://zrjrkbpjmkqveeyosavn.supabase.co/functions/v1/sb-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sb-cron-minute', minute_bucket,
      'x-sb-cron-signature', encode(extensions.hmac('sb-push:' || minute_bucket, s.cron_secret, 'sha256'), 'hex')
    ),
    body := '{"action":"dispatch","reason":"vip"}'::jsonb,
    timeout_milliseconds := 55000
  )
  from public.sb_push_settings s
  where s.id = 1 and s.enabled;
  return null;
exception when others then
  -- Publishing must never fail because push is unavailable. The scheduled job retries.
  raise warning 'SUPER BETS VIP push enqueue failed; scheduled retry remains active';
  return null;
end;
$$;
revoke all on function sb_push_private.notify_vip_published() from public, anon, authenticated;

create trigger sb_push_vip_publish
after insert on public.vip_predictions
referencing new table as inserted_vip
for each statement execute function sb_push_private.notify_vip_published();

-- Keep the existing cron job, but only invoke the Edge Function when there is work
-- or the ordinary 2-minute health heartbeat is due. No constant 3x/minute idle traffic.
select cron.alter_job(
  job_id := jobid,
  schedule := '20 seconds',
  command := $cron$
    select net.http_post(
      url := 'https://zrjrkbpjmkqveeyosavn.supabase.co/functions/v1/sb-push',
      headers := jsonb_build_object('Content-Type','application/json','x-sb-cron-minute',m.minute,'x-sb-cron-signature',encode(extensions.hmac('sb-push:'||m.minute,s.cron_secret,'sha256'),'hex')),
      body := '{"action":"dispatch"}'::jsonb,
      timeout_milliseconds := 55000
    )
    from public.sb_push_settings s
    cross join lateral (select floor(extract(epoch from now()) / 60)::bigint::text as minute) m
    where s.id=1 and s.enabled and (
      s.last_tick_at is null or s.last_tick_at < now() - interval '100 seconds'
      or (s.lease_until < now() and exists (
        select 1 from public.sb_push_subscriptions p where p.goals and p.watch <> '[]'::jsonb
      ))
      or (s.vip_lease_until < now() and exists (
        select 1 from public.sb_push_subscriptions p
        where p.vip and p.vip_seen_at < (select max(v.created_at) from public.vip_predictions v where v.created_at <= now())
      ))
    );
  $cron$
)
from cron.job where jobname='sb-push-dispatch';
commit;
