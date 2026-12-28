begin;

create or replace function public.admin_workspace_support_session_access(
  p_business_id uuid default null,
  p_resource_user_id uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  claims jsonb := auth.jwt();
  support_session_id uuid;
  support_admin_id uuid;
  support_target_id uuid;
  support_business_id uuid;
  has_support_claim boolean;
begin
  has_support_claim := coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_session_id', false)
    or coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_admin_id', false);
  if not has_support_claim then
    return true;
  end if;

  begin
    support_session_id := (claims -> 'app_metadata' ->> 'moniger_admin_support_session_id')::uuid;
    support_admin_id := (claims -> 'app_metadata' ->> 'moniger_admin_support_admin_id')::uuid;
    support_target_id := (claims ->> 'sub')::uuid;
  exception when invalid_text_representation then
    return false;
  end;

  select session.business_id
    into support_business_id
  from public.admin_workspace_support_sessions as session
  where session.id = support_session_id
    and session.admin_user_id = support_admin_id
    and session.target_user_id = support_target_id
    and session.target_user_id = auth.uid()
    and session.ended_at is null
    and session.expires_at > statement_timestamp();

  if not found then
    return false;
  end if;

  if p_business_id is not null then
    return p_business_id = support_business_id;
  end if;

  if p_resource_user_id is not null then
    return p_resource_user_id = support_target_id;
  end if;

  return false;
end;
$$;

create or replace function public.admin_workspace_support_is_regular_session()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, auth
as $$
  select not (
    coalesce(auth.jwt() -> 'app_metadata' ? 'moniger_admin_support_session_id', false)
    or coalesce(auth.jwt() -> 'app_metadata' ? 'moniger_admin_support_admin_id', false)
  );
$$;

create or replace function public.admin_workspace_support_session_is_active()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  claims jsonb := auth.jwt();
  support_session_id uuid;
  support_admin_id uuid;
  support_target_id uuid;
begin
  if not (
    coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_session_id', false)
    or coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_admin_id', false)
  ) then
    return false;
  end if;

  begin
    support_session_id := (claims -> 'app_metadata' ->> 'moniger_admin_support_session_id')::uuid;
    support_admin_id := (claims -> 'app_metadata' ->> 'moniger_admin_support_admin_id')::uuid;
    support_target_id := (claims ->> 'sub')::uuid;
  exception when invalid_text_representation then
    return false;
  end;

  return exists (
    select 1
    from public.admin_workspace_support_sessions as session
    where session.id = support_session_id
      and session.admin_user_id = support_admin_id
      and session.target_user_id = support_target_id
      and session.target_user_id = auth.uid()
      and session.ended_at is null
      and session.expires_at > statement_timestamp()
  );
end;
$$;

create or replace function public.admin_workspace_support_invoice_access(p_invoice_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.invoices as invoice
    where invoice.id = p_invoice_id
      and public.admin_workspace_support_session_access(invoice.business_id, null)
  );
$$;

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
security definer
set search_path = pg_catalog, public, auth
stable
as $$
  select public.admin_workspace_support_session_access(target_business_id, null)
    and exists (
      select 1
      from public.business_members as member
      where member.business_id = target_business_id
        and member.user_id = auth.uid()
        and member.status = 'active'
    );
$$;

create or replace function public.has_business_role(
  target_business_id uuid,
  allowed_roles public.business_role[]
)
returns boolean
language sql
security definer
set search_path = pg_catalog, public, auth
stable
as $$
  select public.admin_workspace_support_session_access(target_business_id, null)
    and exists (
      select 1
      from public.business_members as member
      where member.business_id = target_business_id
        and member.user_id = auth.uid()
        and member.status = 'active'
        and member.role = any(allowed_roles)
    );
$$;

create or replace function public.get_workspace_test_plan_access(p_business_id uuid)
returns table (plan text, expires_at timestamptz)
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select access_override.plan, access_override.expires_at
  from public.workspace_test_plan_access_overrides as access_override
  join public.business_members as member
    on member.business_id = access_override.business_id
   and member.user_id = auth.uid()
   and member.status = 'active'
  where access_override.business_id = p_business_id
    and public.admin_workspace_support_session_access(p_business_id, null)
    and access_override.user_id = auth.uid()
    and access_override.revoked_at is null
    and access_override.expires_at > statement_timestamp()
  limit 1;
$$;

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
  select public.admin_workspace_support_session_access(p_business_id, null)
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

revoke all on function public.admin_workspace_support_session_access(uuid, uuid) from public, anon;
revoke all on function public.admin_workspace_support_is_regular_session() from public, anon;
revoke all on function public.admin_workspace_support_session_is_active() from public, anon;
revoke all on function public.admin_workspace_support_invoice_access(uuid) from public, anon;
grant execute on function public.admin_workspace_support_session_access(uuid, uuid) to authenticated, service_role;
grant execute on function public.admin_workspace_support_is_regular_session() to authenticated, service_role;
grant execute on function public.admin_workspace_support_session_is_active() to authenticated, service_role;
grant execute on function public.admin_workspace_support_invoice_access(uuid) to authenticated, service_role;
grant execute on function public.is_business_member(uuid) to authenticated, service_role;
grant execute on function public.has_business_role(uuid, public.business_role[]) to authenticated, service_role;
grant execute on function public.get_workspace_test_plan_access(uuid) to authenticated, service_role;
grant execute on function public.has_workspace_feature_access(uuid, text) to authenticated, service_role;

create or replace function public.admin_workspace_support_reject_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if not public.admin_workspace_support_is_regular_session() then
    raise exception 'Temporary admin workspace support sessions are read-only.' using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.admin_workspace_support_reject_mutation() from public, anon;
grant execute on function public.admin_workspace_support_reject_mutation() to authenticated, service_role;

do $$
declare
  target_table record;
  has_business_id boolean;
  has_user_id boolean;
  has_id boolean;
  read_expression text;
begin
  for target_table in
    select namespace.nspname as schema_name, relation.relname as table_name
    from pg_class as relation
    join pg_namespace as namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relkind in ('r', 'p')
      and relation.relrowsecurity
  loop
    select exists (
      select 1 from information_schema.columns
      where table_schema = target_table.schema_name and table_name = target_table.table_name and column_name = 'business_id'
    ), exists (
      select 1 from information_schema.columns
      where table_schema = target_table.schema_name and table_name = target_table.table_name and column_name = 'user_id'
    ), exists (
      select 1 from information_schema.columns
      where table_schema = target_table.schema_name and table_name = target_table.table_name and column_name = 'id'
    ) into has_business_id, has_user_id, has_id;

    if target_table.table_name = 'admin_workspace_support_sessions' then
      read_expression := 'public.admin_workspace_support_is_regular_session()';
    elsif target_table.table_name = 'businesses' and has_id then
      read_expression := 'public.admin_workspace_support_session_access(id, null)';
    elsif target_table.table_name in ('banks', 'bill_categories') then
      read_expression := '(public.admin_workspace_support_is_regular_session() or public.admin_workspace_support_session_is_active())';
    elsif target_table.table_name in ('account_session_inventory', 'mfa_recovery_codes', 'mfa_recovery_sessions', 'user_admin_overrides') then
      read_expression := 'public.admin_workspace_support_is_regular_session()';
    elsif target_table.table_name = 'invoice_items' then
      read_expression := 'public.admin_workspace_support_invoice_access(invoice_id)';
    elsif has_business_id then
      read_expression := 'public.admin_workspace_support_session_access(business_id, null)';
    elsif has_user_id then
      read_expression := 'public.admin_workspace_support_session_access(null, user_id)';
    elsif target_table.table_name = 'profiles' and has_id then
      read_expression := 'public.admin_workspace_support_session_access(null, id)';
    else
      read_expression := 'public.admin_workspace_support_is_regular_session()';
    end if;

    execute format('drop policy if exists admin_workspace_support_read_scope on %I.%I', target_table.schema_name, target_table.table_name);
    execute format('drop policy if exists admin_workspace_support_allow_scoped_read on %I.%I', target_table.schema_name, target_table.table_name);
    execute format('drop policy if exists admin_workspace_support_block_insert on %I.%I', target_table.schema_name, target_table.table_name);
    execute format('drop policy if exists admin_workspace_support_block_update on %I.%I', target_table.schema_name, target_table.table_name);
    execute format('drop policy if exists admin_workspace_support_block_delete on %I.%I', target_table.schema_name, target_table.table_name);

    execute format(
      'create policy admin_workspace_support_read_scope on %I.%I as restrictive for select to authenticated using (%s)',
      target_table.schema_name, target_table.table_name, read_expression
    );
    execute format(
      'create policy admin_workspace_support_allow_scoped_read on %I.%I for select to authenticated using (public.admin_workspace_support_session_is_active() and (%s))',
      target_table.schema_name, target_table.table_name, read_expression
    );
    execute format(
      'create policy admin_workspace_support_block_insert on %I.%I as restrictive for insert to authenticated with check (public.admin_workspace_support_is_regular_session())',
      target_table.schema_name, target_table.table_name
    );
    execute format(
      'create policy admin_workspace_support_block_update on %I.%I as restrictive for update to authenticated using (public.admin_workspace_support_is_regular_session()) with check (public.admin_workspace_support_is_regular_session())',
      target_table.schema_name, target_table.table_name
    );
    execute format(
      'create policy admin_workspace_support_block_delete on %I.%I as restrictive for delete to authenticated using (public.admin_workspace_support_is_regular_session())',
      target_table.schema_name, target_table.table_name
    );
  end loop;
end;
$$;

do $$
declare
  target_table record;
begin
  for target_table in
    select namespace.nspname as schema_name, relation.relname as table_name
    from pg_class as relation
    join pg_namespace as namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relkind in ('r', 'p')
  loop
    execute format('drop trigger if exists admin_workspace_support_readonly on %I.%I', target_table.schema_name, target_table.table_name);
    execute format(
      'create trigger admin_workspace_support_readonly before insert or update or delete on %I.%I for each row execute function public.admin_workspace_support_reject_mutation()',
      target_table.schema_name, target_table.table_name
    );
  end loop;
end;
$$;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists admin_workspace_support_read_scope on storage.objects';
    execute 'drop policy if exists admin_workspace_support_allow_scoped_read on storage.objects';
    execute 'drop policy if exists admin_workspace_support_block_insert on storage.objects';
    execute 'drop policy if exists admin_workspace_support_block_update on storage.objects';
    execute 'drop policy if exists admin_workspace_support_block_delete on storage.objects';
    execute 'create policy admin_workspace_support_read_scope on storage.objects as restrictive for select to authenticated using (public.admin_workspace_support_is_regular_session())';
    execute 'create policy admin_workspace_support_block_insert on storage.objects as restrictive for insert to authenticated with check (public.admin_workspace_support_is_regular_session())';
    execute 'create policy admin_workspace_support_block_update on storage.objects as restrictive for update to authenticated using (public.admin_workspace_support_is_regular_session()) with check (public.admin_workspace_support_is_regular_session())';
    execute 'create policy admin_workspace_support_block_delete on storage.objects as restrictive for delete to authenticated using (public.admin_workspace_support_is_regular_session())';
  end if;
end;
$$;

commit;
