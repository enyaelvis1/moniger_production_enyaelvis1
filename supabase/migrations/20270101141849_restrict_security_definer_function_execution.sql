begin;

-- SECURITY DEFINER functions bypass RLS, so remove Postgres' default public
-- execution grant and every inherited/direct browser role grant. Keep the
-- trusted server role explicit so existing Edge Function calls continue to
-- work. Browser-facing functions are re-granted below by purpose.
do $migration$
declare
  target_function record;
begin
  for target_function in
    select procedure_row.oid::regprocedure as signature
    from pg_proc as procedure_row
    join pg_namespace as namespace_row
      on namespace_row.oid = procedure_row.pronamespace
    where namespace_row.nspname = 'public'
      and procedure_row.prosecdef
  loop
    execute format(
      'revoke execute on function %s from public, anon, authenticated',
      target_function.signature
    );
    execute format(
      'grant execute on function %s to service_role',
      target_function.signature
    );
  end loop;
end;
$migration$;

-- RLS helpers and explicit workspace actions used by signed-in clients.
grant execute on function public.accept_workspace_invitation(text) to authenticated;
grant execute on function public.admin_workspace_support_invoice_access(uuid) to authenticated;
grant execute on function public.admin_workspace_support_is_regular_session() to authenticated;
grant execute on function public.admin_workspace_support_session_access(uuid, uuid) to authenticated;
grant execute on function public.admin_workspace_support_session_is_active() to authenticated;
grant execute on function public.delete_customer_with_guard(uuid, uuid) to authenticated;
grant execute on function public.get_mfa_recovery_summary() to authenticated;
grant execute on function public.get_workspace_invitation(text) to authenticated;
grant execute on function public.get_workspace_test_plan_access(uuid) to authenticated;
grant execute on function public.has_business_role(uuid, public.business_role[]) to authenticated;
grant execute on function public.has_mfa_recovery_session(text) to authenticated;
grant execute on function public.has_workspace_feature_access(uuid, text) to authenticated;
grant execute on function public.invite_business_member(uuid, text, public.business_role) to authenticated;
grant execute on function public.is_admin_user(uuid) to authenticated;
grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.list_account_session_inventory() to authenticated;
grant execute on function public.list_business_members(uuid) to authenticated;
grant execute on function public.list_workspace_invitations(uuid) to authenticated;
grant execute on function public.mark_account_sessions_signed_out(text, text) to authenticated;
grant execute on function public.update_business_member_role(uuid, public.business_role) to authenticated;
grant execute on function public.update_business_member_status(uuid, public.business_member_status) to authenticated;
grant execute on function public.upsert_account_session_inventory(text, timestamptz, text, text, text, text, text, text, jsonb, boolean) to authenticated;

-- This helper is also used by RLS. Require active membership inside the
-- SECURITY DEFINER body so direct RPC callers cannot probe another workspace's
-- plan or feature entitlements by guessing its ID.
create or replace function public.has_workspace_feature_access(
  p_business_id uuid,
  p_feature text
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select public.is_business_member(p_business_id)
    and public.has_workspace_operational_access(p_business_id)
    and (
      p_feature in ('dashboard', 'invoices', 'customers', 'payments', 'vendors', 'marketplaceRouting')
      or public.has_workspace_test_plan_access(p_business_id)
      or exists (
        select 1
        from public.business_subscriptions as subscription
        where subscription.business_id = p_business_id
          and subscription.plan in ('growth', 'business')
          and subscription.status in ('active', 'trial')
      )
    );
$$;

-- The invitation preview is a capability-token lookup and must work before
-- sign-in. Registration availability stays behind the rate-limited auth-email
-- Edge Function, which calls the RPC with service_role only.
grant execute on function public.get_workspace_invitation(text) to anon;

revoke execute on function public.is_email_registered(text) from public, anon, authenticated;
grant execute on function public.is_email_registered(text) to service_role;

-- The admin predicate can be called by RLS, but must never answer whether an
-- arbitrary user ID belongs to the platform-admin allowlist.
create or replace function public.is_admin_user(p_user_id uuid default auth.uid())
returns boolean
language sql
security definer
set search_path = pg_catalog, public, auth
stable
as $$
  select auth.uid() is not null
    and (p_user_id is null or p_user_id = auth.uid())
    and exists (
      select 1
      from public.admin_users as admin_user
      where admin_user.user_id = auth.uid()
    );
$$;

alter function public.set_updated_at() set search_path = pg_catalog, public;
alter function public.touch_workspace_invitation_updated_at() set search_path = pg_catalog, public;

-- Future functions created by the migration owner do not inherit EXECUTE for
-- PUBLIC. Migrations must explicitly grant only the intended roles.
alter default privileges for role postgres
  revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;

commit;
