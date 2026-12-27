-- Minimal server-only access to the columns needed by the VIP notification dispatcher.
grant select (user_id) on public.vip_members to service_role;
grant select (created_at) on public.vip_predictions to service_role;
