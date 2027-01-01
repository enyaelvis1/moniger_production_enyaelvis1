# Moniger Endpoint Security Checklist

## Purpose

Use this inventory to review every Supabase Edge Function and its public HTTP surface. A route should only be marked complete after its authorization, abuse limits, input bounds, and negative tests have been checked in a non-production environment.

## Verification status

- Source controls are in place for all 17 function directories. JSON handlers reject non-JSON content types, enforce streamed byte limits even when `Content-Length` is absent, and validate the method before parsing.
- `src/lib/endpoint-security-contract.test.ts` has a table-driven contract test for every function directory and checks its expected access control, abuse control, request bounds, and route registration.
- `src/lib/edge-rate-limit.test.ts` exercises atomic limiter allow, deny, retry headers, fail-closed behavior, privacy hashing, streamed-body limits, JSON content types, JSON-record validation, and safe error logging. `src/lib/admin-action-risk.test.ts` covers every current admin action plus the unknown-action default.
- The unit suite contains a table-driven route-contract case for each of the 17 configured Edge Functions, plus shared limiter, request-bound, and admin-action tests.
- Runtime negative, concurrency, provider-retry, cross-user, and cross-workspace scenarios still require a local or disposable staging Supabase environment. No production abuse tests are permitted. These scenarios remain unchecked below until executed.
- The 2026-12-28 hosted review confirmed all 17 configured Edge Functions were `ACTIVE`, and the 10 functions changed for workspace support and admin repricing were deployed. Earlier safe unauthenticated `GET` probes covered the original 16 routes and returned `405` without `5xx`. This historical deployment evidence does not cover the current local candidate.
- The 2027-01-01 local candidate tightens provider-action limits and adds subscription provider-mode persistence. Migration `20270101112059_add_subscription_provider_mode.sql` passed an isolated local schema replay, but the code and migration have not been deployed/applied to the linked project. Supabase management access returned HTTP 403 during the latest read-only secret check, so the deployed state needs authorized verification.
- All 40 current Edge Function source files pass `deno lint`, and all 17 entrypoints pass `deno check` on Deno 2.1.4. `pnpm check:edge-functions` and the pinned security-audit CI step run both checks. Runtime authorization, abuse, concurrency, cross-workspace, and provider-retry tests remain open.

## Current function inventory

