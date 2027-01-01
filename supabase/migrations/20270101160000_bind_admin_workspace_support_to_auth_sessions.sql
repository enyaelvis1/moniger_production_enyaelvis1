begin;

alter table public.admin_workspace_support_sessions
  add column if not exists auth_session_id uuid;

create unique index if not exists idx_admin_workspace_support_sessions_auth_session
  on public.admin_workspace_support_sessions (auth_session_id)
  where auth_session_id is not null;

-- Remove the old account-wide marker so new password sign-ins are independent
-- of temporary support sessions. Already-issued JWTs remain restricted by the
-- compatibility checks below until they expire or their support session ends.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  - 'moniger_admin_support_admin_id'
  - 'moniger_admin_support_session_id',
    updated_at = statement_timestamp()
where coalesce(raw_app_meta_data, '{}'::jsonb) ? 'moniger_admin_support_admin_id'
   or coalesce(raw_app_meta_data, '{}'::jsonb) ? 'moniger_admin_support_session_id';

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
  legacy_session_id uuid;
  legacy_admin_id uuid;
  jwt_session_id text;
  support_target_id uuid := auth.uid();
  support_business_id uuid;
  support_ended_at timestamptz;
  support_expires_at timestamptz;
  has_legacy_support_marker boolean;
begin
  has_legacy_support_marker := coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_session_id', false)
    or coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_admin_id', false);
  jwt_session_id := claims ->> 'session_id';

  if has_legacy_support_marker then
    begin
      legacy_session_id := (claims -> 'app_metadata' ->> 'moniger_admin_support_session_id')::uuid;
      legacy_admin_id := (claims -> 'app_metadata' ->> 'moniger_admin_support_admin_id')::uuid;
      support_target_id := (claims ->> 'sub')::uuid;
    exception when invalid_text_representation then
      return false;
    end;

    select session.business_id, session.ended_at, session.expires_at
      into support_business_id, support_ended_at, support_expires_at
    from public.admin_workspace_support_sessions as session
    where session.id = legacy_session_id
      and session.admin_user_id = legacy_admin_id
      and session.target_user_id = support_target_id
      and session.target_user_id = auth.uid();
    if not found then return false; end if;
  else
    if jwt_session_id is null or jwt_session_id = '' then return true; end if;
    select session.business_id, session.ended_at, session.expires_at
      into support_business_id, support_ended_at, support_expires_at
    from public.admin_workspace_support_sessions as session
    where session.auth_session_id::text = jwt_session_id
      and session.target_user_id = support_target_id
      and session.target_user_id = auth.uid();
    if not found then return true; end if;
  end if;

  if support_ended_at is not null or support_expires_at <= statement_timestamp() then
    return false;
  end if;
  if p_business_id is not null then return p_business_id = support_business_id; end if;
  if p_resource_user_id is not null then return p_resource_user_id = support_target_id; end if;
  return false;
end;
$$;

create or replace function public.admin_workspace_support_is_regular_session()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  claims jsonb := auth.jwt();
  jwt_session_id text := auth.jwt() ->> 'session_id';
begin
  if coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_session_id', false)
    or coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_admin_id', false) then
    return false;
  end if;
  if jwt_session_id is null or jwt_session_id = '' then return true; end if;
  return not exists (
    select 1
    from public.admin_workspace_support_sessions as session
    where session.auth_session_id::text = jwt_session_id
      and session.target_user_id = auth.uid()
  );
end;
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
  legacy_session_id uuid;
  legacy_admin_id uuid;
  jwt_session_id text := auth.jwt() ->> 'session_id';
  target_user_id uuid := auth.uid();
  has_legacy_support_marker boolean;
begin
  has_legacy_support_marker := coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_session_id', false)
    or coalesce(claims -> 'app_metadata' ? 'moniger_admin_support_admin_id', false);

  if has_legacy_support_marker then
    begin
      legacy_session_id := (claims -> 'app_metadata' ->> 'moniger_admin_support_session_id')::uuid;
      legacy_admin_id := (claims -> 'app_metadata' ->> 'moniger_admin_support_admin_id')::uuid;
      target_user_id := (claims ->> 'sub')::uuid;
    exception when invalid_text_representation then
      return false;
    end;
    return exists (
      select 1
      from public.admin_workspace_support_sessions as session
      where session.id = legacy_session_id
        and session.admin_user_id = legacy_admin_id
        and session.target_user_id = target_user_id
        and session.target_user_id = auth.uid()
        and session.ended_at is null
        and session.expires_at > statement_timestamp()
    );
  end if;

  if jwt_session_id is null or jwt_session_id = '' then return false; end if;
  return exists (
    select 1
    from public.admin_workspace_support_sessions as session
    where session.auth_session_id::text = jwt_session_id
      and session.target_user_id = target_user_id
      and session.ended_at is null
      and session.expires_at > statement_timestamp()
  );
end;
$$;

revoke all on function public.admin_workspace_support_session_access(uuid, uuid) from public, anon;
revoke all on function public.admin_workspace_support_is_regular_session() from public, anon;
revoke all on function public.admin_workspace_support_session_is_active() from public, anon;
grant execute on function public.admin_workspace_support_session_access(uuid, uuid) to authenticated, service_role;
grant execute on function public.admin_workspace_support_is_regular_session() to authenticated, service_role;
grant execute on function public.admin_workspace_support_session_is_active() to authenticated, service_role;

commit;
