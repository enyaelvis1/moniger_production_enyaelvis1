# Moniger Endpoint Security Checklist

## Purpose

Use this inventory to review every Supabase Edge Function and its public HTTP surface. A route should only be marked complete after its authorization, abuse limits, input bounds, and negative tests have been checked in a non-production environment.

## Current function inventory

| Function | Expected access | Rate-limit review | Verification |
| --- | --- | --- | --- |
| `account-security-recovery` | Signed-in user, own account and workspace | Added atomic per-user/action limit of 4/minute | Missing auth, cross-user IDs, repeat recovery, concurrent requests |
| `admin-console` | Signed-in platform admin, role checked for every action | Added 90/minute reads and 12/minute high-impact actions per admin/action | Anonymous, workspace user, support admin, super admin, repeated destructive request |
| `auth-email` | Public password-reset request | Existing per-email and per-IP limits | Unknown email response parity, boundary counts, `429` and `Retry-After` |
| `contact-message` | Public form | Replaced count-then-insert with atomic limit of 5/hour per source IP | Concurrent requests, forwarded-IP spoofing, oversized body, honeypot |
| `paystack-payments` | Public invoice checkout plus signed-in operations | Added per-payment-token limits of 6/minute for initialization and 30/minute for other actions | Invalid token, replay, forged workspace ID, high request volume |
| `paystack-webhook` | Paystack signature only | Provider retry and duplicate-event controls | Bad signature, replay, duplicate event, malformed body, provider timeout |
| `public-content` | Public read-only content | Added 60/minute per source IP and 8 KB declared body ceiling | Anonymous read, query bounds, unavailable content key |
| `public-site-config` | Public read-only config | Added 120/minute per source IP and POST-only method guard | Anonymous read, ensure secrets and private config never appear |
| `signup-alert` | Signed short-lived one-time request | Existing per-IP and per-user controls | Missing/forged/replayed signature, malformed user, `429` behavior |
| `subscription-renewal-automation` | Cron secret | Added 2/minute job-level limit; notice rows remain idempotent | Missing/wrong secret, replay, concurrent runs, email failure recovery |
| `workspace-digest-automation` | Cron secret | Added 2/minute job-level limit; verify digest deduplication in staging | Missing/wrong secret, duplicate run, bounded batch, provider outage |
| `workspace-email-delivery` | Signed-in authorized workspace member | Added 20/minute per-user delivery limit and 5/minute invite limit | Anonymous, cross-workspace ID, recipient abuse, payload bounds |
| `workspace-payout-execution` | Signed-in authorized finance user or verified cron | Existing payout initiation throttling needs abuse testing | Unauthorized role, insufficient funds, duplicate idempotency key, concurrency |
| `workspace-payout-routing` | Signed-in owner/admin of the selected workspace | Added 10/minute provider mutations and 60/minute reads per user/action | Anonymous, cross-workspace ID, unauthorized role, provider throttling |
| `workspace-subscriptions` | Signed-in owner/admin, with explicitly limited public status actions | Added 30/minute per-IP/action and 5/minute checkout or 20/minute other actions per user | Anonymous self action, non-member workspace, reference guessing, repeated checkout |
| `workspace-wallet-funding` | Signed-in workspace owner/admin | Added 5/minute top-up initialization and 20/minute verification per user | Anonymous, non-finance role, cross-workspace ID, replay, duplicate top-up |

This is an initial source inventory. Check `supabase/functions` for newly added or removed function directories before each review.

## Checklist for each endpoint

### Authentication and authorization

- [ ] Record whether the route is public, user-authenticated, admin-only, webhook-only, or cron-only.
- [ ] Confirm the function verifies the bearer token with Supabase Auth when a user session is required.
- [ ] Confirm authorization is checked server-side for every action, workspace ID, and resource ID.
- [ ] Confirm role checks use the current database role and active membership rather than client-supplied claims alone.
- [ ] Confirm service-role credentials are never accepted from request input or returned in responses.
- [ ] Confirm webhook signatures or cron secrets are checked before privileged work begins.

### Abuse limits and input handling

- [ ] Set request body and field-length limits before parsing or provider calls.
- [ ] Use atomic server-side rate limits keyed by suitable combinations of IP, user, workspace, and action.
- [ ] Return HTTP `429` with a useful `Retry-After` where disclosure is safe.
- [ ] Apply provider-call and expensive-query limits separately from general request limits.
- [ ] Add idempotency or replay protection to money movement, email delivery, and state-changing callbacks.
- [ ] Ensure logs omit tokens, secrets, full bank details, and unnecessary personal information.

### Verification

- [ ] Test an unauthenticated request.
- [ ] Test an authenticated user without the required role.
- [ ] Test a valid user against another workspace's IDs.
- [ ] Test malformed JSON, wrong content type, missing fields, oversized fields, and unknown actions.
- [ ] Send requests concurrently around the configured limit and confirm the limit is atomic.
- [ ] Confirm the allowed request works and the over-limit request gets `429`.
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

- A shared atomic rate-limit RPC is implemented in migration `20261227130000_add_edge_function_rate_limits.sql`, with edge-function enforcement added to public content/config, contact forms, invoice checkout, account recovery, admin, subscription, wallet-funding, payout-routing, workspace email, and cron handlers. The migration must be applied before deploying these function changes.
- Limits still need staging verification, including concurrent over-limit requests, two-user isolation, two-workspace isolation, and the provider/webhook recovery paths.
- `auth-email`, `signup-alert`, and `workspace-payout-execution` retain their existing purpose-built controls. Paystack webhook retries remain governed by signature validation and event idempotency so legitimate provider bursts are not dropped by a generic limit.
- Supabase gateway JWT configuration is disabled for many functions in `supabase/config.toml`. Functions that require user authentication must continue to verify the user in their own handler. A disabled gateway check by itself does not mean the route is unprotected.
- Production verification is separate from this checklist and must not generate test payments, emails, payouts, or destructive records.
