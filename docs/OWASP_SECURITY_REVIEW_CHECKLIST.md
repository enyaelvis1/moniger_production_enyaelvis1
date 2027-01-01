# OWASP Security Review Checklist

Tracking checklist for the current Moniger app security review using OWASP-style priorities. This is focused on the concrete findings from the app scan on 2026-05-21.

Current branch at review time: `codex/secure-definer-rpc-acls`

## Status key

- [ ] Not started
- [x] Done

---

## Critical / High

### 1) Stop trusting `Origin` for security-sensitive app links

- [x] Remove `request.headers.get("origin")` fallback from reset, invite, and billing-link helpers.
- [x] Fail closed when `APP_BASE_URL` is missing instead of generating links from request headers.
- [x] Use one canonical app URL source across:
  - `supabase/functions/auth-email/index.ts`
  - `supabase/functions/admin-console/index.ts`
  - `supabase/functions/workspace-email-delivery/index.ts`
  - `supabase/functions/_shared/paystack-subscriptions.ts`
- [x] Add a deployment check that blocks release if `APP_BASE_URL` is unset.
- [x] Add a repo script for the check: `npm run verify:release:security`.
- **Risk**
  - Password reset, invite, or billing links could be poisoned if environment config is missing and a hostile `Origin` is supplied.
- **Test**
  - Temporarily unset `APP_BASE_URL` in a safe local/test environment.
  - Trigger password reset and invite flows.
  - Confirm the function fails with a configuration error instead of generating a link from request headers.

---

## Medium

### 2) Reduce session-token exposure from `localStorage`

- [x] Review whether Supabase session persistence can move away from `localStorage`.
- [x] Move Supabase session persistence to per-tab `sessionStorage`.
- [x] If immediate migration is not feasible, document the accepted risk and compensating controls.
- [x] Add browser hardening headers before next production release:
  - `Content-Security-Policy`
  - `Referrer-Policy`
  - `Permissions-Policy`
  - `X-Frame-Options` or `frame-ancestors`
- [x] Add these headers through Vercel config or app hosting config.
- Note: Supabase auth sessions now persist in per-tab `sessionStorage` instead of `localStorage`, which reduces token lifetime across browser restarts and removes cross-tab persistence. Browser-accessible tokens still exist while a tab is open, so the response headers, reduced public confirmation exposure, reset-token scrubbing, neutral reset responses, and rate limiting remain important compensating controls.
- **Risk**
  - Any future XSS could read bearer tokens directly from browser storage.
- **Test**
  - Confirm auth still works after header changes.
  - Confirm production responses include the new security headers.

### 3) Lock down public subscription confirmation flow

- [x] Review `public.confirmation-status` so it does not perform privileged state changes from a public request alone.
- [x] Minimize the response payload so it does not expose workspace identifiers or names unnecessarily.
- [x] Bind public confirmation to a stronger secret than the Paystack reference alone, or make it read-only.
- [x] Confirm replaying the same public confirmation URL cannot keep mutating internal state.
- Note: the public confirmation path now returns a minimal read-only checkout status. Full Paystack verification and workspace subscription syncing now stay behind the signed-in `self.verify-checkout` flow.
- **Risk**
  - Anyone with the checkout reference can hit a public endpoint that verifies and syncs subscription state and returns workspace subscription details.
- **Test**
  - Call the public confirmation endpoint with a real test reference from a signed-out session.
  - Confirm it returns only minimal safe status data.
  - Confirm it cannot write subscription state unless the request is properly authorized by the intended design.

### 4) Clear reset tokens from the browser URL after session setup

- [x] After `exchangeCodeForSession` or `setSession`, replace the URL so `code`, `access_token`, and `refresh_token` are removed.
- [x] Confirm refresh and browser history no longer preserve sensitive reset tokens.
- **Risk**
  - Reset tokens can leak through browser history, screenshots, copy/paste, or shared-device use.
- **Test**
  - Open a real reset link.
  - Confirm the reset page loads successfully.
  - Confirm the URL is rewritten immediately to a clean `/reset-password` path with no auth secrets visible.

### 5) Keep temporary plan testing access separate from billing

- [x] Store test access outside `business_subscriptions` so it cannot create fake subscription or revenue evidence.
- [x] Bind each override to one workspace and one authenticated user, and require active workspace membership plus a future expiry.
- [x] Keep override rows inaccessible to browser table access; only the trusted service role can provision or revoke them.
- [x] Enforce the same override in paid-feature RLS checks and Starter invoice/customer/vendor quota triggers.
- [ ] Verify the intended user can use paid features, a second workspace member cannot inherit access, and expiry removes access in the linked production project.
- Note: production checks confirm the requested owner account resolves to active Business test access through 2026-12-28 16:06 UTC while its subscription remains Starter; a separate unassigned auth identity receives no paid-feature access. Browser acceptance and another real workspace member check remain pending.
- **Risk**
  - A workspace-wide or client-only exception could let unrelated members or direct API calls bypass plan controls, or make test access appear as paid revenue.
