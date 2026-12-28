begin;

create table if not exists public.admin_workspace_support_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users(id) on delete cascade,
  target_user_id uuid not null references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  reason text not null check (length(btrim(reason)) between 12 and 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  last_viewed_at timestamptz,
  check (expires_at > created_at)
);

create index if not exists idx_admin_workspace_support_sessions_admin_active
  on public.admin_workspace_support_sessions (admin_user_id, expires_at desc)
  where ended_at is null;

alter table public.admin_workspace_support_sessions enable row level security;

revoke all on public.admin_workspace_support_sessions from public, anon, authenticated;
grant select, insert, update on public.admin_workspace_support_sessions to service_role;

commit;
