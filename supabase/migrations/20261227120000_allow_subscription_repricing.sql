begin;

alter table public.subscription_checkout_sessions
  drop constraint if exists subscription_checkout_sessions_switch_kind_check;

alter table public.subscription_checkout_sessions
  add constraint subscription_checkout_sessions_switch_kind_check
  check (switch_kind in ('new_checkout', 'current', 'upgrade', 'downgrade', 'billing_cycle_change', 'repricing'));

commit;
