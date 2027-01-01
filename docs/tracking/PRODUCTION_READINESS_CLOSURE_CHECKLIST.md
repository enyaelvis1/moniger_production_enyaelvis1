# Moniger Production Readiness Closure Checklist

Last reviewed: 2027-01-01

This is the ordered execution checklist for closing the production-readiness gaps identified in the current repository and production review. Keep an item open until its evidence is recorded. A local code change or successful build does not establish that a production setting, deployment, payment, or security control works in the hosted environment.

## Current decision

**NO-GO for a customer-facing launch that accepts live money.** Billing reconciliation, hosted security verification, provider-backed payout UAT, operational recovery, and authenticated customer UAT still need evidence.

The 2027-01-01 billing-eligibility, redirect, rate-limit, dependency, and SECURITY DEFINER changes are merged to `develop` and `main`. Both linked Supabase migrations are applied and verified, and all 17 changed Edge Functions are deployed. Production route and registration-bundle smoke checks passed. Authenticated and financial journeys were not exercised, and production secret values were not read.

## Evidence already recorded

- [x] Public pricing displays Growth at NGN 5,000/month and Business at NGN 8,000/month.
- [x] Paystack Live Growth is NGN 5,000/month and one active Growth subscription at that amount was observed.
- [x] A read-only Paystack Live plan-list recheck on 2027-01-01 confirmed Growth plan `PLN_uvg9fvy0strlm4j` is active at NGN 5,000/month with one subscription. Business plan `PLN_uehs25s4jy0371b` is active at NGN 89,000/month with zero subscriptions. No provider billing data was changed.
- [x] Source-level security contract coverage exists for all 17 configured Edge Function directories, with shared limiter, request-bound, and admin-action tests.
- [x] The current test suite passed with 60 files and 340 tests. The production build and frontend TypeScript check passed. ESLint passed with zero errors and 26 non-blocking React Fast Refresh warnings. Deno lint passed for all 40 Edge Function source files, all 17 entrypoints type-checked, and the production dependency audit found no known vulnerabilities.
- [x] The production root and payment routes returned the app shell in the route smoke check. This is route availability evidence only.
- [x] The latest local production-build Lighthouse run passed configured thresholds: Performance 0.94, Accessibility 0.96, Best Practices 1.00, LCP 1.8s, TBT 220ms, and CLS 0. Field performance on mid-range devices and Nigerian networks remains open.
- [x] The recurring production operations and security review meeting is listed as a required open process item in the main readiness checklist.
- [x] The deployed code records Paystack `live`/`test` mode from verified transaction evidence and excludes test and unverified subscriptions from Admin revenue and repricing. Migration `20270101112059_add_subscription_provider_mode.sql` is applied to the linked project and its field/constraint were verified.
- [x] The deployed code rejects email-confirmation redirect URLs whose origin differs from the configured app origin, and applies tighter per-action limits to payment verification and subscription cancellation/verification.
- [x] All 17 Edge Function entrypoints pass `deno check` on Deno 2.1.4, matching the version in the latest hosted runtime evidence. A pinned CI check is now included. This is compile evidence only and does not replace deployed runtime security testing.
- [x] The Paystack checkout URL returned by the backend is now restricted to HTTPS URLs on `checkout.paystack.com` before browser navigation. Unit tests cover accepted and hostile redirect values.
- [x] The production route smoke check returned the app shell for `/`, `/pay/test-token`, and its confirmation route. The confirmation page displayed its expected invalid-fixture message. This does not verify an authenticated or real payment flow.
- [x] Android-sized Chrome emulation checked the local candidate at 412px and 320px for the homepage, pricing, registration, login, contact, and invalid invoice-link page. No horizontal overflow was found, the 5,000/8,000 pricing was visible, and a signed-out `/admin/users` request redirected to login. The invalid-link test exposed and now covers the stale loading/zero-balance state. This was a public/mobile-browser smoke check, not authenticated workspace UAT or native Android testing.
- [x] `verify:release:security` passed on 2027-01-01 and confirmed `APP_BASE_URL` exists for the linked project. The check does not reveal or validate secret values or every environment setting.