| Function | Expected access | Rate-limit review | Verification |
| --- | --- | --- | --- |
| `account-security-recovery` | Signed-in user, own account and workspace | Added atomic per-user/action limit of 4/minute | Missing auth, cross-user IDs, repeat recovery, concurrent requests |
| `admin-console` | Signed-in platform admin, role checked for every action | Added 90/minute reads and 12/minute high-impact actions per admin/action | Anonymous, workspace user, support admin, super admin, repeated destructive request |
| `auth-email` | Public password-reset request | Existing per-email and per-IP limits | Unknown email response parity, boundary counts, `429` and `Retry-After` |
| `contact-message` | Public form | Replaced count-then-insert with atomic limit of 5/hour per source IP | Concurrent requests, forwarded-IP spoofing, oversized body, honeypot |
| `paystack-payments` | Public invoice checkout plus signed-in operations | Local candidate: 6/minute initialization, 10/minute verification, 30/minute invoice details, per payment token/action | Invalid token, replay, forged workspace ID, high request volume |
| `paystack-webhook` | Paystack signature only | Provider retry and duplicate-event controls | Bad signature, replay, duplicate event, malformed body, provider timeout |
| `public-content` | Public read-only content | Added 60/minute per source IP and 8 KB declared body ceiling | Anonymous read, query bounds, unavailable content key |
| `public-site-config` | Public read-only config | Added 120/minute per source IP and POST-only method guard | Anonymous read, ensure secrets and private config never appear |
| `signup-alert` | Signed short-lived one-time request | Existing per-IP and per-user controls | Missing/forged/replayed signature, malformed user, `429` behavior |
| `subscription-renewal-automation` | Cron secret | Added 2/minute job-level limit; notice rows remain idempotent | Missing/wrong secret, replay, concurrent runs, email failure recovery |
| `workspace-digest-automation` | Cron secret | Added 2/minute job-level limit; verify digest deduplication in staging | Missing/wrong secret, duplicate run, bounded batch, provider outage |
| `workspace-email-delivery` | Signed-in authorized workspace member | Added 20/minute per-user delivery limit and 5/minute invite limit | Anonymous, cross-workspace ID, recipient abuse, payload bounds |
| `workspace-payout-execution` | Signed-in authorized finance user or verified cron | Atomic per-user and workspace limits of 5/minute for payout initiation, 20/minute for other user actions, and 2/minute for cron | Unauthorized role, insufficient funds, duplicate idempotency key, concurrency |
| `workspace-payout-routing` | Signed-in owner/admin of the selected workspace | Added 10/minute provider mutations and 60/minute reads per user/action | Anonymous, cross-workspace ID, unauthorized role, provider throttling |
| `workspace-subscriptions` | Signed-in owner/admin, with explicitly limited public status actions | Local candidate: 30/minute per-IP/action, 5/minute checkout/cancel and 8/minute verify per user, 20/minute other user actions | Anonymous self action, non-member workspace, reference guessing, repeated checkout |
| `workspace-support-session` | Super Admin with verified admin role; one active target and workspace | Added 30/minute per admin | Missing/invalid JWT, non-admin, inactive or expired session, session reuse, wrong workspace |
| `workspace-wallet-funding` | Signed-in workspace owner/admin | Local candidate: 5/minute top-up initialization and 8/minute verification per user/action | Anonymous, non-finance role, cross-workspace ID, replay, duplicate top-up |

This is an initial source inventory. Check `supabase/functions` for newly added or removed function directories before each review.

## Checklist for each endpoint

### Authentication and authorization

- [x] Record whether each route is public, user-authenticated, admin-only, webhook-only, or cron-only in the 17-function inventory above.
- [ ] Confirm the function verifies the bearer token with Supabase Auth when a user session is required.
- [ ] Confirm authorization is checked server-side for every action, workspace ID, and resource ID.
- [ ] Confirm role checks use the current database role and active membership rather than client-supplied claims alone.
- [ ] Confirm service-role credentials are never accepted from request input or returned in responses.
- [x] Confirm webhook signature and cron-secret guard wiring in the function source and endpoint contract tests. Runtime rejection cases remain open below.

### Abuse limits and input handling

- [x] Enforce streamed request-body byte limits before parsing on all 17 function routes. Additional field-length checks are in place for high-risk inputs, while complete per-field bounds review remains open.
- [x] Wire atomic server-side rate limits with hashed IP or actor subjects and action/workspace scopes. The existing purpose-built limits remain on `auth-email` and `signup-alert`.
- [x] Return HTTP `429` with `Retry-After` from the shared atomic limiter where disclosure is safe.
- [x] Apply provider-call limits separately from general request limits for invoice checkout, subscription checkout/cancellation/verification, wallet funding verification, payout routing, email delivery, and payout execution. The latest limits are in the inventory above. Production deployment and runtime-throttle checks remain open.
- [ ] Add idempotency or replay protection to money movement, email delivery, and state-changing callbacks.
- [x] Replace raw exception logging in the reviewed Edge Functions with safe error metadata and add a regression test that rejects raw exception-message logging.

### Verification

- [x] Add unit-level security contract coverage for every configured function and tests for shared rate-limit decisions, body-size/media-type validation, safe logging, and admin action classes.
- [ ] Test an unauthenticated request.
- [ ] Test an authenticated user without the required role.
- [ ] Test a valid user against another workspace's IDs.
- [x] Unit-test malformed content type and streamed/declared oversized bodies in the shared request guard. Route-specific malformed JSON, missing-field, oversized-field, and unknown-action behavior still needs runtime coverage.
- [ ] Send requests concurrently around the configured limit and confirm the limit is atomic.
- [x] Unit-test the shared limiter's allowed and over-limit decisions, including `429` and `Retry-After`. Confirm behavior against each deployed route remains open.
- [ ] Test provider timeout, retry, and duplicate delivery behavior where relevant.
- [ ] Review function logs and confirm sensitive values are absent.

