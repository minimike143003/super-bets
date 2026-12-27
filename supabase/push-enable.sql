-- Rotate the dedicated dispatch secret and sign the current minute; never queue the secret itself.
create extension if not exists pg_cron;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net with schema extensions;
update public.sb_push_settings set enabled=false,cron_secret=replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') where id=1;
select cron.schedule('sb-push-dispatch','*/2 * * * *',$job$
 select net.http_post(
 url := 'https://zrjrkbpjmkqveeyosavn.supabase.co/functions/v1/sb-push',
 headers := jsonb_build_object('Content-Type','application/json','x-sb-cron-minute',m.minute,'x-sb-cron-signature',encode(extensions.hmac('sb-push:'||m.minute,s.cron_secret,'sha256'),'hex')),
 body := '{"action":"dispatch"}'::jsonb,
 timeout_milliseconds := 55000)
 from public.sb_push_settings s cross join lateral (select floor(extract(epoch from now())/60)::bigint::text as minute) m
 where s.id=1 and s.enabled;
 $job$);
update public.sb_push_settings set enabled=true where id=1;
