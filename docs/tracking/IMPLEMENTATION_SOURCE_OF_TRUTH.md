# Moniger Implementation Source Of Truth

Last reviewed: 2027-01-01

## Purpose

Use this file as the single source of truth for remaining implementation work.

If this file conflicts with older phase or status docs, trust this file and update the older doc later.

## Review Basis

This review was based on the current repo state, especially:

- `docs/tracking/SUBSCRIPTION_IMPLEMENTATION_TRACKER.md`
- `docs/tracking/PHASE_5_PAYMENT_CHECKLIST.md`
- `docs/tracking/REMAINING_IMPLEMENTATION_PHASES.md`
- `docs/tracking/REMAINING_WORK_2026-04-19.md`
- `docs/IMPLEMENTATION_STATUS_SUMMARY.md`
- `supabase/functions/workspace-subscriptions/index.ts`
- `supabase/functions/_shared/paystack-subscriptions.ts`
- `supabase/functions/paystack-payments/index.ts`
- `supabase/functions/paystack-webhook/index.ts`
- `src/hooks/use-finance-data.ts`
- `src/hooks/use-operations-data.ts`
- `src/pages/Dashboard.tsx`
- `src/pages/Reports.tsx`
- `src/pages/Vendors.tsx`
- `src/admin/pages/AdminBanksPage.tsx`
- `supabase/migrations/20260420103000_add_business_subscriptions.sql`
- `supabase/migrations/20260422113000_add_workspace_subscription_checkout.sql`
- `supabase/migrations/20260514165000_add_banks_table.sql`
- `supabase/migrations/20260514203000_add_vendor_bank_id.sql`

## Current Snapshot

- [x] Workspace subscription billing is implemented with Paystack recurring checkout, callback verification, and webhook sync.
- [x] Public invoice payment collection is implemented with Paystack initialize, callback verification, webhook settlement, and receipt delivery.
- [x] Dashboard, reports, and payments already read confirmed payment data and refresh on a short live interval.
- [x] Vendor bank data foundation exists in the schema and UI.
- [x] Initial marketplace-routing schema foundation now exists for payout accounts and Paystack split configuration.
- [x] Basic incoming invoice payment routing and receiving-account setup are available on Starter as well as paid plans; dashboard onboarding highlights the receiving account as required before customers can pay invoices. Workspace owners/admins manage the destination while platform admins retain fee-rule control.
- [x] Platform-wide default Moniger routing fee, workspace-specific fee overrides, verified-subaccount refresh, and fail-closed invoice send/payment-link/checkout gates are implemented. Migration `20261111150000_global_marketplace_fee_and_routing_readiness.sql` and Edge Functions `workspace-payout-routing`, `paystack-payments`, and `workspace-email-delivery` were applied/deployed to linked Supabase project `qfhjlqskucabzxepqbpl` on 2026-11-11. The platform default is active at 15% NGN, matching the existing ready workspace fee. Standalone `/admin/marketplace-fees` is live in Vercel production deployment `dpl_9hhEbznGRMTiiN2j3BQG644fn2ms`, independent of workspace selection. UAT passed per user confirmation on 2026-11-11.
- [x] Marketplace routing of customer payments directly to workspace subscriber bank accounts is now implemented in sandbox-tested form with Paystack subaccounts and split configuration.
- [x] Paid Growth and Business workspace operations are locked until the subscription is active; Dashboard and Settings remain available so owners can renew.
- [x] The 2027-01-01 production rollout records Paystack mode from verified transactions and excludes Test/unverified subscription rows from Admin MRR and provider repricing. Migration `20270101112059_add_subscription_provider_mode.sql` is applied to linked project `qfhjlqskucabzxepqbpl`, and its column and constraint were verified.
- [x] The same rollout constrains email-confirmation redirects to the configured app origin, adds stricter action-specific payment/subscription/funding limits, binds local Vite dev/preview servers to loopback by default, and upgrades vulnerable frontend build/test dependencies. PR #111 merged to `develop` and PR #112 promoted the change to `main`. Production routes and the served registration bundle were checked after rollout.
- [ ] Historical subscriptions still need Live/Test reconciliation, and the legacy Test-mode NGN 29,000 reminders must be stopped through the correctly authorized Paystack Test account. Local code does not cancel provider subscriptions.
- [x] All 40 Edge Function source files pass Deno lint and all 17 entrypoints pass `deno check` on Deno 2.1.4, matching the hosted runtime version recorded in recent Supabase logs. The shared generated database types are included, and `pnpm check:edge-functions` runs both in the security-audit CI workflow. Source/compile success does not replace runtime/staging authorization and abuse testing.
- [ ] The outgoing Paystack transfer path is implemented, but latest recorded payout UAT failed before transfer creation because the provider transfer balance was insufficient. Successful provider transfer UAT and live transfer readiness remain open.
- [x] Temporary paid-feature testing access is separate from workspace billing: a time-limited override is bound to one authenticated user and workspace, checked by both app entitlements and database RLS/Starter-limit guards, and does not change the subscription plan, payment evidence, or revenue reporting. Migration `20261128190000_add_temporary_workspace_test_plan_access.sql` is applied to production; the verified owner user for Reallawn has Business-level access through 2026-12-28 16:06 UTC while billing remains Starter.
- [x] Admin workspace verification includes a super-admin-only, reason-required, 20-minute read-only snapshot. When an authenticator is enrolled, MFA is enforced server-side. The server returns an allowlisted workspace snapshot and records session start/end in audit logs.
- [x] Code opens the selected owner's or active member's real workspace UI in a separate tab through a time-limited support session. The admin's session remains in the admin tab. Restrictive RLS limits reads to the selected workspace, writes and private Storage access are denied, service-role mutation functions reject support-bound sessions, and an in-app banner checks session status. Session-inventory synchronization skips support sessions. The original support release is deployed. A follow-up in the current working tree replaces shared account-wide `app_metadata` markers with a database binding to the one support auth session. The follow-up migration, frontend, and Edge Functions are not yet applied/deployed; this closes a race where a normal login during support-token creation inherited the temporary support marker and was redirected to `/login`.
- [x] The 2027-01-01 security rollout inventories SECURITY DEFINER function grants, restricts privileged settlement/payout/trigger RPCs to the service role, moves signup email availability behind a rate-limited Edge Function, scopes feature-entitlement checks to active workspace members, and prevents arbitrary-ID admin checks. Migrations `20270101112059` and `20270101141849` are applied and hosted ACL/default-privilege verification passed. All 17 changed Edge Functions are active in Supabase, and the production registration bundle plus public-route smoke checks passed. Advisor findings and remaining Auth settings are recorded in the OWASP checklist.
- [ ] Follow-up migration `20270101222343_restore_workspace_operational_access_for_members.sql` restores authenticated execution of the RLS `has_workspace_operational_access` helper after the security-definer grant hardening omitted it. The function now requires active workspace membership for browser calls and keeps the service-role path. Apply this migration before the next workspace read UAT to resolve the observed `permission denied for function has_workspace_operational_access` error. Read-only linked verification confirmed the affected row is active Growth at NGN 5,000/month with a Paystack subscription ID and future renewal. Its null `provider_mode` is used for admin revenue/repricing eligibility and does not cause this workspace-access error.
- [ ] Supabase Auth still reports short email OTP length and leaked-password protection disabled. Review the hosted settings, update the client OTP validator alongside any OTP-length change, and confirm whether the current project plan supports leaked-password protection.
- [ ] Live-money and full end-to-end verification remain open, although the 2027-01-01 code and database security rollout is deployed.
- [x] Paid-to-paid workspace subscription switching rules are now defined and implemented for Paystack-managed checkouts.
- [x] Signup email availability treats only confirmed Supabase Auth emails as registered; existing unconfirmed accounts are allowed to continue the OTP confirmation flow. Existing accounts and their workspace data are preserved.
- [ ] Translation follow-through and production observability rollout are still incomplete.

