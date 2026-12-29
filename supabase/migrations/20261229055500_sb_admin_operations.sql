-- Private admin operations. Never return push credentials, endpoints or recipient identifiers.
begin;
create schema if not exists sb_admin_private;
revoke all on schema sb_admin_private from public, anon, authenticated;
grant usage on schema sb_admin_private to authenticated;

create or replace function public.sb_admin_decide_vip(p_request uuid, p_decision text)
returns text language plpgsql security invoker set search_path = '' as $$
declare r public.vip_requests%rowtype;
begin
  if auth.uid() is null or not exists(select 1 from public.admin_users where user_id=auth.uid()) then
    raise exception 'Acesso reservado à administração' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('APPROVED','REJECTED') then
    raise exception 'Decisão inválida';
  end if;
  select * into r from public.vip_requests where id=p_request for update;
  if not found or r.status <> 'PENDING' then raise exception 'Pedido já resolvido ou inexistente'; end if;
  if p_decision='APPROVED' then
    if exists(select 1 from public.vip_bans where user_id=r.user_id) then raise exception 'Este utilizador está bloqueado no VIP'; end if;
    insert into public.vip_members(user_id,approved_by) values (r.user_id,auth.uid()) on conflict(user_id) do nothing;
  end if;
  update public.vip_requests set status=p_decision where id=p_request;
  return p_decision;
end; $$;
revoke all on function public.sb_admin_decide_vip(uuid,text) from public, anon;
grant execute on function public.sb_admin_decide_vip(uuid,text) to authenticated;

create or replace function sb_admin_private.push_status()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or not exists(select 1 from public.admin_users where user_id=auth.uid()) then
    raise exception 'Acesso reservado à administração' using errcode='42501';
  end if;
  select jsonb_build_object(
    'enabled', s.enabled, 'configured', coalesce(length(s.public_key)>0 and length(s.private_key)>0,false),
    'last_tick_at', s.last_tick_at, 'devices', counts.devices, 'goals', counts.goals, 'vip', counts.vip,
    'watching', counts.watching, 'in_app_24h', recent.total, 'unread_24h', recent.unread
  ) into result
  from public.sb_push_settings s
  cross join lateral (select count(*) devices, count(*) filter(where goals) goals, count(*) filter(where vip) vip,
    count(*) filter(where goals and watch <> '[]'::jsonb) watching from public.sb_push_subscriptions) counts
  cross join lateral (select count(*) total,count(*) filter(where read_at is null) unread
    from public.notifications where created_at >= now()-interval '24 hours') recent
  where s.id=1;
  if result is null then raise exception 'Configuração de notificações indisponível'; end if;
  return result;
end; $$;
revoke all on function sb_admin_private.push_status() from public, anon;
grant execute on function sb_admin_private.push_status() to authenticated;
create or replace function public.sb_admin_push_status()
returns jsonb language sql security invoker set search_path = '' as $$
  select sb_admin_private.push_status();
$$;
revoke all on function public.sb_admin_push_status() from public, anon;
grant execute on function public.sb_admin_push_status() to authenticated;

create or replace function sb_admin_private.push_set_enabled(p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.admin_users where user_id=auth.uid()) then
    raise exception 'Acesso reservado à administração' using errcode='42501';
  end if;
  if p_enabled is null then raise exception 'Estado inválido'; end if;
  update public.sb_push_settings set enabled=p_enabled where id=1;
  if not found then raise exception 'Configuração de notificações indisponível'; end if;
  return sb_admin_private.push_status();
end; $$;
revoke all on function sb_admin_private.push_set_enabled(boolean) from public, anon;
grant execute on function sb_admin_private.push_set_enabled(boolean) to authenticated;
create or replace function public.sb_admin_push_set_enabled(p_enabled boolean)
returns jsonb language sql security invoker set search_path = '' as $$
  select sb_admin_private.push_set_enabled(p_enabled);
$$;
revoke all on function public.sb_admin_push_set_enabled(boolean) from public, anon;
grant execute on function public.sb_admin_push_set_enabled(boolean) to authenticated;

-- Existing permissive INSERT policies are OR-ed; require both identity/status and no ban.
create policy "VIP requests must belong to requester and be pending"
on public.vip_requests as restrictive for insert to authenticated
with check (auth.uid()=user_id and status='PENDING' and not public.is_user_vip_banned(auth.uid()));
commit;