## Phase 1 — Establish release ownership and access

- [ ] Assign a release owner and backup who can pause checkout or payouts and authorize rollback.
- [ ] Obtain a Paystack account administrator who can manage Live plans and confirm transfer capability, limits, fees, prefunding, and reversal handling.
- [ ] Obtain authorized Supabase project-management access for a read-only verification of production secrets, migration history, and deployed function versions. Record names and status only. Never copy secret values into the checklist.
- [ ] Record the target Git commit, Vercel deployment, Supabase project reference, applied migration version, deployed Edge Function versions, and environment names for the candidate release.
- [ ] Record each open critical or high risk with an owner, mitigation, evidence location, and review date.

**Pass condition** — named owners can inspect and operate the intended production services, and the exact release target is recorded.

## Phase 2 — Reconcile plans, subscriptions, and revenue

- [ ] Have the Paystack administrator set the Live Business plan to NGN 8,000/month or create the correct new Live plan and prevent new checkout from using the unused NGN 89,000 plan.
- [ ] Verify the deployed Moniger checkout resolver uses the Live Growth NGN 5,000 and Business NGN 8,000 monthly plans. Record plan codes, currency, interval, and subscriber counts.
- [ ] Identify the Test-mode Growth NGN 29,000 and Business NGN 89,000 subscriptions that still generate notices. Cancel or migrate only confirmed Moniger test subscriptions and verify their reminders stop. Do not modify Live subscriptions during test cleanup.
- [ ] Match every active paid Moniger subscription to the correct Paystack Live subscription using provider IDs and provider evidence. Record next renewal amounts and dates.
- [ ] Reconcile the Reallawn subscription by retrieving its provider customer ID, subscription ID, plan code, status, renewal date, and Live/Test environment. Correct its plan, amount, entitlement, and linkage only after that provider match. Write an admin audit event for any data correction.
- [x] Deploy the Admin Subscriptions pricing and revenue safeguards. The production UI and Edge Function exclude Starter, inactive, free/manual, zero-amount, and unlinked records from recurring revenue, and ineligible rows do not offer repricing. Historical provider reconciliation remains open.
- [x] Add and deploy persisted provider-mode evidence for verified Paystack subscription transactions. Migration `20270101112059_add_subscription_provider_mode.sql` is applied and verified. Historical and unverified rows remain `NULL` until they are matched against Paystack.
- [ ] Run safe Growth and Business checkout tests. Verify initialization, amount, currency, callback, webhook settlement, entitlement, renewal date, and customer notification without creating an unintended live charge.
- [ ] Confirm old NGN 29,000 notices stop for the affected account and new renewal notices match the provider-confirmed amount.

**Pass condition** — public pricing, billing catalog, deployed checkout, Paystack Live plans, active paid subscriptions, entitlements, renewal notices, and admin revenue reporting agree.

## Phase 3 — Close security verification gaps