## Important Paystack Update

Paystack has now confirmed that Moniger can support the marketplace routing model with:

- Subaccounts API
- Transaction Split API

Paystack also confirmed that no special enablement is required before integration.

That changes the implementation priority:

- [x] We now have a confirmed provider path for routing payments to workspace subscribers while retaining a Moniger service fee.
- [x] That path is now implemented in Moniger and verified in Paystack sandbox mode.
- [ ] Old backlog items that treated payout routing as only later Flutterwave research should no longer be treated as the main path for this use case.

## What The Review Confirmed In Code

### Billing and subscriptions

- [x] `business_subscriptions` exists and is populated by platform billing flows.
- [x] `subscription_checkout_sessions` exists for Paystack checkout reconciliation.
- [x] Paid workspace plans initialize real Paystack checkout.
- [x] `/pricing/confirmed` verifies the returned Paystack reference and syncs the canonical subscription record.
- [x] Paid workspace operations use a subscription-aware gate; inactive, cancelled, past-due, and expired Growth/Business workspaces are routed to renewal while Starter remains available.
- [x] Paid workspace access now fails closed at both the client gate and database RLS boundary: Growth/Business rows require confirmed Paystack subscription/payment evidence, and paid plans do not have a trial state.
- [x] Starter workspaces can add up to three customers and three vendors; the limit is enforced in the UI and by database triggers.
- [x] Starter workspaces can access wallet funding; funding remains limited to workspace owners/admins, while inactive paid subscriptions remain locked.
- [x] Public pricing cards now read from an admin-editable `billing_catalog` value published through a public site config endpoint.
- [x] Monthly workspace subscription prices are Growth NGN 5,000 and Business NGN 8,000 for new checkouts; existing Paystack subscriptions retain their current provider plan until changed separately.
- [x] Active Paystack Growth/Business access no longer depends on the legacy `last_payment_reference` field when the subscription has a provider subscription ID. This keeps active provider subscriptions with an empty legacy reference from being incorrectly gated in the client. It does not change the provider's recurring plan price.
- [x] Existing Paystack recurring subscriptions can be moved to the current NGN 5,000 Growth or NGN 8,000 Business catalog rate from Admin -> Subscriptions. The Super Admin action verifies the provider plan and every local record sharing that plan, updates the Paystack plan for all linked subscribers, then synchronizes local amounts. Paystack applies the amount at the next renewal and does not collect an immediate payment. The provider update is explicit and requires typed confirmation. Confirm the Paystack plan and next invoice amount after applying it.
- [ ] Production billing reconciliation from the 2027-01-01 browser review is still open. The public pricing page shows Growth NGN 5,000 and Business NGN 8,000. Paystack Live showed Growth NGN 5,000 with one active subscriber, while the Business provider plan remained NGN 89,000 with zero subscribers. The signed-in Paystack dashboard account could not update the Business plan because it lacks that privilege. The earlier Moniger Admin view showed Reallawn as Starter at NGN 89,000 with catalog NGN 0 and MRR NGN 94,000. MRR eligibility and price-update guard fixes are now deployed, but Reallawn provider linkage and source record still require reconciliation. Recheck current provider and Admin state before any correction. See `docs/tracking/PRODUCTION_BILLING_RECONCILIATION_CHECKLIST.md`.
- [x] Admin subscription revenue and repricing eligibility corrections are implemented and deployed. Migration `20270101112059_add_subscription_provider_mode.sql` adds nullable, verified `provider_mode` evidence. New subscription checkouts and verified webhook events persist Paystack's `live`/`test` domain, while historical or non-Paystack rows remain unverified until reconciled. Admin MRR and provider repricing require eligible Live evidence. Hosted application, function deployment, and schema verification passed. Historical provider reconciliation and production record correction remain pending.
- [x] Edge endpoint source controls use a shared atomic service-role RPC for public reads, contact intake, invoice checkout, account recovery, admin actions, subscriptions, wallet funding, routing, workspace email, and cron jobs. All 17 configured functions have a unit-level security contract test, with shared limiter and admin-action tests. Migration `20261227130000_add_edge_function_rate_limits.sql` and the 2027-01-01 function updates are applied/deployed. Per-function negative, cross-workspace, concurrency, and provider-retry runtime tests remain open.
- [x] New invoices default to a 7.5% tax rate and recalculate tax and grand total from line items; users can adjust the rate or set it to 0%.
- [x] The workspace shell now shows a subscription status banner, and `/reports` plus `/audit-trail` now show an in-app workspace upgrade page with direct checkout and a highlighted current-plan summary when the plan is not active.
- [x] Deployment resilience now uses a non-cacheable HTML app shell, immutable hashed assets, guarded lazy-chunk retry, and an admin action to clear the current browser's app cache without touching authentication or platform data.
- [x] Growth and Business workspaces can import/export customer and vendor CSV files using the documented templates; Starter workspaces retain their three-record limits and do not receive spreadsheet tools.
- [x] Customer CSV templates accept optional record-keeping bank fields with validation, while downloaded customer/vendor records mask account numbers by default.
- [x] Customer and vendor forms validate phone digit counts explicitly, offer Nigerian state suggestions, and keep primary save actions visible while scrolling.
- [x] Multi-workspace users can switch workspaces from the sidebar; the selected workspace is persisted per user and settings/subscription queries are scoped to the selected business.
- [x] The workspace profile upgrade action now opens a plan comparison dialog first, so users can review the available plans before starting checkout.
- [x] Self-service cancellation stops Paystack renewal, preserves access through the recorded renewal date, and records `cancel_at_period_end` with an audit event.
- [x] Paystack `invoice.payment_failed` events set the workspace subscription to `past_due` and notify active workspace finance users with a Settings recovery link; hosted retry and email-delivery verification remain release gates.
- [x] Added an hourly subscription-renewal automation path for 14-day and 48-hour reminders, idempotent delivery tracking, and expiry locking when an unpaid paid subscription passes its renewal date.
- [x] Added a workspace dashboard renewal countdown and Super Admin controls for the first-reminder and final-reminder timing; the default remains 14 days and 48 hours, and expiry enforcement remains server-side.
- [x] Paid Growth and Business checkout enables Paystack recurring billing automatically; workspace Settings now states the renewal state, and only Super Admins can re-enable a disabled subscription from the admin console.
- [x] Growth and Business plans require paid Paystack checkout before workspace operations are enabled; unpaid paid-plan signups remain in the upgrade/payment flow.
- [x] Active Growth or Business Paystack subscriptions whose stored recurring amount differs from the current catalog can start an explicit same-plan replacement checkout. The previous recurring subscription remains active until Paystack verifies the replacement, then the old subscription is disabled. The provider function and production frontend are deployed. Provider UAT and legacy subscription reconciliation remain pending.
- [x] Active paid Paystack entitlements no longer depend on the legacy `last_payment_reference` field when the provider subscription ID and active status are present.
- [x] Invoice delivery emails now enable the invoice's existing public payment link when sent and use `/pay/:paymentToken` as the primary CTA and plain-text fallback; they do not send customers to the authenticated workspace invoice route. The email summary includes the customer, invoice number, amount, dates, payment status, payment instructions, and a safety note.
- [x] Bill creation and editing calculate tax automatically from the subtotal at a 7.5% default rate, allow a different rate or 0% for exempt items, and show a visible subtotal/tax/total breakdown; line-item descriptions and extraction remain pending.
- [x] Active Growth and Business workspaces can attach private PDF/JPG/PNG/WEBP vendor invoice files up to 10 MB to bills; Starter users are blocked by both UI entitlement checks and storage/database RLS.
- [x] Optional customer bank details are stored separately from customer contact records, masked in the UI, and restricted by RLS to owner/admin/accountant roles. They are record-keeping only and are not used for payouts or refunds.
- [x] Bills support persisted line-item descriptions, quantities, unit prices, subtotal/tax/total calculations, print-ready breakdowns, private attachments with replacement/progress states, attachment audit events, and bill breakdown email delivery without exposing private storage paths.
- [x] Super Admin Settings includes a previewed, audited global deletion action that removes non-super-admin accounts, their owned workspaces and workspace data, and private bill attachments while protecting every current super-admin account and workspace. The action requires exact scope confirmation and is intended for controlled test-data cleanup.

