-- Run ONLY after deploying sb-push with verify_jwt=false and the private migration above.
-- The Edge Function verifies every user JWT itself and every scheduled request with a private random token.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
 'sb-push-dispatch',
 '*/2 * * * *',
 $job$
 select net.http_post(
   url := 'https://zrjrkbpjmkqveeyosavn.supabase.co/functions/v1/sb-push',
   headers := jsonb_build_object('Content-Type','application/json','x-sb-cron-secret',cron_secret),
   body := '{"action":"dispatch"}'::jsonb,
   timeout_milliseconds := 55000
 )
 from public.sb_push_settings where id=1 and enabled;
 $job$
);
update public.sb_push_settings set enabled=true where id=1;
-- Reversible pause: update public.sb_push_settings set enabled=false where id=1;