- [x] Verified the active versions of all 17 Edge Functions and applied migrations through authorized Supabase CLI access.
- [ ] Verify production secrets and compare deployed function source/configuration against the release candidate. Do not copy secret values into evidence.
- [x] Resolve the full-file Deno lint and type-check backlog. All 40 Edge Function source files pass Deno lint and all 17 configured entrypoints pass `deno check` with Deno 2.1.4. `pnpm check:edge-functions` runs both checks and is wired into the security-audit workflow. This does not establish deployed runtime behavior.
- [x] Add and deploy code-level action limits for payment initialization/verification, workspace subscription checkout/cancel/verification, and wallet top-up verification. Values and runtime gaps are recorded in `ENDPOINT_SECURITY_CHECKLIST.md`. Negative, abuse, and concurrency runtime tests remain open.
- [ ] Run the endpoint matrix against a disposable local or staging Supabase project for all 17 configured functions. Cover missing authentication, wrong role, forged workspace/resource IDs, malformed and oversized input, rate limits, and safe errors.
- [ ] Run concurrent requests at and above configured limits. Verify throttled requests cannot mutate data and one user or workspace cannot consume another tenant's quota.
- [ ] Verify RLS and service-role application checks with at least two workspaces and owner, admin, accountant, and member roles. Test reads and denied mutations for bills, vendors, wallets, payouts, invoices, customers, and subscriptions.
- [ ] Verify private Storage download, replacement, deletion, and signed-URL isolation across workspaces.
- [ ] Verify support-session access in the hosted release. Confirm the selected workspace loads in an isolated tab, the admin tab remains intact, reads remain scoped, writes and private Storage are denied, and expiry or revocation closes access.
- [ ] Verify duplicate, replayed, out-of-order, and concurrent webhook/callback events do not duplicate payment settlement, wallet credit, payout, subscription, or entitlement records.
- [ ] Verify provider timeout and retry recovery, cron authorization, and failure behavior in disposable fixtures.
- [ ] Review function logs for secrets, access tokens, full financial details, and unnecessary personal data.
- [ ] Verify production admin and Super Admin accounts are individually assigned, MFA-protected, auditable, recoverable, and free of unused privileges. Verify normal users cannot access admin routes.
- [ ] Run the security release script with an authorized account and save sanitized evidence. Do not run destructive or financial-abuse tests against production.

**Pass condition** — each security scenario has a passing automated or hosted result, denied requests cause no mutation, and production configuration and deployed versions are verified.

## Phase 4 — Verify customer payments and money movement

- [ ] Verify a low-value customer invoice payment through Paystack, callback, webhook, invoice settlement, receipt delivery, and workspace incoming-routing reconciliation.
- [ ] Verify wallet funding through initialization, provider confirmation, idempotent webhook settlement, ledger credit, and visible wallet balance.
- [ ] Confirm the outgoing payout capability and funding source with the Paystack account owner. A previous payout attempt was rejected because Paystack transfer balance was insufficient. Confirm sufficient provider balance before another transfer attempt.
- [x] Reconcile the repository documentation about outgoing payouts. The wallet ledger and Paystack transfer request path are implemented, while successful provider transfer UAT and live readiness remain open. `AGENTS.md`, the source-of-truth, and payout guidance now use this distinction.
- [ ] Complete controlled payout UAT in an approved test environment before any live-money test. Verify recipient creation, successful transfer, insufficient balance, provider rejection, reversal, retry, scheduled execution, cancellation, idempotent replay, wallet reservation, ledger entries, and bill/payment reconciliation.
- [ ] Confirm 11 bank-directory records without authoritative provider codes remain disabled and decide whether to resolve them or retain them as unavailable. Do not guess provider codes.
- [ ] Confirm webhook, email, payout-backlog, wallet-reconciliation, and service-health failures alert an assigned owner.
- [ ] Record provider references and sanitized request/response evidence for each money-flow scenario.

**Pass condition** — every enabled money flow has provider-confirmed status, correct single-settlement ledger effects, user-visible outcomes, and a documented recovery path.

## Phase 5 — Complete hosted UAT and customer-facing review

- [ ] Run authenticated hosted UAT for Starter signup, Growth and Business checkout, renewal, cancellation, expiry, and access recovery.
- [ ] Run hosted UAT for invoice creation, taxes, payment links, payment, settlement, receipt delivery, and customer balance/routing presentation.
- [ ] Run hosted UAT for bills, vendors, bill attachments, `Pay now`, payout status, workspace funding, imports, reports, team roles, and support access.
- [ ] Verify invitation, password reset, MFA enrollment/recovery, session timeout, sign-out, and account recovery links on the canonical HTTPS domain.
- [ ] Verify support/contact forms, signup alerts, subscription notices, and customer replies reach monitored inboxes and have named responders.
- [ ] Confirm plan names, prices, limits, fees, cancellation terms, legal pages, supported currencies, geography, provider restrictions, privacy notice, and support details are approved and consistent in the app.
- [ ] Review retention, deletion, export, bank-data handling, financial-record retention, and breach-notification procedures with an accountable owner and legal review where required.
- [ ] Test public signup/payment and core workspace/admin flows on Android and iOS mobile browsers, keyboard navigation, screen readers, and contrast.
- [ ] Re-run performance checks and record results against agreed budgets. The 2027-01-01 local production-build Lighthouse run meets configured lab thresholds. Mid-range-device and Nigerian-network field performance still needs measurement before performance can be fully accepted.

