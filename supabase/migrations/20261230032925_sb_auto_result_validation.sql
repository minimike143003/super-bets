-- No historical prediction is enrolled. Only explicitly linked future publications.
ALTER TABLE public.predictions ADD COLUMN auto_result_config jsonb, ADD COLUMN auto_result_observation jsonb, ADD COLUMN auto_result_at timestamptz;
ALTER TABLE public.vip_predictions ADD COLUMN auto_result_config jsonb, ADD COLUMN auto_result_observation jsonb, ADD COLUMN auto_result_at timestamptz;
ALTER TABLE public.predictions ADD CONSTRAINT predictions_auto_result_object CHECK (auto_result_config IS NULL OR jsonb_typeof(auto_result_config)='object');
ALTER TABLE public.vip_predictions ADD CONSTRAINT vip_predictions_auto_result_object CHECK (auto_result_config IS NULL OR jsonb_typeof(auto_result_config)='object');
CREATE INDEX predictions_auto_pending_idx ON public.predictions(created_at DESC) WHERE status='PENDING' AND auto_result_config IS NOT NULL;
CREATE INDEX vip_predictions_auto_pending_idx ON public.vip_predictions(created_at DESC) WHERE status='PENDING' AND auto_result_config IS NOT NULL;
-- Dedicated machine credential (NOT a Telegram or Supabase service-role token).
-- Store the random credential in Vault, only its digest in a service-role table.
CREATE TABLE public.sb_auto_result_control (id integer PRIMARY KEY CHECK(id=1), secret_hash text NOT NULL CHECK(length(secret_hash)=64), enabled boolean NOT NULL DEFAULT true, last_run_at timestamptz, last_checked integer, last_settled integer);
ALTER TABLE public.sb_auto_result_control ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sb_auto_result_control FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.sb_auto_result_control TO service_role;
DO $$ DECLARE k text := replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''); BEGIN
  PERFORM vault.create_secret(k,'sb_auto_result_machine_v1','SUPER BETS automatic result checker');
  INSERT INTO public.sb_auto_result_control(id,secret_hash) VALUES(1,encode(sha256(convert_to(k,'UTF8')),'hex'));
END $$;
-- Atomic compare-and-swap for observation and finalization; only service_role
-- can call this function. Ordinary admin status edits keep their existing RLS.
CREATE FUNCTION public.sb_auto_result_apply(p_table text,p_id text,p_expected jsonb,p_new jsonb,p_settle boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n integer; id_type text;
BEGIN
 IF p_table NOT IN ('predictions','vip_predictions') OR p_new->>'result' NOT IN ('WON','LOST') THEN RETURN false; END IF;
 id_type := CASE WHEN p_table='predictions' THEN 'bigint' ELSE 'uuid' END;
 EXECUTE format('UPDATE public.%I SET auto_result_observation=$1, status=CASE WHEN $2 THEN $1->>''result'' ELSE status END, auto_result_at=CASE WHEN $2 THEN now() ELSE auto_result_at END WHERE id=$3::%s AND status=''PENDING'' AND match IS NOT DISTINCT FROM ($4->>''match'') AND league IS NOT DISTINCT FROM ($4->>''league'') AND market IS NOT DISTINCT FROM ($4->>''market'') AND selection IS NOT DISTINCT FROM ($4->>''selection'') AND auto_result_config IS NOT DISTINCT FROM ($4->''config'') AND auto_result_observation IS NOT DISTINCT FROM nullif($4->''observation'',''null''::jsonb) AND prediction_mode IS NOT DISTINCT FROM ($4->>''mode'') AND live_home_score IS NOT DISTINCT FROM ($4->>''home'')::integer AND live_away_score IS NOT DISTINCT FROM ($4->>''away'')::integer',p_table,id_type) USING p_new,p_settle,p_id,p_expected;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n=1;
END $$;
REVOKE ALL ON FUNCTION public.sb_auto_result_apply(text,text,jsonb,jsonb,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sb_auto_result_apply(text,text,jsonb,jsonb,boolean) TO service_role;
