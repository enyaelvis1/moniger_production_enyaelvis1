begin;

alter table public.business_subscriptions
  add column if not exists provider_mode text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'business_subscriptions_provider_mode_check'
      and conrelid = 'public.business_subscriptions'::regclass
  ) then
    alter table public.business_subscriptions
      add constraint business_subscriptions_provider_mode_check
      check (provider_mode in ('live', 'test'));
  end if;
end;
$$;

comment on column public.business_subscriptions.provider_mode is
  'Paystack live/test domain captured from verified transaction data. Null means unverified or non-Paystack.';

commit;