### Customer payment collection

- [x] Public invoice payment links exist.
- [x] The `paystack-payments` Edge Function initializes and verifies hosted checkout.
- [x] The `paystack-webhook` Edge Function validates signatures and settles payments idempotently.
- [x] Receipt PDF generation and email delivery are implemented.

### Reporting and payment freshness

- [x] Payments queries use live refresh behavior.
- [x] Operations queries use live refresh behavior.
- [x] Dashboard and reports include confirmed receivable and Paystack settlement metrics.

### Banking foundation

- [x] The platform has a `banks` table.
- [x] Vendors now support `bank_id`.
- [x] Admins can manage the shared bank list.
- [x] There is now schema support for payout accounts, Paystack subaccount codes, and split configuration metadata.
- [x] Workspace wallet schema now exists and the dedicated Wallet page surfaces the wallet balance card.
- [x] The workspace now has a dedicated Wallet page in the sidebar for balance visibility and funding entry.
- [x] The dashboard now surfaces the workspace wallet balance as a summary metric.
- [x] The dashboard separately shows the Paystack-reported subaccount share for successful routed invoice payments; this is routed proceeds, not a live bank balance or outgoing funding-wallet balance.
- [x] The Wallet page shows month-to-date Paystack-reported invoice split allocations by currency and recent routed payments. These are not confirmed bank settlement balances, are separate from Moniger's spendable funding wallet, and cannot be withdrawn through Moniger.
- [x] The main workspace header surfaces a compact wallet chip that links to the dedicated Wallet page.
- [x] The main sidebar now includes dedicated Wallet and Marketplace Routing pages.
- [x] The wallet migration has been applied to the linked Supabase project `qfhjlqskucabzxepqbpl`.
- [x] Wallet funding session schema and confirmation/verification code now exist in the repository.
- [x] Wallet funding top-up flow now exists in code, with callback verification, webhook settlement, and funding history.
- [x] Pending wallet top-ups can be re-verified by workspace owners/admins through the authenticated funding function; wallet-verification and webhook exceptions record a processing stage and safe diagnostics, and unexpected webhook failures return a retryable 500.
- [x] Applied `20261120195000_read_financial_actor_from_jwt_claims.sql` to the production Supabase project after logs showed the service-role JWT was not recognized by the financial actor check. Function redeployment alone does not apply this database fix.
- [x] The wallet funding Edge Functions have been deployed from a Supabase-authenticated CLI session.
- [x] Re-verified the pending live top-up after applying the financial actor claims migration; the ₦200 payment settled once and the workspace wallet balance updated to ₦200.
- [x] Only workspace owners and admins can fund the workspace wallet.
- [x] Bank-code support now exists for the bank directory so vendor payout destinations can be routed through Paystack.
- [x] Workspace payout reservation schema now exists, and the payout-execution Edge Function has been deployed.
- [x] `Pay now` is wired to the payout-execution path so outgoing bill payouts now create a real payout request through the workspace wallet.
- [x] Workspace payout history now appears on the Wallet page so payout requests can be reviewed alongside wallet funding history.
- [x] The Bills page, workspace Settings, and vendor/bank setup screens now reflect the live wallet and payout flow.
- [x] The Bills table shows a visible `Pay now` action on each bill row, and the Vendors table provides a `Pay now` shortcut to choose an outstanding bill; both use the same wallet-backed payout safeguards.
- [x] Payout initiation is now rate-limited to reduce accidental double-submits and payout spam.
- [x] Fixed the `workspace-payout-execution` runtime failure caused by a missing `asNumber` helper referenced while loading workspace data; deployed the correction as version 18 to Supabase project `qfhjlqskucabzxepqbpl` on 2026-11-28. The handler now gets past that pre-provider failure; a controlled payout UAT is still needed to confirm the full provider transfer path.
- [x] Clarified the distinction between the Moniger workspace funding ledger and Paystack's available transfer balance. The 2026-11-28 attempt had ₦400 available and ₦0 reserved in the workspace wallet, but Paystack rejected the ₦107.50 transfer for insufficient provider balance before creating a transfer reference. The UI now explains this provider-balance requirement; a successful transfer UAT remains pending.
- [x] Wallet and payout tables now enforce least-privilege RLS, signed-in workspace authorization, idempotency keys, and anti-double-spend balance reservation protections.
- [x] Paystack transfer and transfer-recipient requirements have been reviewed for the outgoing payout flow; valid recipient bank details and sufficient provider balance are required, with any final compliance sign-off handled as an operational release gate.
- [x] Wallet payout history now covers the core payout lifecycle statuses and supports CSV export for workspace review.
- [x] Admin payout reporting now has a dedicated reporting view and export flow.
- [x] Admin business controls now include a payout freeze toggle that blocks new payout requests and pauses scheduled payouts while the hold is active.
- [x] Approval thresholds, maker-checker approval, and role-based payout permissions now protect higher-risk outgoing payouts.
- [x] Workspace-level payout limits now exist for per-transaction, daily, and weekly control.
- [x] Scheduled payout support now exists in the repository, including `scheduled_for` storage, wallet reservation at schedule time, and a 5-minute cron runner.
- [x] Scheduled payout cancellation and rescheduling now exist, and the Wallet page exposes those controls for reserved scheduled payouts.
- [x] Temporary scheduled payout failures now stay reserved and retry automatically with exponential backoff.
- [x] Outgoing payout status changes now emit finance notifications and settle via the Paystack transfer webhook for completed, failed, and reversed transfers.
- [x] Outgoing bill and payment records now reconcile from payout settlement outcomes instead of relying only on the client-side request state.
- [x] Wallet payout history now distinguishes bookkeeping state from provider transfer state, and payout errors use friendlier user-facing copy.
- [x] Successful payouts now surface a wallet confirmation card with copyable receipt-style details.
- [x] Product copy now reflects real wallet funding and provider-backed payout behavior instead of interim tracking-only wording.
- [x] A dedicated outgoing payouts smoke-test runbook now exists for repeatable verification after each implementation.
- [x] Payout lifecycle actions now write audit log entries for creation, scheduling, submission, cancellation, retry, completion, failure, and reversal.
- [x] Support lookup screens now expose payout records and payout audit history for support visibility.
- [x] There is now a backend provider flow for payout-account save and Paystack subaccount sync.
- [x] There is now a backend flow for Paystack split configuration in addition to payout-account sync.
- [x] Payment settlement now preserves payout-routing reconciliation metadata for later audit.

