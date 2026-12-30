-- Restrict account privacy lookup to the account owner or an administrator.
-- Trigger retains its independent validation for server-side membership operations.
SET LOCAL lock_timeout = '4s';
CREATE OR REPLACE FUNCTION public.is_user_vip_banned(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT CASE WHEN p_user_id IS NOT NULL AND (
   p_user_id = (SELECT auth.uid()) OR EXISTS (
      SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())
   )
 ) THEN EXISTS(SELECT 1 FROM public.vip_bans WHERE user_id=p_user_id)
 ELSE false END;
$$;
REVOKE EXECUTE ON FUNCTION public.is_user_vip_banned(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_user_vip_banned(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.prevent_banned_vip_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM public.vip_bans WHERE user_id=NEW.user_id) THEN
   RAISE EXCEPTION 'Este utilizador está banido da comunidade VIP.';
 END IF;
 RETURN NEW;
END;
$$;
-- Existing triggers execute through their table bindings, not as public RPCs.
REVOKE EXECUTE ON FUNCTION public.apply_vip_ban(),public.log_prediction_audit(),public.notify_free_new_prediction(),public.notify_free_prediction_result(),public.notify_vip_members_new_prediction(),public.notify_vip_prediction_result(),public.notify_vip_request_decision(),public.prevent_banned_vip_member(),public.rls_auto_enable(),public.set_prediction_comment_author() FROM PUBLIC,anon,authenticated;
-- Index existing foreign-key columns without changing rows or access policies.
CREATE INDEX IF NOT EXISTS sb_notifications_prediction_id_idx ON public.notifications(prediction_id);
CREATE INDEX IF NOT EXISTS sb_prediction_comment_reports_reporter_idx ON public.prediction_comment_reports(reporter_user_id);
CREATE INDEX IF NOT EXISTS sb_prediction_comment_reports_reviewed_by_idx ON public.prediction_comment_reports(reviewed_by);
CREATE INDEX IF NOT EXISTS sb_prediction_comments_user_id_idx ON public.prediction_comments(user_id);
CREATE INDEX IF NOT EXISTS sb_scheduled_predictions_created_by_idx ON public.scheduled_predictions(created_by);
CREATE INDEX IF NOT EXISTS sb_vip_bans_banned_by_idx ON public.vip_bans(banned_by);
CREATE INDEX IF NOT EXISTS sb_vip_members_approved_by_idx ON public.vip_members(approved_by);
CREATE INDEX IF NOT EXISTS sb_vip_predictions_created_by_idx ON public.vip_predictions(created_by);
NOTIFY pgrst,'reload schema';
