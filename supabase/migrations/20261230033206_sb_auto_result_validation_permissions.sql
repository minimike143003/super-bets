-- Grant only the fields required by the result checker, rather than broad table access.
GRANT SELECT (id,status,created_at,match,league,market,selection,prediction_mode,live_home_score,live_away_score,auto_result_config,auto_result_observation,auto_result_at), UPDATE (status,auto_result_observation,auto_result_at) ON public.predictions TO service_role;
GRANT SELECT (id,status,created_at,match,league,market,selection,prediction_mode,live_home_score,live_away_score,auto_result_config,auto_result_observation,auto_result_at), UPDATE (status,auto_result_observation,auto_result_at) ON public.vip_predictions TO service_role;
NOTIFY pgrst,'reload schema';