## Remaining Implementation Checklist

### 1. Production Rollout And Verification

- [x] Deploy the latest frontend build to the production domain.
- [x] Confirm SPA rewrites are live for `/pay/:paymentToken` and `/pay/:paymentToken/confirmed`.
- [x] Set `VITE_PUBLIC_APP_URL` in the frontend environment.
- [x] Confirm `APP_BASE_URL` in Supabase Edge Function secrets matches production behavior.
- [x] Confirmed the linked Supabase project has `PAYSTACK_SECRET_KEY`; a successful invoice webhook with `payload.data.domain=live` proves the configured key is operating in Paystack Live mode for invoice checkout.
- [x] Confirm receipt email secrets are present if live receipt delivery is required.
- [x] Ran a ₦100 live invoice payment on 2026-11-11: payment status `completed`, invoice status `paid`, amount paid ₦100, and `charge.success` webhook processed with zero retries. The receipt email still needs user confirmation.
- [ ] Run a full live workspace-subscription test from pricing page to verified subscription sync.

Live cutover checklist after Paystack approval:

- [x] Replace the production `PAYSTACK_SECRET_KEY` with the live key. The successful live invoice payment confirms the payment and webhook path uses Live; workspace subscription checkout still needs its own end-to-end verification.
- [x] Confirmed live webhook delivery to `https://qfhjlqskucabzxepqbpl.supabase.co/functions/v1/paystack-webhook` by the processed live `charge.success` event (2026-11-11).
- [ ] Re-run `npm run verify:production:routes` after the live-key swap to confirm the production domain still serves the expected callback routes.
- [x] Run one intentional low-value live invoice payment on `moniger.net`; callback succeeded per user report, and linked database confirms live webhook capture, `payments.status = completed`, and `invoices.status = paid` (₦100, 2026-11-11).
- [ ] Confirm the customer received the live invoice payment receipt.
- [ ] Run one intentional low-value live workspace subscription checkout on `moniger.net` and confirm callback success, `subscription_checkout_sessions.status = completed`, and `business_subscriptions.status = active`.
- [ ] Confirm the live invoice-payment receipt flow still succeeds if production receipt delivery is enabled.
- [ ] Record the exact live references and outcomes here once both live checks pass.

