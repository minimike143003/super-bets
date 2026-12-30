-- Reconcile only registered PUBLIC posts; never send a Telegram message here.
-- Separate machine credential in Vault and short-lived single-use tickets.
CREATE TABLE sb_telegram_private.result_control (
 id integer PRIMARY KEY CHECK(id=1), proof_hash bytea NOT NULL, enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE sb_telegram_private.result_jobs (
 prediction_id bigint PRIMARY KEY,
 target_status text NOT NULL CHECK(target_status IN ('PENDING','WON','LOST')),
 attempts integer NOT NULL DEFAULT 0,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','claimed','blocked')),
 ticket_hash bytea UNIQUE, expires_at timestamptz, retry_at timestamptz NOT NULL DEFAULT now(),
 message_id bigint, lock_at timestamptz
);
ALTER TABLE sb_telegram_private.result_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE sb_telegram_private.result_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sb_telegram_private.result_control,sb_telegram_private.result_jobs FROM PUBLIC,anon,authenticated;
DO $$ DECLARE k text := encode(extensions.gen_random_bytes(32),'hex'); BEGIN
 PERFORM vault.create_secret(k,'sb_telegram_result_machine_v1','SUPER BETS Telegram result reconciliation');
 INSERT INTO sb_telegram_private.result_control(id,proof_hash) VALUES(1,extensions.digest(k,'sha256'));
END $$;
CREATE FUNCTION sb_telegram_private.result_proof(p_proof text) RETURNS boolean
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(p_proof ~ '^[a-f0-9]{64}$' AND EXISTS(
 SELECT 1 FROM sb_telegram_private.result_control WHERE id=1 AND enabled AND proof_hash=extensions.digest(p_proof,'sha256')),false);
$$;
-- Claim the same editing lock used by the manual Worker path. No untrusted
-- chat ID, message ID, prediction content, or status is accepted.
CREATE FUNCTION sb_telegram_private.claim_result(p_ticket text,p_proof text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j sb_telegram_private.result_jobs%ROWTYPE; r public.sb_telegram_posts%ROWTYPE; p public.predictions%ROWTYPE;
BEGIN
 IF NOT sb_telegram_private.result_proof(p_proof) OR p_ticket IS NULL OR p_ticket !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT * INTO j FROM sb_telegram_private.result_jobs WHERE ticket_hash=extensions.digest(p_ticket,'sha256') AND state='queued' AND expires_at>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- A manual edit might have completed after maintenance queued the ticket.
 UPDATE public.sb_telegram_posts SET state='editing',updated_at=clock_timestamp()
 WHERE prediction_id=j.prediction_id AND state='posted' AND message_id>0
 AND last_status IS DISTINCT FROM (SELECT status FROM public.predictions WHERE id=j.prediction_id)
 AND EXISTS(SELECT 1 FROM public.predictions WHERE id=j.prediction_id AND status IN ('PENDING','WON','LOST'))
 RETURNING * INTO r;
 IF NOT FOUND THEN
  UPDATE sb_telegram_private.result_jobs SET ticket_hash=NULL,expires_at=NULL,retry_at=now()+interval '1 minute' WHERE prediction_id=j.prediction_id;
  RETURN NULL;
 END IF;
 SELECT * INTO p FROM public.predictions WHERE id=j.prediction_id;
 IF NOT FOUND OR p.status NOT IN ('PENDING','WON','LOST') THEN
  UPDATE public.sb_telegram_posts SET state='posted',updated_at=clock_timestamp() WHERE prediction_id=j.prediction_id AND state='editing' AND updated_at=r.updated_at;
  DELETE FROM sb_telegram_private.result_jobs WHERE prediction_id=j.prediction_id;
  RETURN NULL;
 END IF;
 UPDATE sb_telegram_private.result_jobs SET state='claimed',target_status=p.status,message_id=r.message_id,lock_at=r.updated_at,expires_at=now()+interval '3 minutes' WHERE prediction_id=j.prediction_id;
 RETURN jsonb_build_object('id',p.id,'match',p.match,'league',p.league,'market',p.market,'selection',p.selection,'odds',p.odds,'status',p.status,'created_at',p.created_at,'prediction_mode',p.prediction_mode,'live_moment',p.live_moment,'live_home_score',p.live_home_score,'live_away_score',p.live_away_score,'auto_result_at',p.auto_result_at,'auto_result_observation',p.auto_result_observation,'message_id',r.message_id,'message_kind',r.message_kind);
END $$;
CREATE FUNCTION sb_telegram_private.finish_result(p_ticket text,p_proof text,p_outcome text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j sb_telegram_private.result_jobs%ROWTYPE;
BEGIN
 IF NOT sb_telegram_private.result_proof(p_proof) OR p_ticket IS NULL OR p_ticket !~ '^[a-f0-9]{64}$' OR p_outcome IS NULL OR p_outcome NOT IN ('edited','failed','unknown') THEN RETURN false; END IF;
 SELECT * INTO j FROM sb_telegram_private.result_jobs WHERE ticket_hash=extensions.digest(p_ticket,'sha256') AND state='claimed' AND expires_at>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.sb_telegram_posts SET state='posted',
   last_status=CASE WHEN p_outcome='edited' THEN j.target_status WHEN p_outcome='unknown' THEN NULL ELSE last_status END,
   updated_at=clock_timestamp()
 WHERE prediction_id=j.prediction_id AND state='editing' AND message_id=j.message_id AND updated_at=j.lock_at;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_outcome='edited' THEN
  DELETE FROM sb_telegram_private.result_jobs WHERE prediction_id=j.prediction_id;
 ELSE
  UPDATE sb_telegram_private.result_jobs SET state=CASE WHEN attempts>=5 THEN 'blocked' ELSE 'queued' END,
   ticket_hash=NULL,expires_at=NULL,message_id=NULL,lock_at=NULL,retry_at=now()+interval '3 minutes' WHERE prediction_id=j.prediction_id;
 END IF;
 RETURN true;
END $$;
-- Expired automatic claims only: never release a manual lock owned by someone else.
-- A lost response can mean the edit succeeded; mark the registry uncertain and
-- reconcile the same message. A new send is never attempted.
CREATE FUNCTION sb_telegram_private.maintain_results() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j sb_telegram_private.result_jobs%ROWTYPE; ticket text; proof text; dispatched integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM sb_telegram_private.result_control WHERE id=1 AND enabled) THEN RETURN 0; END IF;
 SELECT decrypted_secret INTO proof FROM vault.decrypted_secrets WHERE name='sb_telegram_result_machine_v1';
 IF NOT sb_telegram_private.result_proof(proof) THEN RETURN 0; END IF;
 FOR j IN SELECT * FROM sb_telegram_private.result_jobs WHERE state='claimed' AND expires_at<=now() FOR UPDATE SKIP LOCKED LOOP
  UPDATE public.sb_telegram_posts SET state='posted',last_status=NULL,updated_at=clock_timestamp()
   WHERE prediction_id=j.prediction_id AND state='editing' AND message_id=j.message_id AND updated_at=j.lock_at;
  UPDATE sb_telegram_private.result_jobs SET state=CASE WHEN attempts>=5 THEN 'blocked' ELSE 'queued' END,
   ticket_hash=NULL,expires_at=NULL,message_id=NULL,lock_at=NULL,retry_at=now()+interval '3 minutes' WHERE prediction_id=j.prediction_id;
 END LOOP;
 -- Remove jobs already reconciled manually or no longer registered.
 DELETE FROM sb_telegram_private.result_jobs q WHERE q.state<>'claimed' AND NOT EXISTS(
  SELECT 1 FROM public.sb_telegram_posts t JOIN public.predictions p ON p.id=t.prediction_id
  WHERE t.prediction_id=q.prediction_id AND t.state IN ('posted','editing') AND t.message_id>0
    AND t.last_status IS DISTINCT FROM p.status AND p.status IN ('PENDING','WON','LOST'));
 -- Claim only known messages. An updated result can re-open an exhausted job.
 INSERT INTO sb_telegram_private.result_jobs(prediction_id,target_status)
 SELECT p.id,p.status FROM public.sb_telegram_posts t JOIN public.predictions p ON p.id=t.prediction_id
 WHERE t.state='posted' AND t.message_id>0 AND t.last_status IS DISTINCT FROM p.status AND p.status IN ('PENDING','WON','LOST')
 AND NOT EXISTS(SELECT 1 FROM sb_telegram_private.result_jobs q WHERE q.prediction_id=p.id AND (q.target_status=p.status OR q.state='claimed'))
 ORDER BY t.updated_at ASC LIMIT 50
 ON CONFLICT(prediction_id) DO UPDATE SET target_status=excluded.target_status,attempts=0,state='queued',ticket_hash=NULL,expires_at=NULL,retry_at=now(),message_id=NULL,lock_at=NULL
 WHERE sb_telegram_private.result_jobs.state<>'claimed' AND sb_telegram_private.result_jobs.target_status IS DISTINCT FROM excluded.target_status;
 UPDATE sb_telegram_private.result_jobs SET state='blocked',ticket_hash=NULL,expires_at=NULL WHERE state='queued' AND attempts>=5 AND (expires_at IS NULL OR expires_at<=now());
 FOR j IN SELECT q.* FROM sb_telegram_private.result_jobs q JOIN public.sb_telegram_posts t ON t.prediction_id=q.prediction_id
 WHERE q.state='queued' AND q.attempts<5 AND q.retry_at<=now() AND (q.expires_at IS NULL OR q.expires_at<=now()) AND t.state='posted'
 ORDER BY q.retry_at LIMIT 8 FOR UPDATE OF q SKIP LOCKED LOOP
  BEGIN
   ticket:=encode(extensions.gen_random_bytes(32),'hex');
   UPDATE sb_telegram_private.result_jobs SET ticket_hash=extensions.digest(ticket,'sha256'),expires_at=now()+interval '2 minutes',attempts=attempts+1,retry_at=now()+interval '3 minutes' WHERE prediction_id=j.prediction_id;
   PERFORM net.http_post(url:='https://super-bets.minimike143003.workers.dev/api/telegram/result-dispatch',
    headers:=jsonb_build_object('Content-Type','application/json','x-sb-result-ticket',ticket,'x-sb-result-proof',proof),body:='{}'::jsonb,timeout_milliseconds:=45000);
   dispatched:=dispatched+1;
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Telegram result reconciliation could not be queued';
  END;
 END LOOP;
 RETURN dispatched;
END $$;
-- Only the narrowly scoped anonymous RPC wrappers can use the private claim/finish.
-- Both require an independent private machine proof AND short-lived one-use ticket.
REVOKE ALL ON FUNCTION sb_telegram_private.result_proof(text),sb_telegram_private.maintain_results(),sb_telegram_private.claim_result(text,text),sb_telegram_private.finish_result(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION sb_telegram_private.claim_result(text,text),sb_telegram_private.finish_result(text,text,text) TO anon;
CREATE FUNCTION public.sb_telegram_claim_result(p_ticket text,p_proof text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT sb_telegram_private.claim_result(p_ticket,p_proof); $$;
CREATE FUNCTION public.sb_telegram_finish_result(p_ticket text,p_proof text,p_outcome text) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT sb_telegram_private.finish_result(p_ticket,p_proof,p_outcome); $$;
REVOKE ALL ON FUNCTION public.sb_telegram_claim_result(text,text),public.sb_telegram_finish_result(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sb_telegram_claim_result(text,text),public.sb_telegram_finish_result(text,text,text) TO anon;
NOTIFY pgrst,'reload schema';
