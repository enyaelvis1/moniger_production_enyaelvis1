begin;

-- RLS policies invoke this SECURITY DEFINER helper as the authenticated role.
-- The SECURITY DEFINER grant hardening migration revoked that grant, causing
-- workspace queries to fail with 42501 even for active paid subscribers.
-- Keep direct RPC calls scoped to an active member of the requested workspace.
create or replace function public.has_workspace_operational_access(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select (
    auth.jwt() ->> 'role' = 'service_role'
    or public.is_business_member(p_business_id)
  )
  and exists (
    select 1
    from public.business_subscriptions as subscription
    where subscription.business_id = p_business_id
      and (
        (
          subscription.plan = 'starter'
          and subscription.status = 'active'
        )
        or (
          subscription.plan in ('growth', 'business')
          and subscription.status = 'active'
          and subscription.provider = 'paystack'
          and subscription.provider_subscription_id is not null
          and (
            subscription.next_renewal_at is null
            or subscription.next_renewal_at > statement_timestamp()
          )
        )
      )
  );
$$;

revoke all on function public.has_workspace_operational_access(uuid) from public, anon;
grant execute on function public.has_workspace_operational_access(uuid) to authenticated, service_role;

commit;