### 2. Workspace Subscription Hardening

- [x] Define paid-to-paid switching behavior for `growth` to `business`, `business` to `growth`, and renewal timing.
- [x] Decide how existing Paystack subscriptions should be cancelled, replaced, or migrated during plan changes.
- [ ] Document the QA convention for test emails accepted by Paystack so `.test` and similar domains are avoided.
- [ ] Run a production-like renewal and cancellation webhook test set and record the result here.

### 3. Marketplace Routing Via Paystack Subaccounts And Transaction Splits

- [ ] Finalize the product rules for who counts as a workspace subscriber, who owns the payout destination, and how Moniger fees are calculated.
- [ ] Decide whether split logic is percentage-based, flat-fee-based, or plan-based.
- [x] Add database tables and types for subscriber payout accounts, provider subaccount codes, split metadata, verification state, and audit fields.
- [x] Add a secure backend flow to create and update Paystack subaccounts from subscriber bank details.
- [x] Add a secure backend flow to create or resolve the required Paystack split configuration.
- [x] Add workspace UI for collecting and updating subscriber payout bank details.
- [x] Add validation and support handling for incomplete or invalid bank-account onboarding.
- [x] Update payment initialization flows so eligible marketplace transactions include the correct Paystack subaccount and split configuration.
- [x] Extend webhook handling and payment metadata so split-related settlements can be reconciled and audited.
- [x] Expose split and payout-routing visibility in admin and support tools.
- [ ] Add automated tests for subaccount creation, split initialization, failed onboarding, and webhook reconciliation.
- [x] Run an end-to-end Paystack sandbox test proving that Moniger retains its fee while the subscriber portion routes correctly.
- [x] Verify webhook delivery independently in sandbox conditions so routed payments do not rely only on the browser confirmation callback for fast settlement visibility.

### 4. Product And Platform Follow-Through

- [ ] Finish the remaining translation coverage across entity pages and public marketing pages.
- [ ] Run a multi-locale layout QA sweep after the remaining strings are moved.
- [ ] Configure production Sentry environment values.
- [ ] Configure production analytics keys and validate consent-aware behavior.
- [ ] Supply hosted Playwright credentials and payment-path secrets for live E2E runs.
- [ ] Run the existing Playwright finance and payment journeys against a deployed environment.

## Stale-Doc Notes From This Review

- [ ] Update older docs that still describe dashboard and reporting payment visibility as missing, because the current code already includes those metrics and live refresh behavior.
- [ ] Update older docs that still describe payout routing mainly as Flutterwave research, because Paystack is now the confirmed path for the workspace-subscriber routing model.
- [ ] Keep `docs/tracking/SUBSCRIPTION_IMPLEMENTATION_TRACKER.md` focused on subscription-specific work and use this file for cross-platform implementation status.

## Recent Update

### 2026-05-21

