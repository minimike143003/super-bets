-- Run only when there are opted-in pending predictions. Credentials remain in Vault.
SELECT cron.schedule('sb-auto-result-validation','*/3 * * * *',$job$
SELECT net.http_post(
 url:='https://zrjrkbpjmkqveeyosavn.supabase.co/functions/v1/sb-auto-results',
 headers:=jsonb_build_object('Content-Type','application/json','x-sb-result-key',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='sb_auto_result_machine_v1')),
 body:='{}'::jsonb,timeout_milliseconds:=45000
)
WHERE EXISTS (SELECT 1 FROM public.sb_auto_result_control WHERE id=1 AND enabled)
 AND (EXISTS (SELECT 1 FROM public.predictions WHERE status='PENDING' AND auto_result_config IS NOT NULL AND created_at>now()-interval '7 days')
 OR EXISTS (SELECT 1 FROM public.vip_predictions WHERE status='PENDING' AND auto_result_config IS NOT NULL AND created_at>now()-interval '7 days'));
$job$);
