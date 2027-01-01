import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

type EndpointContract = {
  accessGuard: RegExp;
  name: string;
  rateGuard: RegExp;
};

const contracts: EndpointContract[] = [
  { name: "account-security-recovery", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "admin-console", accessGuard: /\.from\("admin_users"\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "auth-email", accessGuard: /bumpRateLimitWindow\(/, rateGuard: /PASSWORD_RESET_(EMAIL|IP)_MAX_ATTEMPTS/ },
  { name: "contact-message", accessGuard: /honeypot|contact_messages/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "paystack-payments", accessGuard: /fetchInvoiceContextByPaymentToken/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "paystack-webhook", accessGuard: /verifyWebhookSignature\(/, rateGuard: /webhookEventResponse|platform_webhook_events/ },
  { name: "public-content", accessGuard: /contentType|public_content/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "public-site-config", accessGuard: /billing_catalog/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "signup-alert", accessGuard: /verifySignupAlertSignature\(/, rateGuard: /consume_signup_alert_nonce/ },
  { name: "subscription-renewal-automation", accessGuard: /receivedSecret !== cronSecret/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-digest-automation", accessGuard: /headerSecret.*digestCronSecret|digestCronSecret.*headerSecret/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-email-delivery", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-payout-execution", accessGuard: /auth\.getUser\(\)|providedSecret !== cronSecret/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-payout-routing", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-subscriptions", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-support-session", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-wallet-funding", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
];

const getFunctionSource = (name: string) =>
  readFileSync(resolve(process.cwd(), "supabase/functions", name, "index.ts"), "utf8");

describe("Supabase Edge Function security contracts", () => {
  it.each(contracts)("$name has a method guard, bounded body, and its expected access and abuse controls", ({ name, accessGuard, rateGuard }) => {
    const source = getFunctionSource(name);
    const handler = source.slice(source.indexOf("Deno.serve("));
    const methodGuardIndex = handler.indexOf('request.method !== "POST"');
    const bodyGuardIndex = handler.indexOf("enforceRequestBodyLimit(");
    const jsonParserIndex = handler.indexOf("request.json()");
    const textParserIndex = handler.indexOf("request.text()");
    const bodyParserIndex = [jsonParserIndex, textParserIndex].filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? -1;

    expect(handler).toContain("Deno.serve(");
    expect(methodGuardIndex).toBeGreaterThan(-1);
    expect(bodyGuardIndex).toBeGreaterThan(methodGuardIndex);
    expect(bodyParserIndex === -1 || bodyGuardIndex < bodyParserIndex).toBe(true);
    expect(handler).toMatch(/maxBytes:\s*[\d_]+/);
    expect(handler).toMatch(accessGuard);
    expect(handler).toMatch(rateGuard);
    if (bodyParserIndex >= 0) expect(handler.slice(bodyGuardIndex, bodyParserIndex)).toContain("requireJson: true");
  });

  it("has a bounded password-reset email field", () => {
    expect(getFunctionSource("auth-email")).toMatch(/email\.length > 254/);
  });

  it("rate-limits registration email availability and keeps the auth-user lookup server-side", () => {
    const endpoint = getFunctionSource("auth-email");
    const registrationPage = readFileSync(resolve(process.cwd(), "src/pages/Register.tsx"), "utf8");

    expect(endpoint).toContain('action === "email_availability"');
    expect(endpoint).toContain("EMAIL_AVAILABILITY_MAX_ATTEMPTS");
    expect(endpoint).toContain("EMAIL_AVAILABILITY_IP_MAX_ATTEMPTS");
    expect(endpoint).toContain('adminClient.rpc("is_email_registered"');
    expect(registrationPage).toContain('supabase.functions.invoke("auth-email"');
    expect(registrationPage).not.toContain('supabase.rpc("is_email_registered"');
  });

  it("restricts SECURITY DEFINER grants and prevents admin-ID enumeration", () => {
    const migration = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20270101141849_restrict_security_definer_function_execution.sql"),
      "utf8",
    );

    expect(migration).toMatch(/revoke execute on function %s from public, anon, authenticated/i);
    expect(migration).toMatch(/grant execute on function %s to service_role/i);
    expect(migration).toMatch(/grant execute on function public\.get_workspace_invitation\(text\) to anon/i);
    expect(migration).toMatch(/revoke execute on function public\.is_email_registered\(text\) from public, anon, authenticated/i);
    expect(migration).toContain("p_user_id is null or p_user_id = auth.uid()");
    expect(migration).toContain("select public.is_business_member(p_business_id)");
    expect(migration).not.toContain("grant execute on function public.has_workspace_operational_access(uuid) to authenticated");
    expect(migration).toContain("alter function public.set_updated_at() set search_path = pg_catalog, public");
    expect(migration).toContain("alter function public.touch_workspace_invitation_updated_at() set search_path = pg_catalog, public");
    expect(migration).toMatch(/alter default privileges for role postgres\s+revoke execute on functions from public/i);
    expect(migration).toMatch(/alter default privileges for role postgres in schema public\s+revoke execute on functions from anon, authenticated/i);
  });

  it("restores operational-access execution for authenticated members without exposing other workspace status", () => {
    const migration = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20270101222343_restore_workspace_operational_access_for_members.sql"),
      "utf8",
    );

    expect(migration).toContain("auth.jwt() ->> 'role' = 'service_role'");
    expect(migration).toContain("public.is_business_member(p_business_id)");
    expect(migration).toContain("grant execute on function public.has_workspace_operational_access(uuid) to authenticated, service_role");
    expect(migration).toMatch(/revoke all on function public\.has_workspace_operational_access\(uuid\) from public, anon/i);
    expect(migration).toContain("subscription.provider_subscription_id is not null");
    expect(migration).not.toContain("subscription.last_payment_reference is not null");
    expect(migration).not.toContain("provider_mode");
  });

  it("bounds signed signup-alert nonce and signature fields", () => {
    const source = getFunctionSource("signup-alert");
    expect(source).toMatch(/nonce\.length > 128/);
    expect(source).toMatch(/signature\.length > 256/);
  });

  it("uses the shared atomic limiter for outgoing bill and scheduled payout requests", () => {
    const source = getFunctionSource("workspace-payout-execution");
    expect(source).toContain('scope: `workspace-payout-execution:${payload.action}`');
    expect(source).toContain("maxRequests: isPayoutInitiation ? MAX_PAYOUT_REQUESTS_PER_MINUTE : 20");
    expect(source).toContain('scope: "workspace-payout-execution:cron"');
    expect(source).toContain("maxRequests: 2");
  });

  it("gives Paystack transaction verification and subscription provider calls narrower limits than reads", () => {
    expect(getFunctionSource("paystack-payments")).toMatch(/payload\.action === "verify-payment"[\s\S]{0,80}\? 10/);
    expect(getFunctionSource("workspace-subscriptions")).toMatch(/payload\.action === "self\.verify-checkout"[\s\S]{0,80}\? 8/);
    expect(getFunctionSource("workspace-wallet-funding")).toContain('maxRequests: payload.action === "self.initialize-topup" ? 5 : 8');
    expect(getFunctionSource("workspace-payout-routing")).toContain("maxRequests: invokesProvider ? 10 : 60");
  });

  it("classifies admin actions through the tested read-only allowlist", () => {
    const source = getFunctionSource("admin-console");
    expect(source).toContain("isHighImpactAdminAction(requestBody.action)");
    expect(source).toContain("maxRequests: highImpactAction ? 12 : 90");
  });

  it("blocks service-role workspace mutations from admin support sessions", () => {
    for (const name of [
      "account-security-recovery",
      "auth-email",
      "paystack-payments",
      "workspace-email-delivery",
      "workspace-payout-execution",
      "workspace-payout-routing",
      "workspace-subscriptions",
      "workspace-wallet-funding",
    ]) {
      expect(getFunctionSource(name)).toContain("rejectAdminWorkspaceSupportRequest");
    }
  });

  it("requires explicit price confirmation and verifies Paystack before changing linked plans", () => {
    const source = getFunctionSource("admin-console");
    expect(source).toContain('case "subscriptions.apply_catalog_price"');
    expect(source).toContain('confirmation !== "APPLY CURRENT PRICE"');
    expect(source).toContain("isEligiblePaystackSubscriptionForBilling");
    expect(source).toContain("areActivePaystackPlanSubscriptionsConsistent");
    expect(source).toContain("provider_mode");
    expect(source).toContain('providerMode: asNullableString(current.provider_mode)');
    expect(source).toContain("provider_subscription_id, next_renewal_at");
    expect(source).toContain('https://api.paystack.co/plan/${encodeURIComponent(providerPlanCode)}');
    expect(source).toContain("update_existing_subscriptions: true");
    expect(source).toContain("providerAlreadyAtCatalogPrice");
    expect(source).toContain("Paystack accepted the update request, but its new plan price could not be confirmed.");
    expect(source).toContain("Paystack’s plan amount or interval does not match");
  });

  it("captures Paystack live/test mode from verified transactions and excludes unverified rows from live billing", () => {
    const subscriptionSource = getFunctionSource("workspace-subscriptions");
    const webhookSource = getFunctionSource("paystack-webhook");
    const billingHelper = readFileSync(resolve(process.cwd(), "supabase/functions/_shared/admin-subscription-billing.ts"), "utf8");
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/20270101112059_add_subscription_provider_mode.sql"), "utf8");

    expect(subscriptionSource).toContain("normalizePaystackProviderMode(transaction.domain)");
    expect(webhookSource).toContain("normalizePaystackProviderMode(paystackVerification.domain)");
    expect(billingHelper).toContain('row.providerMode?.toLowerCase() === "live"');
    expect(migration).toContain("check (provider_mode in ('live', 'test'))");
  });

  it("makes workspace support access read-only, workspace scoped, and expiring", () => {
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/20261228150000_enforce_expiring_admin_workspace_support.sql"), "utf8");
    expect(migration).toContain("session.expires_at > statement_timestamp()");
    expect(migration).toContain("session.ended_at is null");
    expect(migration).toContain("create policy admin_workspace_support_block_insert");
    expect(migration).toContain("create policy admin_workspace_support_block_update");
    expect(migration).toContain("create policy admin_workspace_support_block_delete");
    expect(migration).toContain("admin_workspace_support_session_access(business_id, null)");
    expect(migration).toContain("admin_workspace_support_session_access(id, null)");
    expect(migration).toContain("admin_workspace_support_invoice_access(invoice_id)");
    expect(migration).toContain("target_table.table_name in ('banks', 'bill_categories')");
    expect(migration).toContain("target_table.table_name in ('account_session_inventory', 'mfa_recovery_codes', 'mfa_recovery_sessions', 'user_admin_overrides')");
    expect(migration).toContain("create trigger admin_workspace_support_readonly before insert or update or delete");
    expect(migration).toContain("relation.relkind in ('r', 'p')");
    expect(migration).toContain("public.admin_workspace_support_session_access(target_business_id, null)");
    expect(migration).toContain("public.admin_workspace_support_session_access(p_business_id, null)");
  });

  it("keeps the support auth session alive for handoff and revokes it after support ends", () => {
    const adminSource = getFunctionSource("admin-console");
    const tokenFactoryStart = adminSource.indexOf("const createAdminWorkspaceSupportAccessToken");
    const tokenFactoryEnd = adminSource.indexOf("const getAnnouncementStatus", tokenFactoryStart);
    const tokenFactory = adminSource.slice(tokenFactoryStart, tokenFactoryEnd);
    const supportSource = getFunctionSource("workspace-support-session");
    const endActionIndex = supportSource.indexOf('if (action === "end")');
    const endRecordIndex = supportSource.indexOf(".update({ ended_at: endedAt })", endActionIndex);
    const revokeIndex = supportSource.indexOf('adminClient.auth.admin.signOut(accessToken, "local")', endActionIndex);
    const expiryGuardIndex = supportSource.indexOf("session.expires_at", endActionIndex);

    expect(tokenFactory).toContain("verificationResponse.data.session");
    expect(tokenFactory).not.toContain("auth.admin.signOut");
    expect(tokenFactory).not.toContain("updateUserById");
    expect(tokenFactory).toContain("tokenClaims?.session_id");
    expect(adminSource).toContain(".update({ auth_session_id: authSessionId })");
    expect(endActionIndex).toBeGreaterThan(-1);
    expect(endRecordIndex).toBeGreaterThan(endActionIndex);
    expect(revokeIndex).toBeGreaterThan(endRecordIndex);
    expect(expiryGuardIndex).toBeGreaterThan(revokeIndex);
  });

  it("binds workspace support restrictions to one auth session and clears legacy account-wide markers", () => {
    const migration = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20270101160000_bind_admin_workspace_support_to_auth_sessions.sql"),
      "utf8",
    );
    const edgeSupport = readFileSync(resolve(process.cwd(), "supabase/functions/_shared/admin-workspace-support.ts"), "utf8");

    expect(migration).toContain("add column if not exists auth_session_id uuid");
    expect(migration).toContain("session.auth_session_id::text = jwt_session_id");
    expect(migration).toContain("raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)");
    expect(migration).toContain("admin_workspace_support_is_regular_session");
    expect(edgeSupport).toContain('.eq("auth_session_id", claims.authSessionId)');
    expect(edgeSupport).toContain("hasLegacySupportMarker");
  });

  it("isolates support-tab authentication from the admin auth broadcast channel", () => {
    const supabaseClient = readFileSync(resolve(process.cwd(), "src/lib/supabase.ts"), "utf8");
    const supportHelper = readFileSync(resolve(process.cwd(), "src/lib/admin-workspace-support.ts"), "utf8");

    expect(supabaseClient).toContain("getAdminWorkspaceSupportAuthStorageKey()");
    expect(supabaseClient).toContain("storageKey: supportStorageKey");
    expect(supabaseClient).toContain("autoRefreshToken: false");
    expect(supportHelper).toContain('pathname !== WORKSPACE_SUPPORT_ENTRY_PATH && !storedKey');
    expect(supportHelper).not.toContain("storage.removeItem(ADMIN_WORKSPACE_SUPPORT_AUTH_STORAGE_KEY)");
  });

  it("keeps the rate-limit database state private and its RPC atomic", () => {
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/20261227130000_add_edge_function_rate_limits.sql"), "utf8");
    expect(migration).toMatch(/primary key\s*\(scope, subject_hash\)/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/revoke all on table[\s\S]*?from public, anon, authenticated/i);
    expect(migration).toMatch(/on conflict \(scope, subject_hash\) do update/i);
    expect(migration).toMatch(/grant execute on function[\s\S]*?to service_role/i);
    expect(migration).not.toMatch(/grant execute on function[\s\S]*?to anon|grant execute on function[\s\S]*?to authenticated/i);
  });

  it("binds local Vite servers to localhost unless a developer explicitly opts into another host", () => {
    const viteConfig = readFileSync(resolve(process.cwd(), "vite.config.ts"), "utf8");
    expect(viteConfig).toContain('host: process.env.VITE_DEV_HOST || "127.0.0.1"');
    expect(viteConfig).toContain('host: process.env.VITE_PREVIEW_HOST || "127.0.0.1"');
  });

  it("covers every deployed function directory except shared modules", () => {
    const config = readFileSync(resolve(process.cwd(), "supabase/config.toml"), "utf8");
    const configuredFunctions = [...config.matchAll(/^\[functions\.([\w-]+)\]/gm)].map((match) => match[1]);
    expect(new Set(contracts.map(({ name }) => name))).toEqual(new Set(configuredFunctions));
  });
});