## Local and staging test procedure

1. Use a local Supabase stack or a disposable staging project with test provider credentials and disposable users/workspaces.
2. Record the function URL, configured limit, window duration, and the test identity before sending requests.
3. Use `curl` or an API client to send one valid request, then missing-auth and wrong-role requests. Keep bearer tokens in environment variables and never paste them into tickets or logs.
4. Send enough repeated requests to cross the limit. Confirm the response changes to `429`, includes `Retry-After` when configured, and does not perform the action after throttling.
5. Repeat with two users and two workspaces to confirm one actor cannot consume another actor's quota or access their data.
6. For webhooks and cron jobs, use a disposable endpoint and test valid, invalid, replayed, and concurrent deliveries.
7. Review Supabase function logs and the affected database rows to confirm denied requests caused no mutation.
8. Save request/response evidence with secrets and personal data removed. Do not run abuse or mutation tests against production.

## Current known gaps

- Source-level unit and contract coverage exists for all 17 function directories. The contract tests verify the expected control is wired into each route. They do not replace exercising the live request handler.
- Runtime staging verification is outstanding, including concurrent over-limit requests, two-user isolation, two-workspace isolation, rejected requests causing no mutation, and provider/webhook retry recovery.
- The local 2027-01-01 candidate adds stricter action-specific limits for payment verification, subscription cancellation/verification, and wallet-funding verification. These are not covered by the historical deployed-function statement above until the updated functions are deployed and retested.
- The streamed-body bounds, JSON media-type guard, payout atomic limiter, safe error logging, and conservative admin action classification are deployed to Supabase Edge Functions. Authenticated, cross-workspace, concurrency, and provider-retry runtime checks remain open.
- `auth-email`, `signup-alert`, and `workspace-payout-execution` retain their existing purpose-built controls. Paystack webhook retries remain governed by signature validation and event idempotency so legitimate provider bursts are not dropped by a generic limit.
- Supabase gateway JWT configuration is disabled for many functions in `supabase/config.toml`. Functions that require user authentication must continue to verify the user in their own handler. A disabled gateway check by itself does not mean the route is unprotected.
- Production verification is separate from this checklist and must not generate test payments, emails, payouts, or destructive records.

## Completed items in this pass

- [x] Added one unit-level security contract case for each of the 17 configured Edge Functions.
- [x] Added shared helper tests for atomic limiter allow/deny, unavailable or invalid limiter decisions, hashed subjects, trusted-IP handling, JSON content types, body byte limits, JSON object validation, and safe error logging.
- [x] Added tests for every current `admin-console` read-only action classification and the fail-safe unknown-action default.
- [x] Added regression coverage ensuring temporary support auth remains available through the browser handoff, uses an isolated per-tab Supabase auth channel, and is revoked when an ended or expired session is cleaned up.
- [x] Verified the linked rate-limit and workspace-support migrations are applied and all 17 configured Edge Functions are `ACTIVE`. The 10 functions changed for workspace support and repricing were deployed on 2026-12-28. Earlier safe unauthenticated `GET` probes returned `405` without server errors on the original 16 routes. Authenticated staging, cross-workspace, concurrency, and provider-retry checks remain open.
- [x] Updated local provider-action limits and added source-contract assertions for the per-action values. Runtime behavior for the local candidate remains pending deployment and staging verification.
- [x] Linted all 40 Edge Function source files and type-checked all 17 entrypoints with Deno 2.1.4. `pnpm check:edge-functions` runs both checks in the security-audit workflow. This confirms source hygiene and compile compatibility only; it does not mark hosted endpoint security scenarios complete.
