begin;

create table if not exists public.edge_function_rate_limits (
  scope text not null,
  subject_hash text not null,
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count > 0),
  updated_at timestamptz not null default now(),
  primary key (scope, subject_hash)
);

alter table public.edge_function_rate_limits enable row level security;
revoke all on table public.edge_function_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.edge_function_rate_limits to service_role;

create or replace function public.consume_edge_function_rate_limit(
  p_scope text,
  p_subject text,
  p_max_requests integer,
  p_window_seconds integer
)
returns table(allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  current_window_start timestamptz;
  current_attempt_count integer;
begin
  if p_scope is null or length(trim(p_scope)) < 1 or length(p_scope) > 80
    or p_subject is null or length(p_subject) < 1 or length(p_subject) > 512
    or p_max_requests is null or p_max_requests < 1 or p_max_requests > 10000
    or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid edge rate-limit parameters.';
  end if;

  insert into public.edge_function_rate_limits as existing (
    scope, subject_hash, window_started_at, attempt_count, updated_at
  ) values (
    p_scope,
    md5(p_subject),
    v_now,
    1,
    v_now
  )
  on conflict (scope, subject_hash) do update
    set window_started_at = case
          when existing.window_started_at <= v_now - make_interval(secs => p_window_seconds)
            then v_now
          else existing.window_started_at
        end,
        attempt_count = case
          when existing.window_started_at <= v_now - make_interval(secs => p_window_seconds)
            then 1
          else least(existing.attempt_count + 1, p_max_requests + 1)
        end,
        updated_at = v_now
  returning existing.window_started_at, existing.attempt_count
  into current_window_start, current_attempt_count;

  return query select
    current_attempt_count <= p_max_requests,
    greatest(1, ceil(extract(epoch from (current_window_start + make_interval(secs => p_window_seconds) - v_now)))::integer);
end;
$$;

revoke all on function public.consume_edge_function_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_edge_function_rate_limit(text, text, integer, integer) to service_role;

commit;
