begin;

insert into public.platform_config as current_config (key, value)
values (
  'billing_catalog',
  jsonb_build_object(
    'starter', jsonb_build_object('amount', 0, 'billing_cycle', 'free', 'currency', 'NGN', 'priceLabel', 'Free'),
    'growth', jsonb_build_object('amount', 5000, 'billing_cycle', 'monthly', 'currency', 'NGN', 'priceLabel', 'NGN 5,000/mo'),
    'business', jsonb_build_object('amount', 8000, 'billing_cycle', 'monthly', 'currency', 'NGN', 'priceLabel', 'NGN 8,000/mo')
  )
)
on conflict (key) do update
set value = coalesce(current_config.value, '{}'::jsonb)
  || jsonb_build_object(
    'growth', coalesce(current_config.value -> 'growth', '{}'::jsonb)
      || jsonb_build_object(
        'amount', 5000,
        'billing_cycle', 'monthly',
        'currency', 'NGN',
        'priceLabel', 'NGN 5,000/mo'
      ),
    'business', coalesce(current_config.value -> 'business', '{}'::jsonb)
      || jsonb_build_object(
        'amount', 8000,
        'billing_cycle', 'monthly',
        'currency', 'NGN',
        'priceLabel', 'NGN 8,000/mo'
      )
  );

commit;