- [x] Added `supabase/migrations/20260521101500_add_paystack_marketplace_routing_foundation.sql`.
- [x] Added `business_payout_accounts` for per-workspace payout bank details and Paystack subaccount metadata.
- [x] Added `business_payment_split_configs` for per-workspace fee-model and Paystack split metadata.
- [x] Added indexes, update triggers, and RLS policies for both tables.
- [x] Added `supabase/functions/workspace-payout-routing/index.ts` for authenticated payout-account retrieval and Paystack subaccount sync.
- [x] Added `supabase/functions/_shared/paystack-marketplace.ts` for Paystack bank lookup, account resolution, and subaccount create/update calls.
- [x] Extended `workspace-payout-routing` with split-config save and Paystack split sync for percentage mode.
- [x] Added flat-fee config support that is stored as a provider-ready `transaction_charge` strategy for later payment initialization.
- [x] Applied the migration to the linked Supabase project `qfhjlqskucabzxepqbpl`.
- [x] Deployed `workspace-payout-routing` to the linked Supabase project.
- [x] Redeployed `workspace-payout-routing` after adding split-config sync support.
- [x] Confirmed the deployed function rejects unauthenticated requests with `401 Missing authorization header`.
- [x] Wired `paystack-payments` so ready marketplace-routing configs now inject `split_code` or `subaccount` plus `transaction_charge` during Paystack checkout initialization.
- [x] Preserved `marketplace_routing` metadata through payment settlement so routing context remains available for audit and reconciliation.
- [x] Extended `admin-console` payments responses to include marketplace-routing settlement summaries for completed payments.
- [x] Added admin payment-details UI so platform admins can inspect routing mode, provider codes, settled amount, and provider fees per payment.
- [x] Added workspace settings UI for payout-account management only.
- [x] Restricted Moniger fee-rule access to platform admins only.
- [x] Removed the Moniger fee-rule section from workspace settings entirely so only platform admins can access it.
- [x] Added onboarding guardrails for invalid country/currency codes, unsupported live-sync countries, and stale fee-rule re-sync requirements after payout-account changes.
- [x] Added Vitest coverage for payout-routing validation guards used by workspace payout setup and admin fee-rule entry.
- [x] Added Playwright coverage for workspace payout-routing UI gating and admin fee-rule validation, and verified the focused spec against configured QA accounts.
- [x] Added Vitest coverage for marketplace-routing checkout decisions and settlement metadata enrichment.
- [x] Ran a routed Paystack sandbox payment proof against a real test subaccount and split config.
- [x] Confirmed checkout initialization stored `marketplace_routing` metadata with `provider_split_code` and `provider_subaccount_code` on the pending payment row.
- [x] Confirmed the deployed confirmation route on `https://www.moniger.net/pay/:paymentToken/confirmed` auto-completed a routed sandbox payment when the page remained open long enough for `verify-payment` to finish.
- [x] Confirmed completed payment metadata now includes `marketplace_routing.settlement` showing Moniger's 15% share and the workspace subaccount's 85% share.
- [x] Added `scripts/verify-routed-paystack-webhook.mjs` plus `npm run verify:webhook:routed` to repeat the routed sandbox proof and check whether `platform_webhook_events` captured Paystack delivery.
- [x] Confirmed `platform_webhook_events` now captures Paystack `charge.success` webhook deliveries for routed sandbox payments, including processed timestamps and the matching reference.
- [x] Added `scripts/verify-production-routes.mjs` plus `npm run verify:production:routes` to check the production app shell and payment-route rewrites on `moniger.net`.
- [x] Confirmed `https://www.moniger.net/pay/:paymentToken` and `https://www.moniger.net/pay/:paymentToken/confirmed` both return the SPA shell in production.
- [x] Confirmed the deployed payment confirmation page renders correctly on `moniger.net` for an invalid demo token and shows the expected `Payment confirmation` invalid-link state.
- [x] Linked the repo to the Vercel project `enyasystems-projects/moniger` and confirmed `VITE_PUBLIC_APP_URL` exists in the Production environment.
- [x] Deployed the latest `develop` frontend build to `https://www.moniger.net` via Vercel production deployment `dpl_GU7Nf2PuSTKH82MXgQ2MoGfF5XmQ`.
- [x] Confirmed the linked Supabase project `qfhjlqskucabzxepqbpl` has the expected production secret names for `PAYSTACK_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`, and `APP_BASE_URL`.
- [x] Ran hosted Playwright production smoke checks for workspace finance surfaces, workspace payout-routing settings visibility, and platform-admin payout fee-rule management after the fresh frontend deploy.
- [x] Confirmed the public invoice payment page still renders the expected hosted shell on production, although the current `PLAYWRIGHT_PAYMENT_PATH` fixture still points to a placeholder token rather than a real live invoice.
- [x] Added `scripts/verify-production-live-checkout-init.mjs` plus `npm run verify:production:live-init` to create a production QA invoice, initialize a production-domain invoice checkout, and initialize a production-domain workspace subscription checkout without completing a charge.
- [x] Confirmed production-domain invoice checkout initialization loads a real Paystack Checkout page and returns to `https://www.moniger.net/pay/:paymentToken/confirmed` when completed in Paystack `TEST` mode.
- [x] Confirmed production-domain workspace subscription checkout initialization loads a real Paystack Checkout page and returns to `https://www.moniger.net/pricing/confirmed` when completed in Paystack `TEST` mode.
- [x] Confirmed production-domain `TEST` mode checkouts still settle invoice payments, subscription checkout sessions, and workspace subscription records correctly without charging real money.
- [x] Fixed the signed-out `/pricing/confirmed` experience so completed Paystack subscription references now show a real success state instead of forcing the user to sign in again before seeing the activated result.
- [x] Defined and implemented paid-plan switching rules so a new paid checkout can replace an existing active Paystack subscription, then disable the older recurring record after the replacement subscription is verified.
- [x] Added `20260521174500_add_subscription_switch_metadata.sql` so `subscription_checkout_sessions` now remembers which recurring Paystack subscription a replacement checkout is meant to retire safely.
- [x] Redeployed `workspace-subscriptions` and `paystack-webhook` after adding paid-plan replacement handling for browser-confirmation and webhook-confirmation flows.
- [x] Added focused Vitest coverage for paid-plan switch classification covering first paid checkout, no-op reselects, upgrades, downgrades, and billing-cycle changes.
- [x] Added focused Vitest coverage for Paystack subscription reconciliation helpers covering webhook subscription-code extraction, canonical status mapping, renewal-date fallbacks, and provider metadata fallback behavior.
- [x] Added a dedicated Playwright spec for the public invoice confirmation placeholder route so production-safe invalid-reference behavior is covered separately from the live payment-path fixture.
- [x] Added focused helper coverage for public invoice payment-link builders and a dedicated Playwright spec for the pricing confirmation page when no Paystack reference is present.
- [ ] Historical note from the earlier rollout: production-domain TEST-mode checkout and settlement were verified at that time. The 2027-01-01 browser review now confirms Paystack Live is available and has one NGN 5,000 Growth subscriber. Live Business price alignment and complete live subscription checkout/renewal verification remain open in `docs/tracking/PRODUCTION_BILLING_RECONCILIATION_CHECKLIST.md`.
- [ ] Broader automated coverage still needs more work before release to `main`, but provider-level subscription reconciliation helpers and public payment confirmation placeholder coverage are now in place.

