begin;

create table public.workspace_test_plan_access_overrides (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('growth', 'business')),
  expires_at timestamptz not null,
  reason text not null check (length(btrim(reason)) >= 10),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (business_id, user_id)
);

create index workspace_test_plan_access_overrides_user_expiry_idx
  on public.workspace_test_plan_access_overrides (user_id, expires_at)
  where revoked_at is null;

alter table public.workspace_test_plan_access_overrides enable row level security;
revoke all on public.workspace_test_plan_access_overrides from public, anon, authenticated;
grant all on public.workspace_test_plan_access_overrides to service_role;

create or replace function public.get_workspace_test_plan_access(p_business_id uuid)
returns table (plan text, expires_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select access_override.plan, access_override.expires_at
  from public.workspace_test_plan_access_overrides access_override
  join public.business_members member
    on member.business_id = access_override.business_id
   and member.user_id = auth.uid()
   and member.status = 'active'
  where access_override.business_id = p_business_id
    and access_override.user_id = auth.uid()
    and access_override.revoked_at is null
    and access_override.expires_at > now()
  limit 1;
$$;

revoke all on function public.get_workspace_test_plan_access(uuid) from public, anon;
grant execute on function public.get_workspace_test_plan_access(uuid) to authenticated, service_role;

create or replace function public.has_workspace_test_plan_access(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_test_plan_access_overrides access_override
    join public.business_members member
      on member.business_id = access_override.business_id
     and member.user_id = auth.uid()
     and member.status = 'active'
    where access_override.business_id = p_business_id
      and access_override.user_id = auth.uid()
      and access_override.revoked_at is null
      and access_override.expires_at > now()
  );
$$;

revoke all on function public.has_workspace_test_plan_access(uuid) from public, anon, authenticated;
grant execute on function public.has_workspace_test_plan_access(uuid) to service_role;

create or replace function public.has_workspace_feature_access(
  p_business_id uuid,
  p_feature text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_workspace_operational_access(p_business_id)
    and (
      p_feature in ('dashboard', 'invoices', 'customers', 'payments', 'vendors', 'marketplaceRouting')
      or public.has_workspace_test_plan_access(p_business_id)
      or exists (
        select 1
        from public.business_subscriptions subscription
        where subscription.business_id = p_business_id
          and subscription.plan in ('growth', 'business')
          and subscription.status in ('active', 'trial')
      )
    );
$$;

revoke all on function public.has_workspace_feature_access(uuid, text) from public, anon;
grant execute on function public.has_workspace_feature_access(uuid, text) to authenticated, service_role;

create or replace function public.enforce_starter_directory_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  subscription_plan text;
  directory_count integer;
  directory_label text;
begin
  select plan into subscription_plan
  from public.business_subscriptions
  where business_id = new.business_id;

  if subscription_plan = 'starter'
    and not public.has_workspace_test_plan_access(new.business_id) then
    if tg_table_name = 'customers' then
      select count(*) into directory_count from public.customers where business_id = new.business_id;
      directory_label := 'customers';
    else
      select count(*) into directory_count from public.vendors where business_id = new.business_id;
      directory_label := 'vendors';
    end if;

    if directory_count >= 3 then
      raise exception 'Starter plan allows up to 3 % per workspace. Upgrade your plan to add more.', directory_label;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_starter_invoice_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  subscription_plan text;
  invoice_count integer;
begin
  select plan into subscription_plan
  from public.business_subscriptions
  where business_id = new.business_id;

  if subscription_plan = 'starter'
    and not public.has_workspace_test_plan_access(new.business_id)
    and new.status <> 'cancelled' then
    select count(*) into invoice_count
    from public.invoices existing_invoice
    where existing_invoice.business_id = new.business_id
      and existing_invoice.status <> 'cancelled'
      and existing_invoice.issue_date >= date_trunc('month', new.issue_date)::date
      and existing_invoice.issue_date < (date_trunc('month', new.issue_date) + interval '1 month')::date
      and (tg_op = 'INSERT' or existing_invoice.id <> new.id);

    if invoice_count >= 10 then
      raise exception 'Starter plan allows up to 10 invoices per calendar month. Upgrade your plan to create more.';
    end if;
  end if;

  return new;
end;
$$;

commit;
