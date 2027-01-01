# Production Billing Reconciliation Checklist

Last reviewed: 2027-01-01

This checklist records the billing mismatches found while reconciling Moniger's production pricing, Paystack Live and Test mode, and the admin subscription dashboard. Keep it open until each remaining item has an owner and evidence.

## Verified current state

- [x] The production `/pricing` page displays Growth at NGN 5,000/month and Business at NGN 8,000/month.
- [x] Paystack Live has the Growth plan at NGN 5,000/month and one active Growth subscription at NGN 5,000/month.
- [x] Paystack Live Business plan `PLN_uehs25s4jy0371b` is still NGN 89,000/month and has zero subscribers.
- [x] Read-only Paystack Live plan-list recheck on 2027-01-01 confirmed Growth plan `PLN_uvg9fvy0strlm4j` is active at NGN 5,000/month with one subscription, while Business plan `PLN_uehs25s4jy0371b` is active at NGN 89,000/month with zero subscriptions. No provider billing data was changed.
- [x] The Paystack dashboard rejected the attempted Business plan update because the signed-in dashboard account lacks permission. The provider plan remains unchanged.
- [x] Paystack Test mode still contains active legacy Growth subscriptions at NGN 29,000/month and Business subscriptions at NGN 89,000/month. The Jan 1 reminder shared for review has a Test-mode subscription link.
- [x] Moniger Admin shows Reallawn as Starter, active, NGN 89,000/month, with a catalog value of NGN 0. The same page reports NGN 94,000 MRR.
- [x] The Reallawn edit view shows provider `paystack`, but no provider customer ID or provider subscription ID. Its provider-plan link must be checked before any correction.
- [x] The Moniger Admin page shows an Update price action for the Reallawn Starter row. The backend price action supports paid Growth and Business plans only, so this action is misleading and should not be used for this row.
- [x] The public app catalog in source and the production pricing page agree on Growth NGN 5,000 and Business NGN 8,000.
- [x] A reviewed local schema change is now included because revenue safeguards need persisted Paystack environment evidence. Migration `20270101112059_add_subscription_provider_mode.sql` adds nullable `business_subscriptions.provider_mode` with a `live`/`test` constraint and passed an isolated local schema replay. It has not been applied to the linked production project.
- [x] The current branch now hides the repricing action unless a row is active Growth/Business, Paystack-linked, has a provider subscription ID and plan code, and differs from a positive catalog amount. The Edge Function applies the same eligibility rule and checks active records sharing the provider plan before mutation. This code is not committed or deployed.
- [x] The current branch now excludes Starter, non-active, non-Paystack, free/manual, zero-amount, and missing-provider-subscription-ID records from MRR and annualized revenue. Annual records are prorated monthly. Sixteen focused billing-helper tests and the admin endpoint security contract tests pass locally. This does not reconcile any production data.
- [x] The local candidate records `provider_mode` from Paystack's verified transaction `domain` and preserves known mode during webhook reconciliation. Admin MRR and repricing now require `provider_mode = live`. Existing records remain unverified until matched to provider evidence, so they are excluded from those metrics/actions. Hosted migration application, deployment, and historical reconciliation are open.

## P0 billing and customer-impact fixes

### Paystack plan and subscription alignment

- [ ] Have a Paystack account administrator update the Live Business plan to NGN 8,000/month, or create a new Live Business plan at that amount and retire the unused NGN 89,000 plan from new checkout use.
- [ ] Verify Moniger's deployed Paystack plan cache points Business checkout to an NGN 8,000 monthly plan. If it still points to the old plan, confirm the deployed checkout resolver creates and stores a correctly priced plan before accepting new Business subscriptions.
- [ ] Recheck Paystack Live plans and subscriptions after the update. Record plan codes, amounts, intervals, subscriber counts, and the next renewal amount for each active paid subscription.
- [ ] Review Test-mode subscriptions at NGN 29,000 and NGN 89,000. Identify Moniger-owned test subscriptions that still send notices, then cancel or migrate only those test subscriptions and confirm the reminders stop.
- [ ] Keep Test-mode cleanup separate from Live subscriptions. Do not cancel or change a Live subscription as part of test-data cleanup.
- [ ] Run a safe checkout initialization test for Growth at NGN 5,000 and Business at NGN 8,000. Verify the generated Paystack plan, currency, monthly interval, callback, webhook settlement, and Moniger record without creating an unintended live charge.
- [ ] Confirm renewal emails show the same amount as the linked Paystack subscription and that no legacy NGN 29,000 reminder remains for the affected account.

### Reallawn record and admin revenue metrics