## Recommended Next Build Focus

1. Close production rollout verification for the already-implemented Paystack invoice and subscription flows.
2. Close production rollout details for marketplace routing, especially live secrets, webhook visibility, and deployment settings.
3. Resolve paid-plan switching rules before additional billing complexity is added.

### 2026-09-26 — Starter feature access

- [x] Starter workspaces retain access to Dashboard, Customers, Invoices, and Payments for basic payment tracking.
- [x] Starter navigation visibly locks Bills, Vendors, Reports, Team, Audit Trail, Funding, and Marketplace Routing.
- [x] Direct navigation to a locked Starter route renders the in-dashboard upgrade screen instead of the feature page.
- [x] Added `has_workspace_feature_access` and aligned RLS for vendors, bills, team mutations, audit logs, and marketplace routing; membership reads remain available so Starter workspace resolution continues to work.
- [ ] Growth and Business remain the paid tiers for the locked workspace areas; billing and live-money rollout status remains governed by the existing subscription source-of-truth entries.

### 2026-09-26 — Invoice creation clarity and Starter limits

- [x] Invoice creation now explains the three-step flow as Customer & dates, Items & totals, and Review & send.
- [x] New invoices receive a default 14-day due date, while the customer and due date are clearly required before continuing.
- [x] Starter workspaces show monthly invoice usage and are limited to 10 non-cancelled invoices per calendar month by a database trigger.
- [x] Starter workspaces do not see advanced invoice filters or PDF export actions; these remain available to paid plans.

### 2026-09-23 — Client feedback hardening in local validation

- [x] Added shared Vendor and Business phone validation that rejects alphabetic and unsupported characters in the browser and database trigger paths.
- [x] Added same-workspace relationship checks for invoices, bills, payments, and payout records in the local migration set.
- [x] Added a bounded Supabase request timeout so Dashboard, Payments, Reports, and Audit Trail requests resolve to an error state instead of spinning indefinitely.
- [x] Separated unresolved subscription status from the `Starter` display fallback and added retry/error handling for subscription-gated pages.
- [x] Consolidated lazy-route and protected-route full-page loading into the shared `RouteLoadingScreen`; removed the invalid landing-page image priority prop that produced a React console warning.
- [x] Authenticated multi-company isolation and Starter/Growth/Business page rendering now have local UAT evidence; full entitlement coverage and multi-workspace switching remain open.
- [ ] A visible workspace selector is still required before multi-membership workspace-switch acceptance can be completed.
- [ ] The new migrations are applied to the local Supabase instance only; remote migration and production deployment remain intentionally pending approval.

### 2026-09-24 — Signup confirmation and payment continuation

- [x] Paid Growth and Business signup now initializes the Paystack checkout immediately after account creation while the signup email confirmation remains pending.
- [x] The public checkout session is tied server-side to the newly created user-owned workspace and cannot activate access from the browser alone.
- [x] Paystack confirmation and webhook reconciliation remain the source of truth for paid workspace activation.
- [x] Native Supabase email confirmation is enabled for new accounts; the confirmation link returns to `/dashboard` and the dashboard shows the confirmed state.
- [x] Signed-out paid checkout confirmation now shows a prominent payment-success state, an automatic sign-in/dashboard fallback, and a manual dashboard link.
- [x] Authenticated legacy sessions without a confirmed email show a resend-confirmation action and remain restricted from full workspace activation.
- [x] Signup success now presents a six-digit email OTP field inline, restores pending verification after a same-tab refresh using sessionStorage (email/destination/cooldown only), verifies the address before continuing, and supports a rate-limited resend. Login also retains an OTP fallback for existing unconfirmed accounts. The confirmation email shows a selectable OTP with explicit copy instructions and keeps the confirmation link fallback. Email-client JavaScript clipboard buttons are not supported, so copying uses normal text selection. Supabase Auth enforces the resend limits; the UI shows a 60-second cooldown.
- [x] Terms of Use and Privacy Policy links on registration open accessible, scrollable dialogs backed by the same content as their standalone pages, preserving the in-progress signup form without persisting credentials.
- [x] Public landing page content containers are widened to 1,600px on desktop so the hero, proof, feature, testimonial, and footer sections use the available viewport more fully; the hero dashboard preview is framed in a wide crop to make the product UI legible at desktop sizes.
- [x] Login detects valid-password accounts with unconfirmed email, presents a six-digit signup OTP entry step, and supports resend through Supabase Auth. The confirmation email template includes a selectable OTP with copy instructions and the existing confirmation link. Resends honor the configured one-email-per-minute project limit and Supabase Auth endpoint rate limits; the UI also shows a 60-second resend countdown.
- [x] Registration plan selection advances directly to workspace details when a user chooses a plan; Back returns to plan selection so the user can revise it.
- [ ] Confirm the final production signup behavior with one disposable Starter account and one disposable paid-plan account, including payment and direct dashboard landing.