**Pass condition** — a production-like customer and support journey passes on desktop and mobile, with no unresolved release-blocking defect.

## Phase 6 — Establish production operations and regular review

- [ ] Configure production Sentry and consent-aware analytics, then verify a deliberate test error and a permitted test event.
- [ ] Verify monitoring and alerts for database capacity, scheduled jobs, Edge Function errors, payment and webhook failures, email delivery, payout backlog, wallet reconciliation, and service downtime.
- [ ] Confirm database and private-storage backup coverage and retention. Rehearse a restore or recovery procedure without overwriting production.
- [ ] Document rollback steps for the frontend, Edge Functions, database migrations, and Paystack configuration. Identify who can execute each step.
- [ ] Document incident severity, on-call contacts, provider escalation, customer status communication, and the authority to pause checkout or payouts.
- [ ] Assign launch-day monitoring and daily payment/payout reconciliation owners for the first week. Record stop conditions and rollback triggers.
- [ ] Schedule a recurring production operations and security review meeting. Agree on the owner, attendees, cadence, and standing agenda for billing, security, incidents, reliability, support, and open risks.
- [ ] Create an action log for the meeting with decision, owner, due date, evidence, and follow-up status. Hold the first review and record its decisions.
- [x] Upgrade and publish the patched direct and transitive frontend toolchain dependencies. The full production dependency audit reports no known vulnerabilities. This does not replace hosted asset or runtime verification.

**Pass condition** — alerts, recovery, rollback, escalation, launch monitoring, and recurring review ownership are operational and evidenced.

## Phase 7 — Final release decision

- [x] Run the build, full tests, lint, dependency audit, production-route checks, and release-security configuration check. On 2027-01-01, tests (60 files, 340 tests), build, TypeScript app check, Deno lint for 40 files, all 17 Deno checks, dependency audit, production-route smoke, and the release-security check passed. ESLint had 26 non-blocking React Fast Refresh warnings and zero errors.
- [ ] Complete hosted webhook and safe checkout UAT. No live charge or payout was created during this rollout.
- [x] Confirmed required migrations `20270101112059` and `20270101141849` are applied and all 17 changed Edge Functions are active. Remote status was checked with the authorized Supabase CLI.
- [ ] Confirm no unresolved P0 security, billing, money-movement, customer-data, recovery, or support issue remains. Any accepted lower-severity risk has an approver, mitigation, owner, and review date.
- [ ] Record the final GO or NO-GO decision, release owner, approver, date, commit, deployments, and evidence links in the release record.
- [ ] Verify production monitoring and alerts. Non-destructive public-route and registration-bundle smoke checks passed after deployment. Do not create live charges or payouts unless a separately approved test explicitly requires them.

## Related checklists

- [`PRODUCTION_READINESS_CHECKLIST.md`](../PRODUCTION_READINESS_CHECKLIST.md)
- [`PRODUCTION_BILLING_RECONCILIATION_CHECKLIST.md`](PRODUCTION_BILLING_RECONCILIATION_CHECKLIST.md)
- [`ENDPOINT_SECURITY_CHECKLIST.md`](../ENDPOINT_SECURITY_CHECKLIST.md)
- [`OWASP_SECURITY_REVIEW_CHECKLIST.md`](../OWASP_SECURITY_REVIEW_CHECKLIST.md)
- [`SECURITY_REMEDIATION_CHECKLIST_2026-10-02.md`](../SECURITY_REMEDIATION_CHECKLIST_2026-10-02.md)
- [`CLIENT_UAT_TESTING_GUIDE.md`](../CLIENT_UAT_TESTING_GUIDE.md)
- [`IMPLEMENTATION_SOURCE_OF_TRUTH.md`](IMPLEMENTATION_SOURCE_OF_TRUTH.md)