- **Test**
  - Use the test steps in `docs/CLIENT_UAT_TESTING_GUIDE.md`, section 1.7, including a second member and an expired override.

---

### 6) Restrict SECURITY DEFINER database functions

- [x] Inventory the linked project's SECURITY DEFINER functions and current execute grants.
- [x] Revoke inherited `PUBLIC` and direct `anon`/`authenticated` execution from all SECURITY DEFINER functions, then grant back only the signed-in workspace/RLS functions that the app actually calls.
- [x] Keep settlement, payout reservation, audit-write, rate-limit, and trigger helpers restricted to the trusted server role or database trigger execution.
- [x] Move registration email availability behind the rate-limited `auth-email` Edge Function so the browser no longer calls the Auth-user lookup RPC directly.
- [x] Restrict `is_admin_user` to the current signed-in user and require workspace membership inside the paid-feature access helper.
- [x] Pin the two mutable trigger-function search paths and revoke the default `PUBLIC` execute grant for future functions created by the migration owner.
- [x] Applied migrations `20270101112059` and `20270101141849` to linked project `qfhjlqskucabzxepqbpl` on 2027-01-01 and verified the resulting SECURITY DEFINER execute grants and future-function defaults from Postgres.
- [ ] Apply `20270101222343_restore_workspace_operational_access_for_members.sql`. The grant-hardening migration omitted `has_workspace_operational_access`, which is called by authenticated RLS policies. The follow-up restores its authenticated execute grant with an active-membership check and preserves the service-role path.
- [x] Re-ran the linked database security advisor. Remaining findings are the intentional anonymous capability-token invitation preview, expected warnings for explicitly reviewed authenticated workspace/RLS functions, and two Supabase Auth configuration warnings listed below.
- Invitation preview remains available to `anon` because the request must possess a high-entropy invitation token. No workspace write or invitation acceptance is allowed without a signed-in user whose email matches the invitation.
- **Risk**
  - A callable SECURITY DEFINER function can bypass RLS. Public or broad execution grants can expose cross-workspace data or permit financial state changes.
- **Test**
  - Confirm anonymous direct RPC calls to financial settlement, payout reservation, team, session, MFA, and admin functions are denied.
  - Confirm authenticated users can call only explicitly allowed workspace functions, and arbitrary workspace IDs do not reveal paid entitlements.
  - Confirm an active Growth/Business member can execute `has_workspace_operational_access` for their own workspace, a non-member receives `false`, and `anon` remains denied.
  - Confirm service-role Edge Function settlement and payout RPC calls continue to work and database triggers still fire.
  - Confirm registration email availability retains its current UX through `auth-email` and returns `429` when its email or IP limit is exceeded.

## Supabase Auth settings still requiring hosted review

- [ ] Review the email OTP length in Supabase Auth. The linked project currently warns that email OTPs are shorter than the recommended eight digits. The signup UI currently expects six digits, so change the hosted setting and client validator together after verifying the exact provider behavior.
- [ ] Enable leaked-password protection if the project plan supports it. Supabase documents this setting as available on Pro and above. Do not mark the setting complete based on repository changes alone.

## Good Signals Already Seen

### 7) Keep admin workspace verification read-only and auditable

- [x] Require a `super_admin` role in the server-side `admin-console` handler for session start, snapshot reads, and session end.
- [x] Enforce the admin MFA assurance level on the server for support-session requests when a verified factor is enrolled; preserve the existing active recovery-session exception.
- [x] Require a 12–500 character reason, bind the session to the initiating admin, one target user, and one workspace, and expire it after 20 minutes.
- [x] Keep session records unavailable to `anon` and `authenticated` database clients; only the service-role admin function can access them.
- [x] Keep the existing admin snapshot on a fixed field allowlist that omits vendor bank account numbers, credentials, and provider secrets.
- [x] Open the actual workspace UI only in a separate tab using a same-origin, nonce-checked `postMessage` handoff. The access token is not placed in the URL, the admin tab remains signed in as the admin, and the support tab displays its audited read-only state.
- [x] Enforce the selected workspace boundary through restrictive RLS policies, including parent-scoped invoice items and the workspace row itself. Read-only global bank and bill-category reference data remains available; writes and Storage access are denied.
- [x] Reject the support token in service-role functions that can change account security, email, payments, routing, subscriptions, funding, or payouts. The support-session endpoint verifies the JWT with Supabase Auth and checks session state on a short interval.
- [x] Skip account-session inventory writes for support tokens in the client, while preserving the normal authenticated-user inventory sync; regression tests cover both paths.
- [x] Bind new support read-only restrictions to the support token's unique auth session ID. The token flow no longer edits the target user's account-wide `app_metadata`; service-role Edge Function guards verify the database binding, and legacy support tokens remain restricted during rollout.
- [x] Record session start and end with actor, target, workspace, reason, and session ID in the workspace audit log.
- [x] Applied migration `20261228150000_enforce_expiring_admin_workspace_support.sql` and deployed `admin-console`, `workspace-support-session`, plus the eight affected service-role functions. All 17 configured functions are active. The production frontend is deployed. Authenticated support-session UAT remains pending.
- [ ] Apply the follow-up migration `20270101160000_bind_admin_workspace_support_to_auth_sessions.sql`, deploy the updated frontend and affected Edge Functions, and verify a normal login made during support-session startup remains unrestricted.
- **Risk**
  - An unscoped or write-capable support session could expose customer information or move money under a user's identity.
