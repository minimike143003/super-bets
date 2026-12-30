-- Launch readiness: cache request-constant auth.uid() lookups per statement.
-- Keep the existing roles, operations, predicates and restrictive guards.
SET LOCAL lock_timeout = '4s';
SET LOCAL search_path = public, pg_catalog;

ALTER POLICY "Admins can view own access" ON public."admin_users"
  USING ((user_id = (SELECT auth.uid())));

ALTER POLICY "Admins can update VIP requests" ON public."vip_requests"
  USING ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "Users and admins can view VIP members" ON public."vip_members"
  USING ((((SELECT auth.uid()) = user_id) OR (EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid()))))));

ALTER POLICY "Only admins can add VIP members" ON public."vip_members"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "Admins can read predictions" ON public."predictions"
  USING ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "Admins can insert predictions" ON public."predictions"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "Admins can update predictions" ON public."predictions"
  USING ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "Users can view own VIP requests" ON public."vip_requests"
  USING ((((SELECT auth.uid()) = user_id) OR (EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid()))))));

ALTER POLICY "Users can request VIP" ON public."vip_requests"
  WITH CHECK ((((SELECT auth.uid()) = user_id) AND (status = 'PENDING'::text)));

ALTER POLICY "Only admins can remove VIP members" ON public."vip_members"
  USING ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "VIP members and admins can view VIP predictions" ON public."vip_predictions"
  USING (((EXISTS ( SELECT 1
   FROM vip_members
  WHERE (vip_members.user_id = (SELECT auth.uid())))) OR (EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid()))))));

ALTER POLICY "Admins can publish VIP predictions" ON public."vip_predictions"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "Admins can update VIP predictions" ON public."vip_predictions"
  USING ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "Users can create their own profile" ON public."profiles"
  WITH CHECK (((SELECT auth.uid()) = user_id));

ALTER POLICY "Users can update their own profile" ON public."profiles"
  USING (((SELECT auth.uid()) = user_id))
  WITH CHECK (((SELECT auth.uid()) = user_id));

ALTER POLICY "Admins manage scheduled predictions" ON public."scheduled_predictions"
  USING ((EXISTS ( SELECT 1
   FROM admin_users a
  WHERE (a.user_id = (SELECT auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users a
  WHERE (a.user_id = (SELECT auth.uid())))));

ALTER POLICY "Users read own notifications" ON public."notifications"
  USING (((SELECT auth.uid()) = user_id));

ALTER POLICY "Users update own notifications" ON public."notifications"
  USING (((SELECT auth.uid()) = user_id))
  WITH CHECK (((SELECT auth.uid()) = user_id));

ALTER POLICY "Admins manage VIP bans" ON public."vip_bans"
  USING ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = (SELECT auth.uid())))));

ALTER POLICY "Block VIP requests from banned users" ON public."vip_requests"
  WITH CHECK ((NOT is_user_vip_banned((SELECT auth.uid()))));

ALTER POLICY "Write own comments" ON public."prediction_comments"
  WITH CHECK (((SELECT auth.uid()) = user_id));

ALTER POLICY "Delete own comments or admin" ON public."prediction_comments"
  USING ((((SELECT auth.uid()) = user_id) OR (EXISTS ( SELECT 1
   FROM admin_users a
  WHERE (a.user_id = (SELECT auth.uid()))))));

ALTER POLICY "Members can report comments" ON public."prediction_comment_reports"
  WITH CHECK ((((SELECT auth.uid()) = reporter_user_id) AND (EXISTS ( SELECT 1
   FROM prediction_comments c
  WHERE (c.id = prediction_comment_reports.comment_id)))));

ALTER POLICY "Admins can read comment reports" ON public."prediction_comment_reports"
  USING ((EXISTS ( SELECT 1
   FROM admin_users a
  WHERE (a.user_id = (SELECT auth.uid())))));

ALTER POLICY "Admins can update comment reports" ON public."prediction_comment_reports"
  USING ((EXISTS ( SELECT 1
   FROM admin_users a
  WHERE (a.user_id = (SELECT auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM admin_users a
  WHERE (a.user_id = (SELECT auth.uid())))));

ALTER POLICY "VIP requests must belong to requester and be pending" ON public."vip_requests"
  WITH CHECK ((((SELECT auth.uid()) = user_id) AND (status = 'PENDING'::text) AND (NOT is_user_vip_banned((SELECT auth.uid())))));

-- Remove two exactly equivalent permissive policies; remaining policies retain access.
DROP POLICY "Admins can delete predictions" ON public."predictions";
DROP POLICY "Public can view predictions" ON public."predictions";

-- Permissive SELECT policies combine with OR; preserve both paths.
ALTER POLICY "sb_vip_interest_own_read" ON public."sb_vip_interest"
  USING (((( SELECT auth.uid() AS uid) = user_id)) OR ((EXISTS ( SELECT 1
   FROM admin_users a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))));
DROP POLICY "sb_vip_interest_admin_read" ON public."sb_vip_interest";