### 2026-10-02 — Security remediation branch

- [x] Created `fix/security-remediation-2026-10-02` from `develop` after pruning local and remote branches already merged into `develop`; the remaining unmerged client-feedback branch was preserved.
- [x] Scoped payout bill, payout, vendor, and wallet lookups to the authenticated workspace and added explicit payout ownership assertions.
- [x] Applied `20261002130000_lock_wallet_and_payout_mutations.sql` so authenticated clients can read eligible wallet/ledger state but cannot directly mutate financial records.
- [x] Replaced browser-triggered privileged signup alerts with an `auth.users` database trigger and server-only shared secret; the linked migration and `signup-alert` function are deployed.
- [x] Centralized internal continuation-path validation, upgraded React Router to 7.18.4, removed unsafe chart HTML injection, and removed request-origin fallbacks from billing/security links.
- [x] Normalized dependency management on pnpm and removed unused competing lockfiles. The production dependency audit now reports no known vulnerabilities, and CI enforces `pnpm audit --prod --audit-level=high`.
- [x] Added immutable wallet-ledger protections and notification-link write validation in `20261002140000_immutable_wallet_ledger.sql`; the migration is applied to the linked project.
- [x] Added signed, five-minute, one-time signup-alert requests with nonce consumption, per-IP/per-user rate limits, generic unauthenticated responses, and malformed-user-id rejection in `20261002150000_harden_trusted_alerts_and_financial_invariants.sql`.
- [x] Added database-enforced financial actor, workspace, amount, currency, idempotency, source-event, and payout-transition invariants through security-definer mutation triggers.
- [x] Added configuration validation tests for `APP_BASE_URL`, malicious notification-link regression coverage, and hostile chart-style tests. The changed functions are deployed.
- [x] Linked Supabase migrations are applied and the changed functions are deployed. Disposable two-workspace authorization, storage, and provider replay matrices remain release follow-up work documented in `docs/SECURITY_REMEDIATION_CHECKLIST_2026-10-02.md`; production-mutating verification scripts must run only against staging/disposable fixtures.

### 2026-11-10 — Production Supabase deployment audit

- [x] Compared linked project `qfhjlqskucabzxepqbpl` migration history with the repository: all 75 local migrations match through `20261002173000`; no pending migrations were reported.
- [x] Downloaded deployed `workspace-email-delivery` source and confirmed it includes the invoice item, subtotal, and tax breakdown updates.
- [x] Redeployed `paystack-webhook` from the current repository and confirmed deployed version 21 is active.
- [x] Redeployed `workspace-wallet-funding` from the current repository and confirmed deployed version 8 is active.
- [x] Downloaded both redeployed functions and confirmed their entrypoints and relevant shared helpers match the repository.
- [x] Added `scripts/backfill-bank-codes.mjs` and `docs/payouts/BANK_CODE_BACKFILL_RUNBOOK.md` as a tracked dry-run-first replacement. It accepts unique literal, provider-declared alias, or normalized-name matches and requires an explicit `--apply` flag plus typed confirmation for writes.
- [x] Ran the tracked read-only preview on 2026-11-11: 29 initial exact normalized matches, then an exact Access Bank match and provider-declared OPay alias; exactly 11 rows remain without a supported provider code.
- [x] Applied 31 reviewed exact/declared-alias matches after typed confirmation and verified with a fresh read-only preview; exactly 11 rows remain without codes.
- [x] Vendor payout bank selection disables banks without a verified provider code and explains why.
- [x] Added searchable bank selectors with logos for vendor bank details, customer bank records, and workspace payout routing. Logo URLs use a pinned jsDelivr-hosted logo catalog; 279 active rows have institution-specific assets and the remaining 24 use the catalog's generic mark.
- [x] Applied `20261111120000_seed_paystack_nigerian_banks.sql` to the linked project and verified 303 active bank rows with 292 distinct provider codes. All 297 provider names are searchable, including five names sharing a provider code; 11 legacy rows without verified codes are unavailable for payout selection.
- [ ] Reconcile the 11 skipped bank rows with authoritative provider/bank information before marking bank-code coverage complete.
- [x] Retired the remote-only `admin-backfill-bank-codes` function and removed its unused `BANK_CODES_SYNC_TOKEN` secret from linked project `qfhjlqskucabzxepqbpl` on 2026-11-11 after confirming no repository callers or database cron jobs; its deployed implementation accepted the sync token in the URL and used fuzzy bank-code matching. The tracked dry-run-first script is the supported backfill path.