- **Test**
  - Confirm a super admin can start a session only after selecting a workspace and entering a reason.
  - Confirm the session expires after 20 minutes and another admin cannot reuse its URL.
  - Confirm direct browser access to the session table is denied and support APIs reject non-super-admins.
  - Confirm admins with an enrolled authenticator must satisfy MFA server-side, while the active recovery-session path remains available.
  - Confirm the actual support tab exposes no edit, payment, payout, email, or private-file actions, and direct database writes fail.
  - Confirm start and end records contain the admin, target user, business, reason, and session ID.

### 8) Keep and verify current positive controls

- [x] Login `next` redirect is normalized to internal paths only.
- [x] Paystack webhook signature verification exists.
- [x] Password reset endpoint rate limiting exists.
- [x] Unknown-email handling on password reset is neutralized.
- [x] Add a shared atomic Edge Function rate-limit RPC and enforce action/user/IP limits on public read, payment, email, admin, subscription, wallet, routing, and cron handlers.
- [x] Bound declared request body size on sensitive JSON handlers and restrict public site config to POST/OPTIONS.
- [x] Applied the rate-limit migration and deployed the affected functions. [ ] Run per-function negative, abuse, and concurrency tests against disposable/staging fixtures.
- [x] Add regression coverage for session-storage auth persistence.
- [x] Add regression coverage for reset-token URL scrubbing.
- [x] Add regression coverage for the signed-out public subscription confirmation path.

---

## Recommended Order

1. Fix unsafe `Origin` fallback.
2. Clear reset tokens from the URL.
3. Lock down public subscription confirmation behavior.
4. Add browser security headers and revisit session storage strategy.
6. Add regression tests for all remediations.

## 2026-10-02 remediation update

- [x] Workspace payout, bill, vendor, wallet, and payout-record lookups are tenant-scoped in the Edge Function.
- [x] Authenticated clients can no longer directly mutate wallet, ledger, or workspace payout rows; the linked migration is applied.
- [x] Browser signup-alert invocation was removed. Signup alerts now originate from a trusted `auth.users` trigger and require a server-only secret.
- [x] Internal continuation paths and notification destinations are validated by one shared helper, including repeatedly encoded protocol-relative paths.
- [x] Billing link helpers fail closed without configured `APP_BASE_URL`; the changed functions are deployed to the linked project.
- [x] Chart style generation no longer uses `dangerouslySetInnerHTML` and sanitizes identifiers and colors.
- [x] Hostile chart configuration regression tests cover identifier, key, and color escaping.
- [x] pnpm is the authoritative package manager, React Router is upgraded to 7.18.4, CI runs the production dependency audit, and the audit reports no known vulnerabilities.
- [x] Notification links are validated at client and database write boundaries; wallet ledger rows are immutable to clients and corrections require compensating entries.
- [x] Signup alerts use signed, short-lived, one-time requests with generic unauthenticated responses and per-IP/per-user rate limiting.
- [x] Financial mutation triggers enforce authorized actors, workspace ownership, wallet currency, positive amounts, idempotency keys, source-event metadata, and legal payout transitions.
- [x] Edge Function config explicitly disables gateway JWT only for endpoints that validate their own user, webhook, or cron credentials, plus intentionally public read routes. The payout executor cron path can now reach its x-cron-secret validation.
- [ ] Add the remaining two-workspace authorization, storage, public-function abuse, and provider replay matrices against disposable/staging fixtures before production release.

The remaining unchecked items require authenticated multi-workspace data, storage objects, or provider-side payment fixtures. They are intentionally not executed against the linked production project by default because the repository verification scripts create records and payment side effects.
