-- Poll registered public messages once per minute; no work when synchronized.
SELECT cron.schedule('sb-telegram-result-reconciliation','* * * * *',$job$ SELECT sb_telegram_private.maintain_results(); $job$);