- [ ] Retrieve the Reallawn `business_subscriptions` row and record its provider plan code, provider subscription ID, provider customer ID, status, renewal date, and test/live environment.
- [ ] Match those identifiers against Paystack Live and Test mode. Do not infer the environment from the owner email or plan name alone.
- [ ] If no valid active paid subscription exists, reconcile Reallawn to Starter/free at NGN 0, remove stale provider linkage only after the provider match is ruled out, and preserve an admin audit entry explaining the correction.
- [ ] If a valid paid subscription exists, reconcile the Moniger plan/status/amount and provider identifiers to the verified Paystack record. Preserve access only when the provider subscription is confirmed active.
- [x] Implemented in the current branch: show the Update price action only for active Paystack Growth or Business records with provider subscription and plan IDs and a positive catalog price. Server-side repricing rejects ineligible records and inconsistent active subscriptions sharing the plan. Production deployment and hosted click-through remain open.
- [x] Implemented in the current branch: MRR and annualized revenue count only active, paid-plan Paystack records with a provider subscription ID. Added tests for Starter with a stale non-zero amount, monthly and annual paid subscriptions, inactive states, missing provider evidence, repricing eligibility, and linked-plan consistency. Production deployment remains open.
- [x] Implemented in the current branch: verified Paystack transaction mode is retained on subscription rows. Test-mode and unverified records are excluded from MRR and provider price updates. Apply the migration before deploying the changed Edge Functions.
- [ ] After code deployment and data reconciliation, recheck Admin Subscriptions. Reallawn should show Starter at NGN 0 if it is free, and revenue should match provider-confirmed active paid subscriptions. Do not use the pre-fix NGN 94,000 figure for reporting until reconciled.

## P0 security and release evidence

- [ ] Verify the exact production frontend commit and Vercel deployment, plus the deployed versions of payment, webhook, subscription, payout, routing, email, and admin Edge Functions.
- [ ] Recheck all production environment settings and deployed function versions with the authorized Supabase account. On 2027-01-01, CLI access listed migrations and all 17 active functions, and the release-security check confirmed `APP_BASE_URL` exists. Secret values were not read, and deployed source/configuration has not yet been compared against this candidate.
- [ ] Complete the remaining authenticated cross-workspace, storage, denied-mutation, concurrency, public-function abuse, and provider-replay tests in an isolated staging environment.
- [ ] Run the support-session UI and direct-write denial tests against the exact production release using a controlled QA workspace.
- [ ] Confirm webhook replay, duplicate callback, out-of-order event, and failed-renewal behavior cannot create duplicate settlement or entitlement records.
- [ ] Record one complete hosted paid subscription journey for Growth and Business, including checkout, callback, webhook, active entitlement, renewal amount, and customer notification. Use the approved test or low-value UAT procedure and avoid accidental recurring enrollment.

## P1 payments and operations

- [ ] Confirm the customer received a live invoice receipt and that support can trace its provider reference.
- [ ] Complete an approved sandbox or live outgoing vendor payout test, including successful transfer, failed transfer, reversal, retry, idempotent replay, and ledger reconciliation. The current provider transfer balance and live payout readiness must be confirmed first.
- [ ] Resolve the 11 bank-directory rows without an authoritative provider code before treating the payout directory as complete.
- [ ] Confirm alerts and owners for webhook failures, subscription renewal failures, email delivery, Edge Function errors, payout backlog, wallet reconciliation, and service downtime.
- [ ] Verify production Sentry and consent-aware analytics, then run a visible test event/error.
- [ ] Confirm database and private-storage backups, retention, and a rehearsed restore procedure.
- [ ] Document incident severity, escalation contacts, launch monitoring coverage, rollback steps, and who can pause checkout or payouts.

## P1 customer and product acceptance

- [ ] Complete hosted authenticated UAT for signup, subscription renewal/cancellation, invoices and receipts, bills, vendor flows, workspace entitlements, team roles, MFA, support access, and customer/vendor imports.
- [ ] Verify support/contact and subscription messages reach monitored inboxes and that replies route to the right support owner.
- [ ] Review retention, deletion, export, bank-data handling, billing terms, cancellation language, support information, and legal approval.
- [ ] Run mobile, keyboard, screen-reader, contrast, and performance checks on public payment/signup and core workspace/admin journeys.
- [ ] Reconcile `docs/CLIENT_UAT_TESTING_GUIDE.md` and older release notes that still claim Paystack Live cutover has not happened.

## P2 dependency follow-up

- [x] Upgrade the vulnerable frontend build/test dependencies and audited transitive packages. The full local dependency audit reports no known vulnerabilities. This result is for the current local lockfile and does not verify deployed assets.

## Definition of done

- [ ] Public pricing, the stored billing catalog, deployed checkout configuration, Paystack Live plans, and all active paid subscription records agree on plan, amount, currency, and billing interval.
- [ ] Any Test-mode subscriptions causing legacy reminders are identified and safely stopped without changing Live subscriptions.
- [ ] Reallawn's provider linkage, plan, amount, entitlement, and the admin revenue metrics are reconciled from provider-backed evidence.
- [ ] All P0 items are closed with dated evidence, an owner, and passing verification before production is declared ready.
